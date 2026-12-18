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

/**
 * Seconds this process has worked for `run`, whatever else the machine has been
 * doing. How long they are depends on the machine, so one work is held against
 * another and never against a figure.
 */
function worked(run: () => void): number {
  const began = process.cpuUsage()
  run()
  const { user, system } = process.cpuUsage(began)
  return (user + system) / 1e6
}

describe('nonsense', () => {
  it('is read without a throw, into notes that can be played or none, in about the time that music takes', () => {
    const texts = nonsense(3000, 16)
    const shapeOf = (i: number): BarShape => SHAPES[i % SHAPES.length]
    const readOf = (these: readonly string[]) =>
      these.map((text, i) => readAll(text, these[(i + 1) % these.length], shapeOf(i), i))
    let readings: ReturnType<typeof readOf> = []
    const music = texts.map(({ length }) => 'C4 D4:2 r F#3 | Dm9 G7 '.repeat(5).slice(0, length))
    const usual = worked(() => readOf(music))
    const odd = worked(() => {
      readings = readOf(texts)
    })
    expect(odd).toBeLessThan(3 * usual)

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
    /** Each of them as it is with so many hundredths of its signs. */
    const texts: readonly ((hundredths: number) => string)[] = [
      (hundredths) => long.slice(0, (long.length * hundredths) / 100),
      ...['(', '[', ')', ']', '|', '~', ':', '@', '%', 'x', '1', 'b', '/', ' '].map(
        (sign) => (hundredths: number) => sign.repeat(1000 * hundredths),
      ),
      ...['(C4', '[C4 ', 'C4 ', 'Dm9 ', 'Dm9 | ', 'C4:1/3~ ', 'x.|', '((((', '()', '[]', '(|'].map(
        (piece) => (hundredths: number) => piece.repeat(200 * hundredths),
      ),
      // With something on either side, and as one symbol.
      ...['|', ' ', '-', '.'].map(
        (sign) => (hundredths: number) => `C${sign.repeat(1000 * hundredths)}C`,
      ),
      ...['b9', 'add9', '(11)', 'sus'].map(
        (more) => (hundredths: number) => `C7${more.repeat(250 * hundredths)}`,
      ),
    ]
    const shape: BarShape = { beatsPerBar: 4, bars: 64, pickup: 2 }
    function read(text: string): void {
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
    for (const text of texts) {
      const [whole, tenth] = [text(100), text(10)]
      // Ten tenths of it, one after the other, are as many signs and as much work.
      function isMore(): boolean {
        const tenths = worked(() => {
          for (let i = 0; i < 10; i += 1) read(tenth)
        })
        return worked(() => read(whole)) > 3 * tenths + 0.05
      }
      // Once can be chance on a busy machine, and three times in a row is not.
      expect(isMore() && isMore() && isMore(), JSON.stringify(tenth.slice(0, 20))).toBe(false)
    }
  }, 60_000)
})
