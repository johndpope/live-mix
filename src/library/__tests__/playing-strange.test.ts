// What is hardly music: silence, noise, one note, one click. There is always an
// answer, it comes in time, and every number in it can be counted with.

import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { hearSound } from '../hear'
import { type Playing, type PlayingGrid, playingOf, playingText } from '../playing'
import { atRate, heardIn, SAMPLE_RATE, type Tone, tones } from './played-set'

// Others may use the machine as well, and then a test of many sounds takes a while.
vi.setConfig({ testTimeout: 30_000 })

/** Two bars, for a sound of four seconds that is said to go round. */
const GRID: PlayingGrid = { bpm: 120, beats: 8, beatsPerBar: 4 }
const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]

const chance = seededRandom(11, 'strange')
const noise = (seconds: number, level: (sec: number) => number = () => 1): Float32Array =>
  Float32Array.from(
    { length: Math.round(seconds * SAMPLE_RATE) },
    (_, i) => 0.3 * (2 * chance() - 1) * level(i / SAMPLE_RATE),
  )

/** Noise of which only a band is left, so wide beside its middle, which goes up from 200 Hz by an octave a second. */
function riser(seconds: number, wide = 1): Float32Array {
  let low = 0
  let band = 0
  return noise(seconds).map((value, i) => {
    const step = 2 * Math.sin((Math.PI * 200 * 2 ** (i / SAMPLE_RATE)) / SAMPLE_RATE)
    low += step * band
    band += step * (value - low - wide * band)
    return wide * band
  })
}

const click = new Float32Array(2 * SAMPLE_RATE)
click[SAMPLE_RATE] = 1

/** Nobody hears it, and it has neither a note nor a stroke. */
const overHearing = Float32Array.from(
  { length: 4 * SAMPLE_RATE },
  (_, i) => 0.4 * Math.sin((2 * Math.PI * 20_500 * i) / SAMPLE_RATE),
)

const line = tones(
  2.1,
  [57, 60, 64, 62].map((note, i) => ({
    ...{ atSec: i * 0.5, endSec: i * 0.5 + 0.45, note, partials: STRING },
  })),
)
const short = (seconds: number): Float32Array =>
  tones(seconds, [{ atSec: 0, endSec: seconds - 0.01, note: 69, partials: STRING, fadeSec: 0.01 }])

/** Notes that go on past the end, which falls between two moments of any kind. */
const cutOff = (notes: readonly number[]): Float32Array =>
  tones(
    2.1235,
    notes.map((note) => ({ atSec: 0, endSec: 3, note, partials: STRING })),
  )

const SOUNDS: Readonly<Record<string, readonly Float32Array[]>> = {
  'no channel at all': [],
  silence: [new Float32Array(4 * SAMPLE_RATE), new Float32Array(4 * SAMPLE_RATE)],
  'a click': [click],
  noise: [noise(4)],
  'a riser': [riser(4)],
  'a narrow riser': [riser(4, 0.03)],
  'a tone over all hearing': [overHearing],
  'a single held note': [tones(4, [{ atSec: 0, endSec: 3.9, note: 57, partials: STRING }])],
  'a note that the end cuts off': [cutOff([57])],
  'a chord that the end cuts off': [cutOff([45, 57, 61, 64])],
  'a note shorter than a tenth of a second': [short(0.06)],
  'a hundred samples': [short(0.06).subarray(1000, 1100)],
  'one sample': [Float32Array.of(0.5)],
  'two channels that cancel': [line, line.map((value) => -value)],
}

/** What an answer says that nobody could count with. */
function oddIn(playing: Playing, seconds: number): string[] {
  const odd: string[] = []
  const inTime = (what: string, from: number, to: number): void => {
    if (!(from >= 0 && from < to && to <= seconds + 1e-6)) odd.push(`${what} from ${from} to ${to}`)
  }
  JSON.stringify(playing, (name, value: unknown) => {
    if (typeof value === 'number' && !Number.isFinite(value)) odd.push(`${name} is ${value}`)
    if (name === 'sure' && !(Number(value) >= 0 && Number(value) <= 1))
      odd.push(`sure is ${String(value)}`)
    return value
  })
  const { notes, chords, strokes, phrases } = playing
  for (const { atSec, endSec } of [...notes, ...chords, ...strokes])
    inTime('something', atSec, endSec)
  for (const { fromSec, toSec } of phrases) inTime('a phrase', fromSec, toSec)
  return odd
}

describe('whatever it is handed', () => {
  for (const [name, audio] of Object.entries(SOUNDS)) {
    it(`there is an answer in time, with numbers that can be counted with: ${name}`, () => {
      for (const grid of [undefined, GRID]) {
        const began = performance.now()
        const playing = heardIn(audio, grid)
        // A tenth of this on a machine that has nothing else to do.
        expect(performance.now() - began).toBeLessThan(3000)
        const frames = Math.max(0, ...audio.map(({ length }) => length))
        expect(oddIn(playing, frames / SAMPLE_RATE)).toEqual([])
      }
    })
  }
})

describe('what is no music', () => {
  it('is surely nothing: silence, noise and a riser', () => {
    for (const name of ['silence', 'noise', 'a riser', 'a narrow riser']) {
      const { kind, sure, notes, chords, strokes } = heardIn(SOUNDS[name])
      expect(kind, name).toBe('nothing')
      expect(sure, name).toBeGreaterThan(0.8)
      expect([...notes, ...chords, ...strokes], name).toEqual([])
    }
    expect(playingText(heardIn(SOUNDS.silence))).toMatch(/silent/)
  })

  it('is silent where a scan has found it to be, though a sample in it is not zero', () => {
    const faint = new Float32Array(2 * SAMPLE_RATE)
    faint[9] = 1e-7
    const playing = playingOf([faint], SAMPLE_RATE, hearSound([faint], SAMPLE_RATE))
    expect(playing).toMatchObject({ kind: 'nothing', sure: 1, phrases: [] })
    expect(playingText(playing)).toBe('It is silent.')
  })

  it('is not told surely of notes that lie too close together to be told', () => {
    for (const low of [33, 60]) {
      const made = [0, 2, -3, -5].flatMap((step, i) =>
        [0, 1, 2, 3, 4, 5].map((key) => {
          return { atSec: i, endSec: i + 0.97, note: low + step + key, partials: STRING }
        }),
      )
      const { sure, notes, chords } = heardIn([tones(4, made)], GRID)
      const said = [{ sure }, ...notes, ...chords]
      expect(
        said.filter((each) => each.sure > 0.8),
        `from ${low}`,
      ).toEqual([])
    }
  })

  it('is not told surely of a slide that rests on no note', () => {
    for (const seconds of [0.4, 1.2]) {
      const slide: Tone = {
        ...{ atSec: 0, endSec: seconds, note: (sec) => 48 - (12 * sec) / seconds },
        partials: STRING,
      }
      const { kind, sure } = heardIn([tones(seconds + 0.05, [slide])])
      expect(kind === 'line' || sure < 0.8, `in ${seconds} s: ${kind}, ${sure}`).toBe(true)
    }
  })

  it('has no note and no phrase in it where it is one click', () => {
    const { notes, chords, phrases } = heardIn(SOUNDS['a click'])
    expect([...notes, ...chords, ...phrases]).toEqual([])
  })

  it('has no note where it is a tone over all notes, of which hardly anything is left below', () => {
    for (const [hz, rate] of [
      [10_000, 44_100],
      [15_000, 44_100],
      [12_000, 48_000],
      [15_000, 48_000],
      [15_000, 96_000],
      [15_000, 192_000],
    ]) {
      const frames = 2 * rate
      const tone = Float32Array.from({ length: frames }, (_, i) => {
        return (
          0.5 * Math.sin((2 * Math.PI * hz * i) / rate) * Math.min(1, i / 400, (frames - i) / 400)
        )
      })
      const { notes, chords } = playingOf([tone], rate, hearSound([tone], rate))
      expect([...notes, ...chords], `${hz} Hz at ${rate}`).toEqual([])
    }
  })
})

describe('one note', () => {
  it('that is held is a line of that note, from its start to its end', () => {
    const { kind, notes } = heardIn(SOUNDS['a single held note'])
    expect(kind).toBe('line')
    expect(notes).toHaveLength(1)
    const [{ note, atSec, endSec }] = notes
    expect(Math.abs(note - 57)).toBeLessThan(0.1)
    expect(atSec).toBeLessThan(0.03)
    expect(Math.abs(endSec - 3.9)).toBeLessThan(0.1)
  })
})

describe('two channels that cancel', () => {
  it('are heard as either of them', () => {
    const { kind, notes } = heardIn(SOUNDS['two channels that cancel'])
    expect(kind).toBe('line')
    expect(notes.map(({ note }) => Math.round(note))).toEqual([57, 60, 64, 62])
  })
})

describe('two channels of which one is shorter', () => {
  it('are heard for as long as both of them go on', () => {
    const { kind, notes } = heardIn([line, line.subarray(0, SAMPLE_RATE)])
    expect(kind).toBe('line')
    expect(notes.map(({ note }) => Math.round(note))).toEqual([57, 60])
  })
})

describe('samples that are no numbers', () => {
  it('are as good as none, and what is around them is heard', () => {
    const broken = line.slice()
    broken[8000] = NaN
    broken[30_000] = Infinity
    broken[41_000] = -1e30
    broken.fill(NaN, 52_000, 52_020)
    for (const audio of [[broken], [line, broken]]) {
      const { kind, notes } = heardIn(audio)
      expect(kind).toBe('line')
      expect(notes.map(({ note }) => Math.round(note))).toEqual([57, 60, 64, 62])
    }
  })
})

describe('a sound at another rate', () => {
  it('plays what it plays at 44,100 Hz, also where its notes lie low and close together', () => {
    const chords = [
      [36, 39, 43],
      [34, 37, 41],
      [39, 43, 46],
      [32, 36, 39],
    ]
    const sound = tones(
      4,
      chords.flatMap((keys, i) =>
        keys.map((note) => ({
          ...{ atSec: i, endSec: i + 0.97, note, partials: STRING, attackSec: 0.004 },
        })),
      ),
    )
    const said = (rate: number): string[] => {
      const audio = [atRate(sound, rate)]
      const { kind, chords, notes } = playingOf(audio, rate, hearSound(audio, rate), GRID)
      const keys = notes.map(({ note, voice }) => `${voice ?? ''} ${Math.round(note)}`)
      return [kind, ...chords.map(({ symbol }) => symbol), ...keys]
    }
    const usual = said(SAMPLE_RATE)
    expect(usual.slice(0, 6)).toEqual(['chords', 'Cm', 'Bbm', 'Eb', 'Ab', 'low 36'])
    for (const rate of [8000, 11_025, 22_050, 48_000, 192_000]) {
      expect(said(rate), `at ${rate} Hz`).toEqual(usual)
    }
  })
})
