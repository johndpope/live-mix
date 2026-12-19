// One note at a time: which notes are heard, from when to when, and how they are tuned.

import { describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { hearSound } from '../hear'
import { type Playing, type PlayingGrid, playingOf, playingText } from '../playing'
import { clicking, heardIn, SAMPLE_RATE, type Tone, tones, written, wrongIn } from './played-set'

// Others may use the machine as well, and then a test of many sounds takes a while.
vi.setConfig({ testTimeout: 30_000 })

/** A tone with the pitch itself taken out: only its multiples say what it is. */
const NO_FIRST = [0, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.25]
const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]

/** Notes one after another, each so long and let go a little before the next. */
const inTurn = (notes: readonly number[], each: number, is: Partial<Tone> = {}): Tone[] =>
  notes.map((note, i) => ({ atSec: i * each, endSec: (i + 0.9) * each, note, ...is }))

const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0]
const ARPEGGIO = [0, 4, 7, 12, 16, 19, 24, 19, 16, 12, 7, 4, 0]

describe('a scale and an arpeggio', () => {
  const TONES = {
    'of pure tones': [1],
    'of stacked harmonics': STRING,
    'of stacked harmonics with the lowest taken out': NO_FIRST,
  }
  /** A low scale, an arpeggio over two octaves, and a high scale. */
  const WAYS = [
    [34, SCALE],
    [60, ARPEGGIO],
    [74, SCALE],
  ] as const

  for (const [name, partials] of Object.entries(TONES)) {
    it(`${name} are heard note by note, in tune and in time`, () => {
      for (const [low, steps] of WAYS) {
        const made = inTurn(
          steps.map((step) => low + step),
          0.3,
          { partials },
        )
        const playing = heardIn([tones(made.length * 0.3 + 0.2, made)])
        expect(wrongIn(playing, made), `from ${low}`).toEqual([])
      }
    })
  }

  /** The same with a vibrato that goes so many semitones either way, five and a half times a second. */
  const swinging = (steps: readonly number[], low: number, by: number, each: number): Tone[] =>
    steps.map((step, i) => ({
      ...{ atSec: i * each, endSec: (i + 0.9) * each, partials: STRING },
      note: (sec) => low + step + by * Math.sin(2 * Math.PI * 5.5 * sec),
    }))

  it('with a vibrato of half a semitone either way are heard as their notes', () => {
    for (const [low, steps] of WAYS) {
      const made = swinging(steps, low, 0.5, 0.5)
      const playing = heardIn([tones(made.length * 0.5 + 0.2, made)])
      expect(wrongIn(playing, made), `from ${low}`).toEqual([])
    }
  })

  it('are no slides where each note swings, or comes up to its pitch, on the way up', () => {
    const steps = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16]
    const rising = (low: number, each: number, off: (sec: number) => number): void => {
      const made = steps.map((step, i): Tone => ({
        ...{ atSec: i * each, endSec: (i + 0.95) * each, partials: STRING },
        note: (sec) => low + step + off(sec),
      }))
      const { notes } = heardIn([tones(steps.length * each, made)])
      const keys = notes.map(({ note }) => low + Math.round(note - low))
      expect(keys, `from ${low}`).toEqual(steps.map((step) => low + step))
    }
    rising(57, 0.3, (sec) => 0.4 * Math.sin(2 * Math.PI * 5 * sec))
    rising(69, 0.2, (sec) => -0.7 * Math.max(0, 1 - sec / 0.14))
  })

  it('are no trills where the vibrato goes further than halfway to the next key', () => {
    // It is at its two ends the most, and these are a semitone from each other.
    const steps = SCALE.slice(0, 8)
    for (const [low, by] of [
      [57, 0.6],
      [69, 0.6],
      [69.5, 0.4],
    ]) {
      const { kind, notes } = heardIn([tones(3.4, swinging(steps, low, by, 0.4))])
      expect(kind, `from ${low}`).toBe('line')
      const keys = notes.map(({ note }) => low + Math.round(note - low))
      expect(keys, `from ${low}, ${by}`).toEqual(steps.map((step) => low + step))
    }
  })
})

describe('a tune off a worn record', () => {
  it('is the same line as far as it is sure, and its clicks are no drums', () => {
    const steps = [0, 3, 7, 5, 3, 0, -2, 0]
    for (const low of [45, 57, 71]) {
      const notes = steps.map((step) => low + step)
      const made = inTurn(notes, 0.5, { partials: STRING })
      const playing = heardIn([clicking(tones(4, made))])
      const surely = playing.notes.filter(({ sure }) => sure > 0.6)
      expect(wrongIn({ ...playing, notes: surely }, made), `from ${low}`).toEqual([])
      expect(playing.strokes, `from ${low}`).toEqual([])
    }
  })
})

describe('a tune far up', () => {
  const steps = [0, 0, 2, 2, 4, 4, 2, 2, 0, 0, -1, -1, 0, 0, 2, 2]
  const from = (low: number, attackSec: number): Tone[] => {
    const sound = { partials: [1, 0.25, 0.1], attackSec }
    return inTurn(
      steps.map((step) => low + step),
      0.35,
      sound,
    )
  }
  const seconds = steps.length * 0.35

  it('is a line, where a chord would have no notes', () => {
    // Over C6 no chord is looked for: what is found under it is only what these notes leave there.
    for (const low of [88, 90, 93]) {
      const made = from(low, 0.03)
      expect(wrongIn(heardIn([tones(seconds, made)]), made), `from ${low}`).toEqual([])
    }
  })

  it('is not told an octave down where it goes over the highest string of a piano', () => {
    for (const low of [101, 109]) {
      const made = from(low, 0.003)
      expect(wrongIn(heardIn([tones(seconds, made)]), made), `from ${low}`).toEqual([])
    }
  })
})

describe('a tune far down', () => {
  /** Each note of a string that is as thick as they come. */
  const strings = (notes: readonly number[], each: number): Tone[] =>
    inTurn(notes, each, {
      partials: [1, 0.8, 0.6, 0.45, 0.35, 0.28, 0.2, 0.15, 0.1],
      level: (sec) => Math.exp(-sec),
    })

  it('is one line and no chords where it goes under the lowest string of a bass', () => {
    const made = strings([24, 26, 27, 29, 27, 31, 29, 26, 24, 28], 0.5)
    expect(wrongIn(heardIn([tones(5, made)]), made, 90)).toEqual([])
  })

  it('is told as far as the lowest key of a piano', () => {
    // A look that finds no pitch so low finds the third partial of it, which is as loud.
    const made = strings([21, 24, 28, 33, 31, 28, 24, 23, 21, 26], 0.6)
    expect(wrongIn(heardIn([tones(6, made)]), made, 90)).toEqual([])
  })
})

describe('the same note', () => {
  it('struck four times is four notes', () => {
    // Each rings on and is still there when the next is struck.
    for (const [note, each] of [
      [45, 0.5],
      [64, 0.5],
      [72, 0.25],
    ]) {
      const made = Array.from({ length: 4 }, (_, i): Tone => {
        const level = (sec: number): number => Math.exp(-sec / 0.5)
        return {
          atSec: i * each,
          endSec: (i + 1) * each,
          note,
          partials: STRING,
          level,
          attackSec: 0.003,
        }
      })
      const playing = heardIn([tones(4 * each + 0.2, made)])
      expect(wrongIn(playing, made), `${note}, ${each} s apart`).toEqual([])
    }
  })

  it('begun again after a gap of a hundredth of a second is told again', () => {
    // It is let go over 0.03 s and comes up over as much, as a tongue or a gate does it.
    for (const [note, each] of [
      [57, 0.4],
      [69, 0.35],
      [93, 0.4],
    ]) {
      const is = { partials: STRING, attackSec: 0.03, fadeSec: 0.03 }
      const made = inTurn(new Array<number>(8).fill(note), each, is)
      const playing = heardIn([tones(8 * each, made)])
      expect(wrongIn(playing, made), `${note}, ${each} s apart`).toEqual([])
    }
  })

  it('cut short has no other note in the gaps between', () => {
    // A look at the pitch is longer than these gaps: it sees the note before and the one after.
    for (const note of [57, 81]) {
      const made = Array.from({ length: 8 }, (_, i): Tone => {
        return { atSec: 0.4 * i, endSec: 0.4 * i + 0.32, note, fadeSec: 0.02 }
      })
      expect(wrongIn(heardIn([tones(3.2, made)]), made), `from ${note}`).toEqual([])
    }
  })

  /** Eight of them, half a second apart, each dying away for so long until it is cut off. */
  const cutOff = (notes: readonly number[], seconds: number, partials: readonly number[]): Tone[] =>
    Array.from({ length: 8 }, (_, i) => ({
      ...{ atSec: i / 2, endSec: i / 2 + seconds, note: notes[i % notes.length], partials },
      ...{ attackSec: 0.004, fadeSec: 0.005, level: (sec) => 2 * Math.exp(-sec / 0.2) },
    }))

  it('cut off at once has no other note in the silence after it', () => {
    for (const note of [36, 48, 55]) {
      const made = cutOff([note], 0.16, STRING)
      expect(wrongIn(heardIn([tones(4, made)]), made), `from ${note}`).toEqual([])
    }
  })

  it('far down and short is no kick, whether it stays or moves, and that is not said for certain', () => {
    for (const notes of [[28], [33], [36], [31, 36]]) {
      const made = cutOff(notes, 0.2, [1, 0.5])
      const playing = heardIn([tones(4, made)])
      expect(wrongIn(playing, made), notes.join(' ')).toEqual([])
      expect(playing.strokes, notes.join(' ')).toEqual([])
      for (const { sure } of playing.notes) expect(sure, notes.join(' ')).toBeLessThan(0.85)
    }
  })

  it('that gets louder once more on a beat is played again, the less surely the less it does', () => {
    const grid: PlayingGrid = { bpm: 120, beats: 16, beatsPerBar: 4 }
    const [little, much] = [4, 9].map((lostDb) => {
      // Each dies away over half a second, and one of them comes up again then, in 0.01 s.
      const level = (sec: number): number => {
        const since = sec % 0.5
        const lost = Math.max(since / 0.5, sec > 0.5 ? 1 - since / 0.01 : 0)
        return 10 ** ((-lostDb / 20) * lost)
      }
      const made = [0, 2, 4, 5, 7, 5, 5, 4, 2, 0, -1, 0, 4].flatMap((step, i): Tone[] => {
        if (i === 6) return []
        const [atSec, endSec] = [i / 2, i === 5 ? 3.49 : i / 2 + 0.49]
        return [{ atSec, endSec, note: 50 + step, partials: STRING, level, fadeSec: 0.02 }]
      })
      const { notes } = heardIn([tones(8, made)], grid)
      expect(notes, `${lostDb} dB`).toHaveLength(13)
      expect(Math.abs(notes[6].atSec - 3), `${lostDb} dB`).toBeLessThan(0.05)
      return notes[6].sure
    })
    expect(little).toBeLessThan(0.8)
    expect(much).toBeGreaterThan(0.9)
  })

  it('swelling once is one', () => {
    const level = (sec: number): number => 0.1 + 0.9 * Math.sin((Math.PI * sec) / 3) ** 2
    const made = [{ atSec: 0, endSec: 3, note: 57, partials: STRING, level }]
    expect(wrongIn(heardIn([tones(3.2, made)]), made)).toEqual([])
  })
})

describe('a note', () => {
  it('ends where it has died away, or where the next one begins', () => {
    // It falls by 8.7 dB in 0.1 s: a tenth of it is left after 0.23 s, and a hundredth after 0.46.
    const level = (sec: number): number => Math.exp(-sec / 0.1)
    const short = [57, 60, 64].map((note, i): Tone => {
      return { atSec: i, endSec: i + 1, note, partials: STRING, level, attackSec: 0.003 }
    })
    for (const { atSec, endSec } of heardIn([tones(3, short)]).notes) {
      expect(endSec - atSec).toBeGreaterThan(0.18)
      expect(endSec - atSec).toBeLessThan(0.5)
    }
    const { notes } = heardIn([tones(1.6, inTurn([57, 60, 64], 0.5, { partials: STRING }))])
    expect(notes[0].endSec).toBeCloseTo(notes[1].atSec, 1)
    expect(notes[1].endSec).toBeCloseTo(notes[2].atSec, 1)
  })
})

describe('from one note to the next', () => {
  it('a slide is those two notes and none between them', () => {
    for (const [from, to, slide] of [
      [60, 67, 0.15],
      [57, 52, 0.2],
      [64, 66, 0.12],
    ]) {
      // It leaves the first note after 0.8 s and stands on the second `slide` later.
      const note = (sec: number): number =>
        from + (to - from) * Math.max(0, Math.min(1, (sec - 0.8) / slide))
      const { kind, notes } = heardIn([
        tones(2, [{ atSec: 0, endSec: 1.8, note, partials: STRING, attackSec: 0.02 }]),
      ])
      expect(kind).toBe('line')
      expect(notes.map((each) => Math.round(each.note))).toEqual([from, to])
      expect(notes[1].atSec).toBeGreaterThan(0.75)
      expect(notes[1].atSec).toBeLessThan(0.85 + slide)
    }
  })

  it('a quick scale has each of its notes, and one that leads by a semitone is no slide', () => {
    for (const each of [0.1, 0.12]) {
      for (const low of [48, 60, 72]) {
        const notes = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16].map((step) => low + step)
        const made = inTurn(notes, each, { partials: STRING, attackSec: 0.005, fadeSec: 0.01 })
        const playing = heardIn([tones(11 * each, made)])
        expect(wrongIn(playing, made), `from ${low}, ${each} s each`).toEqual([])
      }
    }
  })

  it('a scale of twelve notes in a second has each of them, though it begins at once', () => {
    for (const low of [45, 57]) {
      const notes = SCALE.map((step) => low + step)
      const made = inTurn(notes, 0.08, { partials: STRING, attackSec: 0.005, fadeSec: 0.01 })
      expect(wrongIn(heardIn([tones(1.4, made)]), made, 40), `from ${low}`).toEqual([])
    }
  })

  it('two notes that overlap by a tenth of a second are two notes in turn', () => {
    // Each comes up under the one before it, so when it began is not seen to 30 ms.
    const steps = [0, 2, 3, 7, 5, 3, 2, -2]
    const made = steps.map((step, i): Tone => {
      const is = { partials: STRING, attackSec: 0.03, fadeSec: 0.05 }
      return { atSec: i * 0.5, endSec: (i + 1) * 0.5 + 0.05, note: 62 + step, ...is }
    })
    expect(wrongIn(heardIn([tones(4.3, made)]), made, 50)).toEqual([])
  })

  it('a leap of an octave is one, up and down', () => {
    const made = inTurn([48, 60, 48, 60, 72, 60, 48, 36], 0.4, { partials: STRING })
    expect(wrongIn(heardIn([tones(3.4, made)]), made)).toEqual([])
  })
})

describe('what hides a note', () => {
  it('a note that still rings an octave under the next one is not heard again in its place', () => {
    const level = (sec: number): number => Math.exp(-sec / 0.8)
    const made = [55, 67, 59, 71, 62, 74].map((note, i): Tone => {
      return { atSec: i * 0.5, endSec: (i + 1) * 0.5, note, partials: STRING, level, fadeSec: 0.3 }
    })
    expect(wrongIn(heardIn([tones(3.5, made)]), made)).toEqual([])
  })

  it('a recording that lies halfway between two keys has each note once, with its vibrato', () => {
    const made = [57, 60, 62, 64, 62, 57].map((key, i): Tone => {
      const note = (sec: number): number => key + 0.5 + 0.25 * Math.sin(2 * Math.PI * 5 * sec)
      return { atSec: i * 0.6, endSec: (i + 1) * 0.6, note, partials: STRING }
    })
    expect(wrongIn(heardIn([tones(4, made)]), made)).toEqual([])
  })

  it('a low string whose second harmonic is the louder is not heard an octave up', () => {
    const partials = [0.25, 1, 0.5, 0.35, 0.2, 0.12]
    const made = inTurn([28, 33, 31, 36, 35, 40], 0.5, { partials })
    const wide = made.map((tone) => ({ ...tone, note: written(tone) + 8 }))
    for (const each of [made, wide]) {
      expect(wrongIn(heardIn([tones(3.2, each)]), each)).toEqual([])
    }
  })

  it('a long reverb under a line adds no note to it and makes no chord of it', () => {
    const made = inTurn([57, 60, 64, 62, 60, 65, 64, 57], 0.5, { partials: STRING })
    const dry = tones(6, made)
    // A room as echoes drawn from a seed: 60 dB down after 2.5 s, and together as loud as the line.
    const chance = seededRandom(3, 'room')
    const wet = new Float32Array(dry.length)
    for (let echo = 0; echo < 900; echo += 1) {
      const sec = 0.005 + 2.5 * chance() ** 1.5
      const gain = (chance() < 0.5 ? -1 : 1) * 0.11 * 10 ** ((-3 * sec) / 2.5)
      const late = Math.round(sec * SAMPLE_RATE)
      for (let i = late; i < dry.length; i += 1) wet[i] += gain * dry[i - late]
    }
    const sum = (samples: Float32Array): number =>
      samples.reduce((all, each) => all + each * each, 0)
    expect(sum(wet) / sum(dry)).toBeGreaterThan(0.5)
    const playing = heardIn([dry.map((each, i) => each + wet[i])])
    expect(playing.chords).toEqual([])
    expect(wrongIn(playing, made)).toEqual([])
  })
})

describe('the key of a line', () => {
  type Long = readonly [note: number, seconds: number]
  /** A line whose notes follow one another, each so many cents high. */
  const lineOf = (notes: readonly Long[], cents: (i: number) => number = () => 0): Playing => {
    let at = 0
    const made = notes.map(([note, seconds], i): Tone => {
      const atSec = at
      at += seconds
      return { atSec, endSec: at - 0.03, note: note + cents(i) / 100, partials: STRING }
    })
    return heardIn([tones(at, made)])
  }

  it('is the one whose scale has all of its notes, though its longest are the first of another', () => {
    const { key } = lineOf([
      ...([
        [68, 0.5],
        [76, 0.5],
        [76, 0.5],
        [66, 0.25],
      ] as const),
      // E major has no D.
      ...([
        [76, 0.5],
        [66, 0.25],
        [78, 0.25],
        [74, 0.5],
      ] as const),
    ])
    expect(key).toEqual({ root: 9, mode: 'major' })
  })

  it('is told of one that is a quarter of a tone high, and by its tonic where two have its scale', () => {
    const { key } = lineOf(
      [
        ...([
          [60, 0.5],
          [65, 0.25],
          [57, 0.5],
          [60, 0.5],
        ] as const),
        ...([
          [57, 1],
          [64, 0.5],
          [64, 0.25],
          [59, 1],
        ] as const),
      ],
      (i) => [44, 44, 52, 44, 52, 44, 44, 44][i],
    )
    expect(key).toEqual({ root: 9, mode: 'minor' })
  })

  it('is the one that was heard of it where it has two notes that lie in it, and none else', () => {
    const made = inTurn([58, 65, 58, 65], 0.4, { partials: STRING })
    const sound = [tones(1.6, made)]
    const heard = hearSound(sound, SAMPLE_RATE)
    const value = { root: 5, mode: 'major' } as const
    const inKey = { ...heard, key: { value, sure: 0.9 } }
    expect(playingText(playingOf(sound, SAMPLE_RATE, inKey))).toContain('Bb3 F4 Bb3 F4')
    const without = playingOf(sound, SAMPLE_RATE, { ...heard, key: null })
    expect(without.key).toBeNull()
    // E minor has neither of the two, so what was heard of the whole is not their key.
    const other = { value: { root: 4, mode: 'minor' }, sure: 0.9 } as const
    expect(playingOf(sound, SAMPLE_RATE, { ...heard, key: other }).key).toBeNull()
  })
})
