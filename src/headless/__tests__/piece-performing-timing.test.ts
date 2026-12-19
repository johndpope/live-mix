// When the notes of a piece are struck and how long they are held once a hand
// performs it, by what its document says beside them: the pedal of the part,
// the sections and the round, and what plays it.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { perform, type PlayedNote } from '../piece/perform'
import { strikesOf } from '../piece/strikes'
import { pieceOf, STRICT } from './piece-support'

/** A hand that keeps the beat and strikes each note as hard as it is written. */
const EVEN = { voice: 0, contour: 0, bend: 0, close: 0 }

/** What the one part of a piece strikes before a foot does anything, a beat being a second. */
async function struckIn(document: JsonObject): Promise<PlayedNote[]> {
  const piece = await pieceOf({ tempo: 60, feel: STRICT, performing: EVEN, ...document })
  const all = strikesOf(piece, piece.parts[0], timelineOf(piece))
  return all.flatMap(({ strikes }) => strikes.map(({ note }) => note))
}

/** The milliseconds that the notes of one beat lie apart. */
function apartOn(notes: readonly PlayedNote[], beat: number): number {
  const its = notes.filter((note) => Math.abs(note.beat - beat) < 1e-6)
  const struck = its.map(({ atSec }) => atSec)
  return 1000 * (Math.max(...struck) - Math.min(...struck))
}

describe('a note that nothing follows', () => {
  /** What is held of a second each, of the first note and of one four seconds after it. */
  const heldWith = async (pedal?: JsonValue): Promise<number[]> => {
    const notes = await struckIn({
      parts: { keys: { sound: 'felt-piano', ...(pedal !== undefined && { pedal }) } },
      sections: {
        A: { bars: 2, play: { keys: 'C4:1 r:3 | E4:1 r:3' } },
        B: { bars: 1, play: { keys: 'C4:4' } },
      },
      form: 'A B',
    })
    return notes.slice(0, 2).map(({ durSec }) => Math.round(1e6 * durSec) / 1e6)
  }
  const [SOON, LATE] = [0.55, 0.82]
  /** A pedal that is so far down from each of these beats on. */
  const marks = (...all: [beat: number, depth: number][]): JsonValue => all

  it('is let go soon where the pedal is down from then until just before its end', async () => {
    expect(await heldWith('chords')).toEqual([SOON, SOON])
    expect(await heldWith('down')).toEqual([SOON, SOON])
    expect(await heldWith({ change: 'chords', depth: 0.9 })).toEqual([SOON, SOON])
    // It is changed with the next stroke, which is where the note is written to end.
    expect(await heldWith('beats')).toEqual([SOON, SOON])
    // It goes down while the key is.
    expect(await heldWith(marks([0.3, 1]))).toEqual([SOON, SOON])
  })

  it('is held for longer where the foot leaves it before that, or is not all the way down', async () => {
    expect(await heldWith()).toEqual([LATE, LATE])
    expect(await heldWith('off')).toEqual([LATE, LATE])
    expect(await heldWith({ change: 'chords', depth: 0.5 })).toEqual([LATE, LATE])
    // It comes up half a second after the first of them, and again after the other.
    expect(await heldWith(0.5)).toEqual([LATE, LATE])
    expect(await heldWith(marks([0, 1], [4, 0]))).toEqual([SOON, LATE])
    expect(await heldWith(marks([0, 1], [0.7, 0], [2, 1]))).toEqual([LATE, SOON])
    expect(await heldWith(marks([0, 1], [0.7, 0.5]))).toEqual([LATE, LATE])
    // Down at last, but only once the key would be up.
    expect(await heldWith(marks([0.6, 1]))).toEqual([LATE, SOON])
  })

  it('is held for longer also where all of it is shorter than the foot needs to be there', async () => {
    const [{ durSec }] = await struckIn({
      parts: { keys: { sound: 'felt-piano', pedal: marks([0, 1], [0.025, 0]) } },
      sections: { A: { bars: 1, play: { keys: { notes: [[0, 0.05, 'C4']] } } }, B: { bars: 1 } },
      form: 'A B',
    })
    expect(durSec).toBeCloseTo(0.05 * LATE, 6)
  })

  it('has the foot of the round it is in, in a piece that goes round', async () => {
    const heldLast = async (pedal: JsonValue, beats = 1): Promise<number> => {
      const notes = await struckIn({
        ...{ loop: true, parts: { keys: { sound: 'felt-piano', pedal } } },
        sections: { A: { bars: 1, play: { keys: { notes: [[3, beats, 'E4']] } } } },
      })
      return notes[0].durSec
    }
    expect(await heldLast(marks([0, 1]))).toBeCloseTo(SOON, 6)
    // From half of the last beat on it is up, and in the first of the next round as well.
    expect(await heldLast(marks([2, 1], [3.5, 0]))).toBeCloseTo(LATE, 6)
    // One of two beats is over in the next round, where the foot does what it did in this one.
    expect(await heldLast(marks([0, 1]), 2)).toBeCloseTo(1.5, 6)
    expect(await heldLast(marks([0, 1], [0.5, 0], [2, 1]), 2)).toBeCloseTo(2 * LATE, 6)
  })
})

describe('quick notes that are held for half of their time', () => {
  const QUICK: JsonObject = { tempo: 160, parts: { keys: 'felt-piano' } }
  const LINE = 'C5:1/4 D5 E5 F5 G5 A5 B5 C6'
  /** What is played so, with how long the hand holds each note beside how long it is written, and beside the way to the next. */
  async function heldIn(
    play: JsonValue,
    over: JsonObject = {},
  ): Promise<{ written: number; held: number; next: number }[]> {
    const document = { ...QUICK, sections: { A: { bars: 1, chords: 'Am', play: { keys: play } } } }
    const [written, played] = [
      await struckIn({ ...document, performing: false, ...over }),
      await struckIn({ ...document, ...over }),
    ]
    // The last of a piece is held to its end.
    return played.slice(0, -1).map(({ atSec, durSec }, n) => ({
      ...{ written: written[n].durSec, held: durSec, next: played[n + 1].atSec - atSec },
    }))
  }

  it.each<[string, JsonValue, JsonObject]>([
    ['a line', { notes: LINE, hold: 0.5 }, {}],
    ['a row of steps', { steps: { C4: 'xxxxxxxx' }, hold: 0.5 }, {}],
    ['chords played one note at a time', { follow: 'arp', every: 0.25, hold: 0.5 }, {}],
    [
      'a line of bows',
      { notes: LINE, hold: 0.5 },
      { tempo: 120, parts: { keys: 'chamber-strings' } },
    ],
    [
      'a line on an instrument that joins what is held',
      { notes: 'C4:1/4 D4 E4 F4 G4 A4 B4 C5', hold: 0.5 },
      { parts: { keys: { sound: 'hand-horn', params: { play: 'Solo' } } } },
    ],
  ])('are let go before they end in %s', async (_, play, over) => {
    const notes = await heldIn(play, over)
    expect(notes.length).toBeGreaterThan(6)
    for (const { written, held, next } of notes) {
      expect(written / next).toBeCloseTo(0.5, 6)
      expect(held).toBeLessThan(written)
      // As any other note before a rest, and no sooner.
      expect(held).toBeGreaterThan(0.7 * written)
    }
  })

  it('are let go so however little is missing to the next', async () => {
    for (const { written, held, next } of await heldIn({ notes: LINE, hold: 0.95 })) {
      expect(written / next).toBeCloseTo(0.95, 6)
      expect(held).toBeLessThan(0.9 * written)
    }
  })

  it.each<[string, JsonValue]>([
    ['until that', LINE],
    ['until that, in thirds of a beat', 'C5:1/3 D5 E5 F5 G5 A5 B5 C6 B5 A5 G5 F5'],
    ['for a little longer', { notes: LINE, hold: 1.1 }],
  ])('are held into the next where they are written to last %s', async (_, play) => {
    const notes = await heldIn(play)
    expect(notes.length).toBeGreaterThan(6)
    for (const { held, next } of notes) expect(held - next).toBeCloseTo(0.05, 6)
  })
})

describe('a tune with a pickup', () => {
  /** The pickup, two notes at a time, and the first bar that it leads to. */
  const howOf = async (over: JsonObject): Promise<number[][]> => {
    const notes = await struckIn({
      ...{ performing: { bend: 0, close: 0 }, feel: { ...STRICT, shape: 0.5 } },
      parts: { keys: 'felt-piano' },
      sections: {
        A: {
          bars: 2,
          pickup: 1,
          play: { keys: '[G3 E4]:0.5 [C4 G4]:0.5 | C5:1 B4:1 A4:2 | F4:2 r:2' },
        },
        B: { bars: 2, play: { keys: 'C4:1 B3:1 A3:2 | F3:2 r:2' } },
        Rest: { bars: 2 },
      },
      ...over,
    })
    // When each is struck, counted from the first beat of its bar, how long it is held and how hard.
    return [notes.slice(0, 5), notes.slice(8, 13)].map((its) =>
      its.flatMap(({ atSec, durSec, gain }) => {
        const since = atSec - its[4].atSec
        // The first of all is played at the end of a round of 32 seconds.
        return [since > 4 ? since - 32 : since, durSec, gain]
      }),
    )
  }

  it('has it played the first time as it is when the tune comes back', async () => {
    const [first, again] = await howOf({ form: 'A A B' })
    again.forEach((value, n) => expect(value, `${n}`).toBeCloseTo(first[n], 6))
  })

  it('has it so in a piece that goes round, where the first is played at its end', async () => {
    // The first comes after the tune itself, and the second after a rest.
    const [first, again] = await howOf({ form: 'A Rest A A', loop: true })
    again.forEach((value, n) => expect(value, `${n}`).toBeCloseTo(first[n], 6))
  })
})

describe('a chord just before the next section', () => {
  /** A chord of six on each sixteenth of a bar, the same in both sections. */
  const chords = {
    notes: Array.from({ length: 16 }, (_, n) =>
      [40, 47, 52, 56, 59, 64].map((pitch) => [n / 4, 0.25, pitch]),
    ).flat(),
  }
  const strummed = (over: JsonObject): Promise<PlayedNote[]> =>
    struckIn({
      ...{ tempo: 140, performing: { ...EVEN, spread: 2 } },
      // The lowest note carries it, so that the highest comes last.
      parts: { keys: { sound: 'acoustic-guitar', role: 'bass' } },
      sections: { A: { bars: 1, play: { keys: chords } }, B: { like: 'A' } },
      ...{ form: 'A B', ...over },
    })

  it('is spread no further than the one before it is, which also has one after it', async () => {
    const notes = await strummed({})
    // Four tenths of a sixteenth.
    expect(apartOn(notes, 3.5)).toBeCloseTo(0.4 * (15_000 / 140), 6)
    expect(apartOn(notes, 3.75)).toBeCloseTo(apartOn(notes, 3.5), 6)
    // The very last has all the time there is.
    expect(apartOn(notes, 7.75)).toBeGreaterThan(100)
    expect(apartOn(await strummed({ loop: true }), 7.75)).toBeCloseTo(apartOn(notes, 3.5), 6)
  })
})

describe('a key that is in the tune and in the chord under it', () => {
  it('is struck once', async () => {
    const notes = await struckIn({
      performing: { bend: 0, close: 0 },
      parts: { keys: { sound: 'felt-piano', role: 'chords' } },
      sections: { A: { bars: 1, play: { keys: ['F#4:2 A4:2', '[D3 A3 F#4]:4'] } } },
    })
    const twice = notes.filter(({ note, beat }) => note === 66 && beat === 0)
    expect(twice.map(({ atSec }) => atSec)).toEqual([0, 0])
    expect(apartOn(notes, 0)).toBeGreaterThan(5)
  })
})

describe('an instrument that takes only so long for one chord', () => {
  const apart = async (sound: string, performing: JsonObject = {}): Promise<number> => {
    const notes = await struckIn({
      performing: { ...EVEN, ...performing },
      parts: { keys: { sound, role: 'bass' } },
      sections: { A: { bars: 1, play: { keys: '[C3 D3 F3 G3 A3 B3]:4' } } },
    })
    return apartOn(notes, 0)
  }

  it('has all of a chord within six tenths of that, however far its hand would spread it', async () => {
    const asked: readonly JsonObject[] = [{}, { spread: 2, amount: 2 }]
    for (const performing of asked) {
      expect(await apart('pedal-steel', performing)).toBeCloseTo(0.6 * 50, 6)
      expect(await apart('chord-harp', performing)).toBeCloseTo(0.6 * 30, 6)
    }
    expect(await apart('bent-blade', { spread: 2, amount: 2 })).toBeCloseTo(0.6 * 60, 6)
    // The same hand on strings that are picked one by one.
    expect(await apart('acoustic-guitar')).toBeGreaterThan(60)
  })
})

describe('a line on an instrument that joins a key that is held to the next', () => {
  const STEPS = 'C2:1 D2:1 Eb2:1 F2:1 | G2:1 F2:1 Eb2:1 D2:1'
  /** How many milliseconds each is still held once the next is struck, the first again after the last where it goes round. */
  const overIn = async (part: JsonObject, over: JsonObject = {}): Promise<number[]> => {
    const document = {
      parts: { it: part },
      sections: { A: { bars: 2, play: { it: STEPS } } },
      form: 'A A',
      ...over,
    }
    const piece = await pieceOf({ tempo: 60, performing: true, ...document })
    const timeline = timelineOf(piece)
    const [{ notes }] = perform(piece, timeline)
    const then = piece.loop ? [{ ...notes[0], atSec: notes[0].atSec + timeline.seconds }] : []
    return [...notes.slice(1), ...then].map(
      ({ atSec }, n) => 1000 * (notes[n].atSec + notes[n].durSec - atSec),
    )
  }
  /** The last of each section is let go sooner than the others, which wait for the next to a hair. */
  const isStruckAnew = (over: readonly number[]): boolean =>
    over.every((ms, n) => ms < -0.5 && (n % 8 === 7 || ms > -2))

  it.each<[string, JsonObject]>([
    ['acid-bass', {}],
    ['fm-bass', {}],
    ['ladder-bass', {}],
    ['sub-bass', {}],
    ['pedal-steel', {}],
    ['hand-horn', { play: 'Solo' }],
    ['ember', { voiceMode: 'Legato' }],
    // It would sweep the strings of both.
    ['chord-harp', {}],
  ])(
    'has each note of %s struck by itself, however its hand and its feel move it',
    async (sound, params) => {
      const part = { sound, params }
      expect(await overIn(part)).toSatisfy(isStruckAnew)
      expect(await overIn(part, { loop: true })).toSatisfy(isStruckAnew)
      const loose = { feel: { loose: 1 }, performing: { length: 2 }, tempo: 133 }
      expect(await overIn(part, loose)).toSatisfy(isStruckAnew)
    },
  )

  it.each(['chord-harp', 'pedal-steel'])(
    'has no key of a chord of %s still down when the next chord begins, whatever comes while it is held',
    async (sound) => {
      const chords = '[C3 E3 G3]:4 | [D3 F3 A3]:4 | [C3 E3 G3]:4 | [D3 F3 A3]:4'
      const tune = 'C4:1 D4 E4 D4 | F4:1 E4 D4 E4 | G4:1 E4 C4 D4 | F4:1 D4 A3 B3'
      const feels: readonly JsonObject[] = [{}, { loose: 1 }]
      for (const play of [{ follow: 'strum' }, [tune, chords]]) {
        for (const feel of feels) {
          const piece = await pieceOf({
            ...{ tempo: 80, loop: true, performing: true, feel, parts: { it: { sound } } },
            sections: { A: { bars: 4, chords: 'C | Dm | C | Dm', play: { it: play } } },
          })
          const timeline = timelineOf(piece)
          const [{ notes }] = perform(piece, timeline)
          const inBar = (bar: number): PlayedNote[] =>
            notes.filter(({ beat }) => Math.floor(beat / 4) === bar)
          const over = [0, 1, 2, 3].map((bar) => {
            const next = Math.min(...inBar((bar + 1) % 4).map(({ atSec }) => atSec))
            const begins = bar < 3 ? next : next + timeline.seconds
            return Math.max(...inBar(bar).map(({ atSec, durSec }) => atSec + durSec - begins))
          })
          expect(over).toSatisfy((all: number[]) => Math.max(...all) < 0)
        }
      }
    },
  )

  it('is held into the next where the same instrument strikes each key', async () => {
    const held = async (part: JsonObject): Promise<number> =>
      Math.max(...(await overIn(part, { feel: STRICT })))
    expect(await held({ sound: 'pedal-steel', params: { range: 0 } })).toBeCloseTo(40, 6)
    expect(await held({ sound: 'hand-horn' })).toBeCloseTo(60, 6)
    expect(await held({ sound: 'ember', params: { voiceMode: 'Mono' } })).toBeCloseTo(25, 6)
    expect(await held({ sound: 'ember' })).toBeCloseTo(25, 6)
    expect(await held({ sound: 'chord-harp', params: { strum: 0 } })).toBeCloseTo(15, 6)
  })

  it('goes by what its preset sets as well', async () => {
    expect(await overIn({ sound: 'ember', preset: 'Sync Lead' })).toSatisfy(isStruckAnew)
    expect(await overIn({ sound: 'hand-horn', preset: 'Quick lip slurs' })).toSatisfy(isStruckAnew)
    expect(await overIn({ sound: 'pedal-steel', preset: 'Short twang' })).not.toSatisfy(
      isStruckAnew,
    )
  })

  it('slides where its document says so', async () => {
    const play = { it: { notes: STEPS, hold: 1.04 } }
    const over = await overIn(
      { sound: 'acid-bass' },
      { feel: STRICT, performing: EVEN, sections: { A: { bars: 2, play } } },
    )
    // Over the end of a section as well.
    expect(over).toEqual(Array(15).fill(expect.closeTo(40, 6)))
  })
})
