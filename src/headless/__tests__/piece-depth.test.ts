// How deep a part goes once a hand plays it. Its instrument is heard first, and
// then each of its notes is struck so that it comes out as much louder than the
// next as its player means it to.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { inDepth } from '../piece/depth'
import { type PartSound } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { mixOf } from '../piece/mix'
import { prepare, type PreparedPiece } from '../piece/prepare'
import { renderPiece } from '../piece/render'
import { type Heard, hear } from '../piece/series'
import { type Asked } from '../piece/work'
import { bowed, pieceOf, recording, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A pianist who strikes each note as hard as it is written, and does nothing else but go deep. */
const DEEP: JsonObject = {
  ...{ hand: 'piano', lead: 0, spread: 0, voice: 0, contour: 0 },
  ...{ bend: 0, close: 0, length: 0 },
}

/** One part, `a`, that plays these notes. */
const piece = (a: unknown, more: JsonObject = {}): JsonObject =>
  ({
    parts: { a: { sound: 'my-bow', role: 'lead' } },
    ...{ feel: STRICT, performing: DEEP },
    sections: { A: { bars: 1, play: { a } } },
    ...more,
  }) as JsonObject

/** Reads a piece as far as what it asks to be made into sound. */
const read = async (
  document: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<PreparedPiece> =>
  prepare(await pieceOf(document, ...(sounds.length > 0 ? sounds : [bowed()])), 48_000)

/** How loud an instrument is, in dB, for how hard it is struck, of 127, and on which note. */
type Law = (strike: number, note: number) => number

/** Hears each sound that is asked for as an instrument that is this loud. */
function answering(loud: Law) {
  const asked: Asked[] = []
  return {
    asked,
    hears: (those: readonly Asked[]): Promise<Heard[]> => {
      asked.push(...those)
      return Promise.all(
        those.map(async (one) => {
          const { hands = [] } = await one.job()
          const [{ gain, note }] = hands[0].notes
          const power = Float32Array.of(10 ** (loud(127 * gain, note) / 10))
          return { power, common: power }
        }),
      )
    },
  }
}

/** How hard each note of `a` is struck in the end, of 127, in the order they are struck. */
const strikesOf = ({ parts }: PreparedPiece, name = 'a'): number[] =>
  parts
    .filter(({ played }) => played.part.name === name)
    .flatMap(({ work }) => work)
    .flatMap(({ stretch }) => stretch.sounds.map(({ gain }) => 127 * gain))

/** The strikes of a piece on an instrument that answers like this. */
const struckOn = async (
  loud: Law,
  document: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<number[]> =>
  strikesOf(await inDepth(await read(document, ...sounds), answering(loud).hears))

const LINE = 'C4:1@110 E4:1@100 D4:1@85 C4:1@60'

describe('how an instrument is heard before a hand plays it', () => {
  const SPREAD = 'C4:1@80 E5:1@100 G4:1@60 [C3 B4]:1@90'
  /** Every note of that one, and how hard it is struck to hear it, of 127, softest first. */
  async function heardOn(loud: Law): Promise<Map<number, number[]>> {
    const { asked, hears } = answering(loud)
    await inDepth(await read(piece(SPREAD)), hears)
    const heard = new Map<number, number[]>()
    // What is asked for once more is held, so it is no other sound.
    for (const one of new Map(asked.map((each) => [each.key, each])).values()) {
      const { hands = [] } = await one.job()
      const [{ note, gain }] = hands[0].notes
      heard.set(
        note,
        [...(heard.get(note) ?? []), Math.round(127 * gain)].sort((a, b) => a - b),
      )
    }
    return heard
  }

  it('is by the note in the middle of all that it plays, from soft to hard, where the others answer as that does', async () => {
    const heard = await heardOn((strike, note) => strike / 4 - note / 6)
    const strikes = heard.get(67) ?? []
    expect(strikes.length).toBeGreaterThan(6)
    expect(strikes[0]).toBeLessThan(20)
    expect(strikes.at(-1)).toBe(127)
    // Of each of the others it takes a soft strike and a full one to know that.
    for (const note of [48, 60, 71, 76]) {
      expect(heard.get(note)).toHaveLength(2)
      expect(strikes).toEqual(expect.arrayContaining(heard.get(note) ?? []))
      expect(heard.get(note)?.at(-1)).toBe(127)
    }
    expect(heard.size).toBe(5)
  })

  it('is by each note that it plays, where one of them answers in another way', async () => {
    const heard = await heardOn((strike, note) => (note === 76 ? 0.3 : 0.2) * strike)
    const [first, ...others] = [48, 60, 67, 71, 76].map((note) => heard.get(note))
    expect(first?.length).toBeGreaterThan(6)
    for (const strikes of others) expect(strikes).toEqual(first)
  })

  it('is only to hear how loud it is', async () => {
    const { asked, hears } = answering((strike) => strike / 4)
    const prepared = await read(piece(SPREAD))
    await inDepth(prepared, hears)
    const jobs = await Promise.all(asked.map((one) => one.job()))
    expect(jobs.every(({ onlyHeard, tail }) => onlyHeard && tail === 0)).toBe(true)
    // Its sound is not kept, so no other render may take it for one that has.
    const own = prepared.parts.flatMap(({ work }) => work.map(({ key }) => key))
    expect(asked.map(({ key }) => key).filter((key) => own.includes(key))).toEqual([])
  })

  it('is without the effects of its part, and as it is before anything moves', async () => {
    const { asked, hears } = answering((strike) => strike / 4)
    const parts = { a: { sound: 'my-bow', role: 'lead', effects: ['compressor'] } }
    const moves = { 'a.compressor.threshold': [-10, -30] }
    const sections = { A: { bars: 1, play: { a: LINE }, moves } }
    const prepared = await read(piece(LINE, { parts, sections }))
    const [own] = await Promise.all(prepared.parts[0].work.map((one) => one.job()))
    expect([own.patch.effects.length, own.moves.length]).toEqual([1, 1])
    await inDepth(prepared, hears)
    const jobs = await Promise.all(asked.map((one) => one.job()))
    expect(jobs.map(({ patch, moves: its }) => [patch.effects.length, its.length])).toEqual(
      jobs.map(() => [0, 0]),
    )
  })
})

describe('how hard a note is struck by a hand that goes deep', () => {
  it('is so much that it is 0.45 dB louder for each unit it is meant harder, from the hardest down', async () => {
    const law = (strike: number): number => 0.225 * strike
    const struck = await struckOn(law, piece('C4:1@110 E4:1@105 D4:1@100 C4:1@90'))
    // The hardest is struck as it is meant, and the others by twice as many units under it.
    expect(struck[0]).toBeCloseTo(110, 4)
    expect(struck[1]).toBeCloseTo(100, 1)
    expect(struck[2]).toBeCloseTo(90, 1)
    expect(law(struck[0]) - law(struck[3])).toBeCloseTo(9, 0)
  })

  it('is left as it is on an instrument that answers with more than that', async () => {
    const struck = await struckOn((strike) => 0.6 * strike, piece(LINE))
    expect(struck.map(Math.round)).toEqual([110, 100, 85, 60])
  })

  it('goes through all that an instrument has, in the same order, where that is little', async () => {
    const law = (strike: number): number => 0.08 * strike
    const line = [120, 110, 100, 90, 80, 70, 60, 50, 40, 30, 20]
    const notes = line.map((strength) => `C4:0.25@${strength}`).join(' ')
    const struck = await struckOn(law, piece(notes))
    const loud = struck.map(law)
    expect(struck[0]).toBeCloseTo(120, 4)
    // One after the other, each softer than the one before it, and none softer than it goes.
    for (const [n, each] of loud.slice(1).entries()) expect(each).toBeLessThan(loud[n])
    expect(Math.min(...struck)).toBeGreaterThan(12)
    // By 0.08 dB a unit it would have gone through 1.6 dB of it over the first twenty.
    // It has 8.6, which over thirty units is 5.8 for twenty of them, and a little less as it comes to its end.
    expect(loud[0] - loud[2]).toBeCloseTo(5.5, 0)
    expect(loud[0] - loud[10]).toBeGreaterThan(8)
  })

  it('is never so soft that an instrument makes no sound', async () => {
    const law = (strike: number): number => (strike < 38 ? -Infinity : 0.1 * strike)
    const struck = await struckOn(law, piece('C4:1@120 E4:1@80 D4:1@60 C4:1@45'))
    expect(struck[0]).toBeCloseTo(120, 4)
    expect(Math.min(...struck)).toBeGreaterThanOrEqual(38)
    expect(struck[1]).toBeLessThan(70)
  })

  it('is counted in each section from the hardest note of that one', async () => {
    const sections = {
      A: { bars: 1, play: { a: LINE } },
      B: { bars: 1, play: { a: LINE }, moves: { 'a.dynamics': 'p' } },
    }
    const law = (strike: number): number => 0.2 * strike
    const document = piece(LINE, { sections, form: 'A B' })
    const prepared = await read(document)
    const meant = prepared.parts[0].played.notes.map(({ gain }) => 127 * gain)
    const struck = await struckOn(law, document)
    // The hardest of the soft one is as hard as its player means it, and the others go down from there.
    expect(meant[4]).toBeLessThan(65)
    expect(struck[4]).toBeCloseTo(meant[4], 4)
    const goes = (strikes: readonly number[]): number => law(strikes[4]) - law(strikes[7])
    expect(goes(struck)).toBeGreaterThan(1.2 * goes(meant))
    expect(struck.slice(4)).toEqual([...struck.slice(4)].sort((a, b) => b - a))
    expect(Math.min(...struck)).toBeGreaterThan(12)
    // What comes before or after a section is nothing to it.
    const alone = await struckOn(law, piece(LINE))
    expect(struck.slice(0, 4).map((each) => each.toFixed(3))).toEqual(
      alone.map((each) => each.toFixed(3)),
    )
  })

  it('is half as far down in a bass', async () => {
    const law = (strike: number): number => 0.1 * strike
    const deep = async (role: string): Promise<number> => {
      const parts = { a: { sound: 'my-bow', role } }
      const struck = await struckOn(law, piece('C4:2@110 C4:2@105', { parts }))
      return law(struck[0]) - law(struck[1])
    }
    expect(await deep('lead')).toBeGreaterThan(1.5)
    expect(await deep('bass')).toBeCloseTo(1.125, 1)
  })

  it('is the same for what is held beside the notes as for a plain one of them', async () => {
    const law = (strike: number): number => 0.2 * strike
    const struck = await struckOn(law, piece(['C4:2@110 C4:2', { hold: 'C3' }]))
    const [first, held, second] = struck
    expect(first).toBeCloseTo(110, 4)
    expect(second).toBeLessThan(75)
    expect(held).toBeCloseTo(second, 4)
  })

  it('is told to nobody: what is played stays as its player meant it', async () => {
    const prepared = await read(piece(LINE))
    const deep = await inDepth(prepared, answering((strike) => 0.1 * strike).hears)
    expect(deep.parts.map(({ played }) => played)).toEqual(
      prepared.parts.map(({ played }) => played),
    )
    expect(strikesOf(deep)).not.toEqual(strikesOf(prepared))
  })
})

describe('an instrument that answers in another way from one note to the next', () => {
  /** Each note has so much less the softer it is struck, and is so loud at its fullest. */
  const uneven =
    (each: (note: number) => number, full: (note: number) => number = () => 0): Law =>
    (strike, note) =>
      full(note) - each(note) * (127 - strike)
  /** How far under its own fullest each of these is once it is struck so. */
  const under = (law: Law, notes: readonly number[], struck: readonly number[]): number[] =>
    notes.map((note, n) => law(127, note) - law(struck[n], note))

  it('gives each note as much less as its player means, so that a soft line is as even as a loud one', async () => {
    // As a felt piano does: low down half as much for a softer strike as high up.
    const law = uneven((note) => (note < 60 ? 0.12 : 0.25))
    const line = 'C5:0.5@110 C3:0.5@110 C5:0.5@70 C3:0.5@70 C5:0.5@90 C3:0.5@90 C5:0.5@60 C3:0.5@60'
    const notes = [72, 48, 72, 48, 72, 48, 72, 48]
    const meant = under(law, notes, [110, 110, 70, 70, 90, 90, 60, 60])
    expect(meant[2] - meant[3]).toBeGreaterThan(7)
    const comes = under(law, notes, await struckOn(law, piece(line)))
    for (const n of [0, 2, 4, 6]) expect(comes[n]).toBeCloseTo(comes[n + 1], 0)
    // And the line itself goes as deep as it does on one that is even.
    expect(comes[2] - comes[0]).toBeGreaterThan(8)
    expect(comes[6]).toBeGreaterThan(comes[2])
    expect(comes[2]).toBeGreaterThan(comes[4])
  })

  it('stays as loud on each note beside the others as it is when it is struck as hard as it goes', async () => {
    const full = (note: number): number => (note - 60) / 3
    const law = uneven((note) => (note === 64 ? 0.3 : 0.2), full)
    const struck = await struckOn(law, piece('C4:1@100 E4:1@100 G4:1@70 E4:1@70'))
    const [c, e, g, soft] = [60, 64, 67, 64].map((note, n) => law(struck[n], note) - full(note))
    expect(e).toBeCloseTo(c, 0)
    expect(soft).toBeCloseTo(g, 0)
  })

  it('is struck harder than its player means where it gives less, and softer where it gives more', async () => {
    const law = uneven((note) => ({ 48: 0.1, 60: 0.2, 72: 0.4 })[note] ?? 0)
    const [middle, low, high] = await struckOn(law, piece('C4:1@100 C3:1@100 C5:1@100 C4:1@60'))
    expect(middle).toBeCloseTo(100, 4)
    expect(low).toBeCloseTo(127 - 54, 0)
    expect(high).toBeCloseTo(127 - 13.5, 0)
  })

  it('is struck as softly as it goes on a note that gets no softer', async () => {
    const law = uneven((note) => (note === 48 ? 0.02 : 0.25))
    const struck = await struckOn(law, piece('C4:1@110 C3:1@60 C4:1@60 E4:1@60'))
    expect(struck[1]).toBeCloseTo(12, 4)
    expect(struck[3]).toBeCloseTo(struck[2], 4)
    expect(struck[2]).toBeGreaterThan(30)
  })

  it('is left alone on a note that it does not have', async () => {
    const law: Law = (strike, note) => (note === 48 ? -Infinity : 0.2 * strike)
    const struck = await struckOn(law, piece('C4:1@110 C3:1@60 C4:1@60 E4:1@60'))
    expect(struck.every(Number.isFinite)).toBe(true)
    expect(struck[1]).toBeCloseTo(struck[2], 1)
    expect(struck[3]).toBeCloseTo(struck[2], 1)
  })

  it('is heard on what is held beside the notes as well', async () => {
    const law = uneven((note) => (note === 48 ? 0.1 : 0.2))
    const [first, held, second] = await struckOn(law, piece(['C4:2@110 C4:2', { hold: 'C3' }]))
    expect(first).toBeCloseTo(110, 4)
    const [low, plain] = under(law, [48, 60], [held, second])
    expect(low).toBeCloseTo(plain, 0)
  })
})

describe('a part that goes no deeper than its instrument', () => {
  const onSound = (sound: string, role: string): JsonObject => ({ parts: { a: { sound, role } } })
  it.each([
    ['nobody performs', piece(LINE, { performing: false }), bowed()],
    ['says so', piece(LINE, { performing: { ...DEEP, depth: 0 } }), bowed()],
    ['is performed by none of it', piece(LINE, { performing: { ...DEEP, amount: 0 } }), bowed()],
    ['strikes all of its notes alike', piece('C4:1 E4:1 D4:1 C4:1'), bowed()],
    ['only holds', piece({ hold: 'C3' }), bowed()],
    ['grows while it is held', piece(LINE), bowed('struck')],
    [
      'is a recording',
      piece(LINE, onSound('a-door', 'effect')),
      recording('a-door', { seconds: 0.4 }),
    ],
    [
      'is played by a drummer',
      piece({ steps: { kick: 'x...X...o...x...' } }, onSound('drum-kit', 'drums')),
      bowed(),
    ],
  ] as const)('since it %s', async (_, document, sound) => {
    const { asked, hears } = answering((strike) => 0.1 * strike)
    const prepared = await read(document, sound)
    const deep = await inDepth(prepared, hears)
    expect(prepared.parts).toHaveLength(1)
    expect(asked).toEqual([])
    expect(deep).toBe(prepared)
  })

  it.each([
    ['answers to no strike at all', (strike: number): number => 0.02 * strike],
    ['makes no sound', (): number => -Infinity],
  ])('since that %s', async (_, loud) => {
    const { asked, hears } = answering(loud)
    const prepared = await read(piece(LINE))
    const deep = await inDepth(prepared, hears)
    expect(asked).not.toEqual([])
    expect(strikesOf(deep)).toEqual(strikesOf(prepared))
  })
})

describe('a felt piano that a hand plays', () => {
  /** How much softer each of these comes out where it is struck at 75 of 127 than where it is at 106, in dB. */
  const falls = async (notes: readonly string[], performing: JsonObject): Promise<number[]> => {
    const line = (strength: number): string =>
      notes.map((note) => `${note}:1@${strength} r:3`).join(' | ')
    const document = piece('', {
      ...{ performing, tempo: 60, parts: { a: { sound: 'felt-piano', role: 'lead' } } },
      sections: { A: { bars: 2 * notes.length, play: { a: `${line(106)} | ${line(75)}` } } },
    })
    const { prepared, parts } = await renderPiece(await pieceOf(document), { sliceMs: 0 })
    const { power } = hear(await mixOf(prepared, parts, { sliceMs: 0 }))
    const heard = (bar: number): number =>
      10 * Math.log10(power.slice(40 * bar, 40 * bar + 9).reduce((sum, each) => sum + each, 0))
    return notes.map((_, n) => heard(n) - heard(n + notes.length))
  }

  it('is as even in a soft line as in a full one, though its notes answer each in its own way', async () => {
    const line = ['A#3', 'C4', 'D4', 'E4', 'G4', 'C5']
    const spread = (those: readonly number[]): number => Math.max(...those) - Math.min(...those)
    expect(spread(await falls(line, { ...DEEP, depth: 0 }))).toBeGreaterThan(5)
    const deep = await falls(line, DEEP)
    expect(spread(deep)).toBeLessThan(3)
    expect(Math.min(...deep)).toBeGreaterThan(10)
  })
})

describe('an electric piano that a hand plays', () => {
  /** The calling thread, with how often it was asked for anything. */
  function counting(): Workers & { asked: number } {
    const workers = {
      width: 1,
      asked: 0,
      run: ((...call) => {
        workers.asked += 1
        return inline.run(...call)
      }) as Workers['run'],
    }
    return workers
  }
  const tines = (a: string, performing: JsonObject): JsonObject =>
    piece(a, { ...{ performing, tempo: 60 }, parts: { a: { sound: 'tine-piano', role: 'lead' } } })

  /** How much louder the first of two notes comes out than the second, in dB. */
  const apart = async (performing: JsonObject): Promise<number> => {
    const document = tines('C4:2@110 C4:2@64', performing)
    const { prepared, parts } = await renderPiece(await pieceOf(document), { sliceMs: 0 })
    const { power } = hear(await mixOf(prepared, parts, { sliceMs: 0 }))
    const loudest = (from: number): number => Math.max(...power.slice(from, from + 10))
    return 10 * Math.log10(loudest(0) / loudest(20))
  }

  it('goes from soft to full as a piano does', async () => {
    expect(await apart({ ...DEEP, depth: 0 })).toBeLessThan(7)
    expect(await apart(DEEP)).toBeGreaterThan(12)
  })

  it('is heard once for all the versions of a piece', async () => {
    const [held, workers] = [new HeldRenders(), counting()]
    const make = async (a: string): Promise<number> => {
      const before = workers.asked
      await renderPiece(await pieceOf(tines(a, DEEP)), { sliceMs: 0, held, workers })
      return workers.asked - before
    }
    expect(await make('C4:2@110 C4:2@64')).toBeGreaterThan(1)
    expect(await make('C4:2@110 C4:2@80')).toBe(1)
    expect(await make('C4:2@110 C4:2@80')).toBe(0)
  })
})
