import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import {
  applyFeel,
  type BarShape,
  type BeatNote,
  follow,
  nearestChords,
  type Reading,
  readChord,
  readChords,
  readKey,
  readNoteList,
  readNotes,
  readPitch,
  readPitchClass,
  readRhythm,
  readSteps,
} from '../music'

/** What the notation is made of, whole and in pieces, and a few signs it has no use for. */
const PIECES = [
  ...['C4', 'D4', 'F#3', 'Bb2', '60', 'D', 'H4', 'C10', 'r', 'rest', 'z', '_', 'Dm9', 'G7', 'H7'],
  ...['F#m7b5', 'Cmaj7', 'C6/9', 'A/C#', 'C7(b9,#11)', '%', 'N.C.', 'x', 'X', 'o', '.', '-', '0'],
  ...['1', '9', ':', ':1', ':0.5', ':1/3', ':0', ':-1', '@', '@80', '@0.8', '@999', '~', '*', '*2'],
  ...[' ', ' ', ' ', ' | ', '|', ',', '(', ')', ')*2', ')*64', '[', ']', '/', '#', 'b', 'm', 'sus'],
  ...[
    'add',
    '+',
    '°',
    'Δ',
    '♯',
    '♭',
    '\n',
    '\t',
    '"',
    '\\',
    'é',
    '😀',
    '\u0000',
    '__proto__',
    'e9',
  ],
]

const SHAPES: BarShape[] = [
  { beatsPerBar: 4, bars: 4 },
  { beatsPerBar: 3.5, bars: 3, pickup: 1 },
  { beatsPerBar: 3, bars: 1 },
  { beatsPerBar: 4, bars: 12, pickup: 2 },
]

/** Five, so that each comes by every one of the four shapes. */
const STYLES = ['chords', 'arp', 'strum', 'bass', 'bass'] as const

function nonsense(count: number, pieces: number): string[] {
  const random = seededRandom(11, 'nonsense', pieces)
  return Array.from({ length: count }, () =>
    Array.from(
      { length: Math.floor(random() * pieces) },
      () => PIECES[Math.floor(random() * PIECES.length)],
    ).join(''),
  )
}

type Timed = Omit<BeatNote, 'note'> & { readonly note?: number }

/** What is wrong with what a reader returned, or nothing: one answer, as there are very many. */
function amiss({ value, issues }: Reading<readonly Timed[]>): string | undefined {
  const bad = value.find(
    ({ beat, beats, velocity, note = 60 }) =>
      !Number.isFinite(beat) ||
      !Number.isFinite(beats) ||
      beats <= 0 ||
      !(velocity > 0 && velocity <= 1) ||
      !Number.isInteger(note) ||
      note < 0 ||
      note > 127,
  )
  if (bad) return JSON.stringify(bad)
  if (issues.length > 20) return `${issues.length} issues`
  const odd = issues.find(({ message, bar = 1 }) => message.length < 10 || !Number.isInteger(bar))
  return odd && JSON.stringify(odd)
}

/** Everything there is to read a text, asked to read this one. */
function readAll(text: string, beside: string, shape: BarShape, i: number) {
  return {
    names: [readPitch(text), readPitchClass(text), readKey(text), readChord(text)],
    near: nearestChords(text),
    chords: readChords(i % 2 === 0 ? text : [text, beside], shape),
    rhythm: readRhythm(text, shape, { step: 0.5 }),
    others: [
      readNotes(text, shape),
      readSteps({ [text]: beside, kick: text }, shape),
      readNoteList([[0, 1, text], { at: i % 5, beats: 1, note: beside }, text], shape),
    ],
  }
}

/** Seconds this process has worked since `began`, whatever else the machine has been doing. */
function worked(began: NodeJS.CpuUsage): number {
  const { user, system } = process.cpuUsage(began)
  return (user + system) / 1e6
}

describe('nonsense', () => {
  it('is read without a throw, into notes that can be played or none, all of it within three seconds', () => {
    const texts = nonsense(3000, 16)
    const shapeOf = (i: number): BarShape => SHAPES[i % SHAPES.length]
    const began = process.cpuUsage()
    const readings = texts.map((text, i) =>
      readAll(text, texts[(i + 1) % texts.length], shapeOf(i), i),
    )
    expect(worked(began)).toBeLessThan(3)

    let read = 0
    readings.forEach(({ near, chords, rhythm, others }, i) => {
      const text = JSON.stringify(texts[i])
      for (const reading of [rhythm, ...others]) expect(amiss(reading), text).toBeUndefined()
      for (const { beat, beats, chord } of chords.value) {
        const right = Number.isFinite(beat) && beats > 0 && (!chord || chord.tones.length > 0)
        expect(right, text).toBe(true)
      }
      expect(chords.issues.length).toBeLessThanOrEqual(20)
      expect(near.filter((symbol) => !readChord(symbol))).toEqual([])
      read += others.reduce((sum, { value }) => sum + value.length, chords.value.length)

      // What was read can be followed and felt, whatever it is.
      const { notes } = follow(chords.value, {
        ...{ style: STYLES[i % 5], line: 'walk', low: 40, high: 76 },
        ...{ rhythm: rhythm.value, seed: i, place: [texts[i]], shape: shapeOf(i) },
      })
      const felt = applyFeel(notes, { shift: 0.1, loud: 0.5 }, i, [texts[i]], ({ note }) => note)
      expect(amiss({ value: felt, issues: [] }), text).toBeUndefined()
    })
    // Enough of it can be read for this to say something.
    expect(read).toBeGreaterThan(10_000)
  })

  it('is answered in words when it is no text at all', () => {
    const shape = SHAPES[0]
    const deep: unknown[] = []
    let inner = deep
    for (let i = 0; i < 5000; i += 1) {
      const next: unknown[] = []
      inner.push(next)
      inner = next
    }
    const things = [0, -1, NaN, Infinity, null, undefined, true, {}, [], [[]], [null], deep]
    for (const thing of [...things, { at: 0 }, [{ toString: null }], Symbol('note'), () => 1]) {
      const text = thing as string
      for (const reading of [
        readNotes(text, shape),
        readRhythm(text, shape),
        readNoteList(thing, shape),
        readNoteList([thing, [thing, thing, thing, thing]], shape),
        readSteps(thing as Record<string, string>, shape),
        readSteps({ kick: text }, shape),
      ]) {
        expect(amiss(reading)).toBeUndefined()
        expect(reading.value).toEqual([])
        expect(reading.issues.length).toBeGreaterThan(0)
      }
      expect(readChords(text, shape).value).toEqual([])
      expect(readChords([text, text], shape).issues.length).toBeGreaterThan(0)
      for (const read of [readPitch, readPitchClass, readKey, readChord]) {
        if (typeof thing !== 'number') expect(read(text)).toBeUndefined()
      }
    }
  })

  it('takes no longer than its length explains, a hundred thousand signs of it', () => {
    const [long] = nonsense(1, 120_000)
    const texts = [
      long,
      ...['(', '[', ')', ']', '|', '~', ':', '@', '%', 'x', '1', 'b', '/', ' '].map((sign) =>
        sign.repeat(100_000),
      ),
      ...['(C4', '[C4 ', 'C4 ', 'Dm9 ', 'Dm9 | ', 'C4:1/3~ ', 'x.|', '((((', '()', '[]', '(|'].map(
        (piece) => piece.repeat(20_000),
      ),
      // With something on either side, and as one symbol.
      ...['|', ' ', '-', '.'].map((sign) => `C${sign.repeat(100_000)}C`),
      ...['b9', 'add9', '(11)', 'sus'].map((more) => `C7${more.repeat(25_000)}`),
    ]
    const began = process.cpuUsage()
    for (const text of texts) {
      const shape: BarShape = { beatsPerBar: 4, bars: 64, pickup: 2 }
      readPitch(text)
      readKey(text)
      readChord(text)
      nearestChords(text)
      for (const reading of [
        readNotes(text, shape),
        readRhythm(text, shape),
        readSteps({ [text]: text }, shape),
        readNoteList([[0, 1, text]], shape),
      ]) {
        expect(amiss(reading)).toBeUndefined()
        const said = reading.issues.reduce((sum, { message }) => sum + message.length, 0)
        expect(said).toBeLessThan(20 * 300)
      }
      for (const { value, issues } of [readChords(text, shape), readChords([text], shape)]) {
        expect(value.length).toBeLessThanOrEqual(20_000)
        expect(issues.length).toBeLessThanOrEqual(20)
      }
    }
    expect(worked(began)).toBeLessThan(6)
  }, 30_000)
})
