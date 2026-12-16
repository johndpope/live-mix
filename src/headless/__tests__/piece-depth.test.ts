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

/** Hears each sound that is asked for as an instrument that is this loud, in dB, for how hard it is struck, of 127. */
function answering(loud: (strike: number) => number) {
  const asked: Asked[] = []
  return {
    asked,
    hears: (those: readonly Asked[]): Promise<Heard[]> => {
      asked.push(...those)
      return Promise.all(
        those.map(async (one) => {
          const { hands = [] } = await one.job()
          const power = Float32Array.of(10 ** (loud(127 * hands[0].notes[0].gain) / 10))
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
  loud: (strike: number) => number,
  document: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<number[]> =>
  strikesOf(await inDepth(await read(document, ...sounds), answering(loud).hears))

const LINE = 'C4:1@110 E4:1@100 D4:1@85 C4:1@60'

describe('how an instrument is heard before a hand plays it', () => {
  it('is by the note in the middle of all that it plays, from soft to hard, and only to hear how loud it is', async () => {
    const { asked, hears } = answering((strike) => strike / 4)
    const document = piece('C4:1@80 E5:1@100 G4:1@60 [C3 B4]:1@90')
    await inDepth(await read(document), hears)
    const jobs = await Promise.all(asked.map((one) => one.job()))
    const notes = jobs.map(({ hands = [] }) => hands.flatMap((hand) => hand.notes))
    expect(notes.map((its) => its.map(({ note }) => note))).toEqual(jobs.map(() => [67]))
    const strikes = notes.map(([{ gain }]) => Math.round(127 * gain))
    expect(strikes).toEqual([...strikes].sort((a, b) => a - b))
    expect(strikes[0]).toBeLessThan(20)
    expect(strikes.at(-1)).toBe(127)
    expect(jobs.every(({ onlyHeard, tail }) => onlyHeard && tail === 0)).toBe(true)
    // Its sound is not kept, so no other render may take it for one that has.
    const own = (await read(document)).parts.flatMap(({ work }) => work.map(({ key }) => key))
    expect(asked.map(({ key }) => key).filter((key) => own.includes(key))).toEqual([])
    expect(new Set(asked.map(({ key }) => key)).size).toBe(asked.length)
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
  it('is so much that it is 0.4 dB louder for each unit it is meant harder, from the hardest down', async () => {
    const law = (strike: number): number => 0.2 * strike
    const struck = await struckOn(law, piece('C4:1@110 E4:1@105 D4:1@100 C4:1@90'))
    // The hardest is struck as it is meant, and the others by twice as many units under it.
    expect(struck[0]).toBeCloseTo(110, 4)
    expect(struck[1]).toBeCloseTo(100, 1)
    expect(struck[2]).toBeCloseTo(90, 1)
    expect(law(struck[0]) - law(struck[3])).toBeCloseTo(8, 0)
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
    expect(loud[0] - loud[2]).toBeGreaterThan(2.5)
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
    expect(await deep('lead')).toBeGreaterThan(1.3)
    expect(await deep('bass')).toBeCloseTo(1, 1)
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

  it('since that answers to no strike at all', async () => {
    const { asked, hears } = answering((strike) => 0.02 * strike)
    const prepared = await read(piece(LINE))
    const deep = await inDepth(prepared, hears)
    expect(asked).not.toEqual([])
    expect(strikesOf(deep)).toEqual(strikesOf(prepared))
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
