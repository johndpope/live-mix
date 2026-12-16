// One note at a time: which notes are heard, from when to when, and how they are tuned.

import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { type Playing } from '../playing'
import { clicking, heardIn, SAMPLE_RATE, type Tone, tones } from './played-set'

/** A tone with the pitch itself taken out: only its multiples say what it is. */
const NO_FIRST = [0, 1, 0.8, 0.6, 0.5, 0.4, 0.3, 0.25]
const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]

/** Notes one after another, each so long and let go a little before the next. */
const inTurn = (notes: readonly number[], each: number, is: Partial<Tone> = {}): Tone[] =>
  notes.map((note, i) => ({ atSec: i * each, endSec: (i + 0.9) * each, note, ...is }))

const written = ({ note }: Tone): number => (typeof note === 'number' ? note : note(0))

/** What is wrong with the notes that were heard, beside the ones that were made. */
function wrongIn({ kind, notes }: Playing, made: readonly Tone[], mostLateMs = 30): string[] {
  const wrong: string[] = []
  if (kind !== 'line') wrong.push(`it is heard as ${kind}`)
  if (notes.length !== made.length) {
    wrong.push(
      `${notes.length} notes for ${made.length}: ${notes.map((n) => n.note.toFixed(1)).join(' ')}`,
    )
  }
  made.forEach((tone, i) => {
    const heard = notes[i]
    if (!heard) return
    const cents = 100 * (heard.note - written(tone))
    const late = 1000 * (heard.atSec - tone.atSec)
    if (Math.abs(cents) > 10) wrong.push(`note ${i + 1} is ${cents.toFixed(0)} cents off`)
    if (Math.abs(late) > mostLateMs) wrong.push(`note ${i + 1} is ${late.toFixed(0)} ms late`)
  })
  return wrong
}

const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0]
const ARPEGGIO = [0, 4, 7, 12, 16, 19, 24, 19, 16, 12, 7, 4, 0]

// A minute of sound in all: where others use the machine too, that can take a while.
describe('a scale and an arpeggio', { timeout: 30_000 }, () => {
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

  it('with a vibrato of half a semitone either way are heard as their notes', () => {
    for (const [low, steps] of WAYS) {
      const made = steps.map((step, i): Tone => {
        const note = (sec: number): number => low + step + 0.5 * Math.sin(2 * Math.PI * 5.5 * sec)
        return { atSec: i * 0.5, endSec: (i + 0.9) * 0.5, note, partials: STRING }
      })
      const playing = heardIn([tones(made.length * 0.5 + 0.2, made)])
      expect(wrongIn(playing, made), `from ${low}`).toEqual([])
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
  it('is a line, where a chord would have no notes', () => {
    // Over C6 no chord is looked for: what is found under it is only what these notes leave there.
    const steps = [0, 0, 2, 2, 4, 4, 2, 2, 0, 0, -1, -1, 0, 0, 2, 2]
    for (const low of [88, 90, 93]) {
      const made = inTurn(
        steps.map((step) => low + step),
        0.35,
        { partials: [1, 0.25, 0.1], attackSec: 0.03 },
      )
      expect(wrongIn(heardIn([tones(steps.length * 0.35, made)]), made), `from ${low}`).toEqual([])
    }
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
