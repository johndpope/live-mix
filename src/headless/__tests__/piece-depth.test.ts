// How deep a part goes once a hand plays it. Its instrument is heard first, and
// then each of its notes is struck so that it comes out as much louder than the
// next as its player means it to.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { strokesOf } from '../music/performing'
import { inDepth } from '../piece/depth'
import { type PartSound } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { prepareToPlay } from '../piece/make'
import { mixOf } from '../piece/mix'
import { type PlayedNote } from '../piece/perform'
import { prepare, type PreparedPiece, workIn } from '../piece/prepare'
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

/** What is struck of `a` in the end, and how loud that is on an instrument that answers like this. */
async function comesOn(
  loud: Law,
  document: JsonObject,
): Promise<{ note: number; strike: number; loud: number }[]> {
  const { parts } = await inDepth(await read(document), answering(loud).hears)
  return parts
    .flatMap(({ work }) => work)
    .flatMap(({ stretch }) => stretch.sounds)
    .map(({ note, gain }) => ({ note, strike: 127 * gain, loud: loud(127 * gain, note) }))
}

/** The strikes of a piece on an instrument that answers like this. */
const struckOn = async (
  loud: Law,
  document: JsonObject,
  ...sounds: readonly PartSound[]
): Promise<number[]> =>
  strikesOf(await inDepth(await read(document, ...sounds), answering(loud).hears))

const LINE = 'C4:1@110 E4:1@100 D4:1@85 C4:1@60'

const meanOf = (those: readonly number[]): number =>
  those.reduce((sum, each) => sum + each, 0) / those.length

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

  it('is by as few where one of them makes no sound at all, and by one that does', async () => {
    for (const silent of [76, 67]) {
      const law: Law = (strike, note) => (note === silent ? -Infinity : 0.2 * strike)
      const heard = await heardOn(law)
      const often = [48, 60, 67, 71, 76].map((note) => heard.get(note)?.length ?? 0)
      expect(often.filter((strikes) => strikes === 2)).toHaveLength(4)
      expect(Math.max(...often)).toBeGreaterThan(6)
      expect(heard.get(silent)).toHaveLength(2)
    }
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
  /** How much louder each of these comes out than the one before it, in dB. */
  const stepsOn = async (law: Law, document: JsonObject): Promise<number[]> => {
    const comes = await comesOn(law, document)
    return comes.slice(1).map(({ loud }, n) => loud - comes[n].loud)
  }

  it('is so much that it is 0.3 dB louder for each unit that it is meant harder than what is struck with it', async () => {
    const over = 'C5:1@100 C5:1@100 C5:1@100 C5:1@100'
    const under = 'E4:1@86 E4:1@80 E4:1@86 E4:1@80'
    const comes = await comesOn((strike) => 0.2 * strike, piece([over, under]))
    const [tune, chord] = [72, 64].map((note) => comes.filter((one) => one.note === note))
    // The hardest is struck as it is meant.
    for (const { strike } of tune) expect(strike).toBeCloseTo(100, 4)
    expect(tune[0].loud - chord[0].loud).toBeCloseTo(14 * 0.3, 1)
    expect(tune[1].loud - chord[1].loud).toBeCloseTo(20 * 0.3, 1)
  })

  it('is so much that it is 0.5 dB louder for each unit that a whole phrase goes there', async () => {
    const bars = Array.from({ length: 8 }, (_, n) => `C4:2@${60 + 6 * n} C4:2@${63 + 6 * n}`)
    const sections = { A: { bars: 8, play: { a: bars.join(' | ') } } }
    const steps = await stepsOn((strike) => 0.4 * strike, piece('', { sections }))
    // Away from its ends, where there is as much of the phrase before a note as after it.
    for (const step of steps.slice(3, 12)) expect(step).toBeCloseTo(3 * 0.5, 0)
    const rise = steps.slice(3, 12).reduce((sum, step) => sum + step, 0)
    expect(rise).toBeGreaterThan(9 * 3 * 0.5 * 0.95)
    expect(rise).toBeLessThan(9 * 3 * 0.5 * 1.02)
  })

  it('is nearer to the first of them for one hard note among softer ones than for a phrase', async () => {
    const line = 'C4:1@80 C4:1@80 C4:1@80 C4:1@80 | C4:1@104 C4:1@80 C4:1@80 C4:1@80'
    const sections = { A: { bars: 2, play: { a: line } } }
    const steps = await stepsOn((strike) => 0.3 * strike, piece('', { sections }))
    expect(steps[3]).toBeGreaterThan(24 * 0.3)
    expect(steps[3]).toBeLessThan(24 * 0.38)
    expect(-steps[4]).toBeCloseTo(steps[3], 0)
  })

  it('asks where a line is over half a bar to each side, however long a bar is', async () => {
    const line = (each: number): string =>
      `C4:${each}@80 C4:${each}@104 C4:${each}@92 C4:${each}@70`
    const struck = (meter: string, each: number): Promise<number[]> =>
      struckOn((strike) => 0.3 * strike, piece(line(each), { meter }))
    const [four, three] = [await struck('4/4', 1), await struck('3/4', 0.75)]
    expect(four).toHaveLength(4)
    for (const [n, strike] of three.entries()) expect(strike).toBeCloseTo(four[n], 4)
  })

  it('makes a part as deep on an instrument that gives more by itself as on one that gives less', async () => {
    const line = 'C4:1@110 E4:1@104 D4:1@95 C4:1@85'
    const deep = (each: number): Promise<number[]> =>
      stepsOn((strike) => each * strike, piece(line))
    const [little, much, most] = [await deep(0.2), await deep(0.35), await deep(0.6)]
    expect(little).toHaveLength(3)
    for (const [n, step] of most.entries()) {
      expect(much[n]).toBeCloseTo(step, 0)
      expect(little[n]).toBeCloseTo(step, 0)
      // By itself the last of them would have gone 0.6 dB for every unit.
      expect(-step).toBeLessThan(0.5 * [6, 9, 10][n])
    }
  })

  it('goes that share of the way from what its instrument does by itself, evens it out by that share, and goes twice as deep at 2', async () => {
    /** How far under the first of these the others come out. */
    const goes = async (depth: number, law: Law): Promise<number[]> => {
      const document = piece('C4:2@110 E4:2@90', { performing: { ...DEEP, depth } })
      const [first, last] = await comesOn(law, document)
      return [first.loud - last.loud]
    }
    const law: Law = (strike, note) => 0.15 * strike + (note === 64 ? 2 : 0)
    const [none, tenth, half, whole] = (
      await Promise.all([0, 0.1, 0.5, 1].map((depth) => goes(depth, law)))
    ).flat()
    expect(none).toBeCloseTo(20 * 0.15 - 2, 4)
    expect(whole).toBeGreaterThan(20 * 0.3)
    expect(half).toBeCloseTo((none + whole) / 2, 1)
    expect(tenth).toBeCloseTo(0.9 * none + 0.1 * whole, 1)
    const [once, twice] = [
      await goes(1, (strike) => 0.5 * strike),
      await goes(2, (strike) => 0.5 * strike),
    ]
    expect(twice[0] / once[0]).toBeCloseTo(2, 1)
  })

  it('goes through all that an instrument has, in the same order, where that is little', async () => {
    const line = [120, 110, 100, 90, 80, 70, 60, 50, 40, 30, 20]
    const notes = line.map((strength) => `C4:0.25@${strength}`).join(' ')
    const comes = await comesOn((strike) => 0.08 * strike, piece(notes))
    expect(comes[0].strike).toBeCloseTo(120, 4)
    // One after the other, each softer than the one before it, and none softer than it goes.
    for (const [n, { loud }] of comes.slice(1).entries()) expect(loud).toBeLessThan(comes[n].loud)
    expect(Math.min(...comes.map(({ strike }) => strike))).toBeGreaterThan(12)
    // By itself it goes through 2.4 dB over the first thirty units, and it has 8.6.
    expect(comes[0].loud - comes[3].loud).toBeGreaterThan(4)
    expect(comes[0].loud - comes[10].loud).toBeGreaterThan(8)
  })

  it('is through all of that within thirty units of a phrase, and half of the way in fifteen', async () => {
    const sections = { A: { bars: 6, play: { a: 'C4:8@110 C4:8@95 C4:8@80' } } }
    const law = (strike: number): number => 0.08 * strike
    const [first, then, last] = await comesOn(law, piece('', { sections }))
    const has = first.loud - law(12)
    expect(has).toBeLessThan(8)
    expect((first.loud - then.loud) / has).toBeCloseTo(0.5, 1)
    // The nearer it comes to the softest that there is, the less is left to go.
    expect((first.loud - last.loud) / has).toBeGreaterThan(0.8)
    expect((first.loud - last.loud) / has).toBeLessThan(0.9)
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
    expect(goes(struck)).toBeGreaterThan(1.05 * goes(meant))
    expect(struck.slice(4)).toEqual([...struck.slice(4)].sort((a, b) => b - a))
    expect(Math.min(...struck)).toBeGreaterThan(12)
    // What comes before or after a section is nothing to it.
    const alone = await struckOn(law, piece(LINE))
    expect(struck.slice(0, 4).map((each) => each.toFixed(3))).toEqual(
      alone.map((each) => each.toFixed(3)),
    )
  })

  it('goes half of the way in a bass', async () => {
    const law = (strike: number): number => 0.15 * strike
    const deep = async (role: string, performing: JsonObject = DEEP): Promise<number> => {
      const parts = { a: { sound: 'my-bow', role } }
      const [first, last] = await comesOn(law, piece('C4:2@110 C4:2@90', { parts, performing }))
      return first.loud - last.loud
    }
    const [none, bass, lead] = [
      await deep('lead', { ...DEEP, depth: 0 }),
      await deep('bass'),
      await deep('lead'),
    ]
    expect(lead - none).toBeGreaterThan(3)
    expect(bass - none).toBeCloseTo((lead - none) / 2, 1)
  })

  it('is the same for what is held beside the notes as for a plain one that is struck then', async () => {
    const struck = await struckOn(
      (strike) => 0.2 * strike,
      piece(['C5:4@110', 'E4:4', { hold: 'C3' }]),
    )
    const [tune, plain, held] = [...struck].sort((a, b) => b - a)
    expect(tune).toBeCloseTo(110, 4)
    expect(plain).toBeLessThan(85)
    expect(held).toBeCloseTo(plain, 4)
  })

  it('is as hard as a plain one for what is held in a section where nothing is struck', async () => {
    const sections = {
      A: { bars: 1, play: { a: LINE } },
      B: { bars: 1, play: { a: { hold: 'C3' } } },
    }
    const struck = await struckOn((strike) => 0.2 * strike, piece('', { sections, form: 'A B' }))
    expect(struck).toHaveLength(5)
    expect(struck[4]).toBeCloseTo(127 * 0.72, 4)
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

describe('an instrument that is louder on one note than on the next, or gets softer by more there', () => {
  /** Each note is so loud at its fullest, and has so much less for each unit that it is struck softer. */
  const uneven =
    (each: (note: number) => number, full: (note: number) => number = () => 0): Law =>
    (strike, note) =>
      full(note) - each(note) * (127 - strike)
  const EVEN = uneven(() => 0.2)
  /** A line in which one key comes back, soft and full. */
  const COMES_BACK = 'C4:1@100 E4:1@104 D4:1@90 E4:1@70 | D4:1@60 C4:1@75 E4:1@85 D4:1@95'
  const twoBars = (a: unknown): JsonObject =>
    piece('', { sections: { A: { bars: 2, play: { a } } } } as JsonObject)

  it('comes out as an even one does, struck softer where a key is louder by itself', async () => {
    const law = uneven(
      () => 0.2,
      (note) => (note === 64 ? 4 : 0),
    )
    const [comes, even] = [
      await comesOn(law, twoBars(COMES_BACK)),
      await comesOn(EVEN, twoBars(COMES_BACK)),
    ]
    for (const [n, { note, strike, loud }] of comes.entries()) {
      expect(loud).toBeCloseTo(even[n].loud, 1)
      // 4 dB are 20 units on this one.
      expect(even[n].strike - strike).toBeCloseTo(note === 64 ? 20 : 0, 0)
    }
  })

  it('comes out as an even one does where a key gets softer by less, or by more', async () => {
    const law = uneven((note) => ({ 60: 0.16, 62: 0.2, 64: 0.32 })[note] ?? 0)
    const [comes, even] = [
      await comesOn(law, twoBars(COMES_BACK)),
      await comesOn(EVEN, twoBars(COMES_BACK)),
    ]
    for (const [n, { note, strike, loud }] of comes.entries()) {
      expect(loud).toBeCloseTo(even[n].loud, 0)
      if (note === 60) expect(strike).toBeLessThan(even[n].strike - 5)
      if (note === 64) expect(strike).toBeGreaterThan(even[n].strike + 5)
    }
  })

  it('is as even in a soft bar as in a full one', async () => {
    // As a felt piano does: low down it is louder, and hardly gets softer.
    const law = uneven(
      (note) => (note < 60 ? 0.15 : 0.25),
      (note) => (note < 60 ? -2 : -5),
    )
    const bar = (strength: number): string =>
      Array.from({ length: 4 }, () => `C5:0.5@${strength} C3:0.5@${strength}`).join(' ')
    const comes = await comesOn(law, twoBars(`${bar(90)} | ${bar(72)}`))
    /** How far the low one stands over the high one before it, in the middle of each bar. */
    const over = (loud: (n: number) => number): number[] =>
      [2, 10].map((n) => loud(n + 1) - loud(n))
    const byItself = over((n) => law(n < 8 ? 90 : 72, [72, 48][n % 2]))
    expect(Math.min(...byItself)).toBeGreaterThan(6)
    for (const each of over((n) => comes[n].loud)) expect(Math.abs(each)).toBeLessThan(0.5)
    expect(comes[2].loud - comes[10].loud).toBeGreaterThan(18 * 0.3)
  })

  it('has its line over what lies under it, though it is louder low down', async () => {
    const law = uneven(
      () => 0.3,
      (note) => (72 - note) / 3,
    )
    const line = (note: string, strength: number): string =>
      Array.from({ length: 4 }, () => `${note}:1@${strength}`).join(' ')
    const comes = await comesOn(law, piece([line('C5', 74), line('C3', 60)]))
    const [tune, bass] = [72, 48].map((note) => comes.filter((one) => one.note === note))
    expect(law(74, 72)).toBeLessThan(law(60, 48))
    for (const [n, { loud }] of tune.entries()) expect(loud - bass[n].loud).toBeCloseTo(14 * 0.3, 1)
  })

  it('is struck as hard as it goes on a note that has no more, and the others are none the softer for it', async () => {
    const law = uneven(
      () => 0.2,
      (note) => (note === 72 ? -15 : 0),
    )
    const line = 'C4:1@110 C5:1@110 E4:1@110 G4:1@90'
    const [struck, even] = [await struckOn(law, piece(line)), await struckOn(EVEN, piece(line))]
    expect(struck[1]).toBeCloseTo(127, 4)
    for (const n of [0, 2, 3]) expect(struck[n]).toBeCloseTo(even[n], 1)
  })

  it('is struck as softly as it goes on a note that gets no softer', async () => {
    const law = uneven((note) => (note === 48 ? 0.02 : 0.2))
    const line = 'C4:1@110 C3:1@60 C4:1@60 E4:1@60'
    const [struck, even] = [await struckOn(law, piece(line)), await struckOn(EVEN, piece(line))]
    expect(struck[1]).toBeCloseTo(12, 4)
    for (const n of [0, 2, 3]) expect(struck[n]).toBeCloseTo(even[n], 1)
    expect(struck[2]).toBeGreaterThan(20)
  })

  it('is no less deep where the softest strike of all comes out louder than a harder one', async () => {
    const clicks: Law = (strike) => (strike < 20 ? 20 : 0.2 * strike)
    const line = 'C4:1@110 E4:1@104 C4:1@92 E4:1@84'
    const [struck, even] = [await struckOn(clicks, piece(line)), await struckOn(EVEN, piece(line))]
    expect(Math.min(...struck)).toBeGreaterThan(40)
    // It has a little less to go through, which its softest note feels a little.
    for (const [n, each] of struck.entries()) expect(Math.abs(each - even[n])).toBeLessThan(2)
  })

  it('is struck as another on a note that it does not have', async () => {
    const law: Law = (strike, note) => (note === 48 ? -Infinity : 0.2 * strike)
    const line = 'C4:1@110 C3:1@60 C4:1@60 E4:1@60'
    const [struck, even] = [await struckOn(law, piece(line)), await struckOn(EVEN, piece(line))]
    for (const [n, each] of struck.entries()) expect(each).toBeCloseTo(even[n], 1)
  })

  it('is evened for what is held beside the notes as well', async () => {
    const law = uneven((note) => (note === 48 ? 0.1 : 0.2))
    const comes = await comesOn(law, piece(['C5:4@110', 'E4:4', { hold: 'C3' }]))
    const [tune, plain, held] = [72, 64, 48].map((of) => comes.find(({ note }) => note === of))
    expect(tune?.strike).toBeCloseTo(110, 4)
    expect(held?.loud).toBeCloseTo(plain?.loud ?? 0, 1)
    expect(plain?.strike ?? 0).toBeGreaterThan((held?.strike ?? 0) + 20)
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
    ['gives 5 dB from its softest strike to its hardest', (strike: number) => 5 * (strike / 115)],
    ['makes no sound', (): number => -Infinity],
  ])('since that %s', async (_, loud) => {
    const { asked, hears } = answering(loud)
    const prepared = await read(piece(LINE))
    const deep = await inDepth(prepared, hears)
    expect(asked).not.toEqual([])
    expect(strikesOf(deep)).toEqual(strikesOf(prepared))
  })

  it('goes deeper on one that gives 7 dB', async () => {
    const struck = await struckOn((strike) => 7 * (strike / 115), piece(LINE))
    const prepared = strikesOf(await read(piece(LINE)))
    expect(Math.min(...struck)).toBeLessThan(Math.min(...prepared) - 10)
  })
})

describe('a felt piano that a hand plays', () => {
  /** How loud each of these comes out, struck at 106 of 127 and then at 75, in dB. */
  async function loudOf(notes: readonly string[], performing: JsonObject): Promise<number[][]> {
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
    return [0, notes.length].map((from) => notes.map((_, n) => heard(from + n)))
  }

  it('is as even as its player means it, in a soft line and in a full one, though each of its notes answers in its own way', async () => {
    const line = ['C4', 'D4', 'E4', 'G4', 'A4', 'C5']
    const spread = (those: readonly number[]): number => Math.max(...those) - Math.min(...those)
    const byItself = await loudOf(line, { ...DEEP, depth: 0 })
    for (const each of byItself) expect(spread(each)).toBeGreaterThan(8)
    // No two of its strikes are quite alike, and those of a piano are not either.
    const [full, soft] = await loudOf(line, DEEP)
    expect(spread(full)).toBeLessThan(spread(byItself[0]) / 2)
    expect(spread(soft)).toBeLessThan(spread(byItself[1]) / 3)
    // Six bars that are softer by 31 units are a phrase by themselves.
    expect(meanOf(full) - meanOf(soft)).toBeGreaterThan(12)
  })
})

describe('a phrase that a hand plays on a keyboard, with nothing written for how hard', () => {
  const TUNE = 'D4:1 F4:0.5 G4:0.5 Bb4:2 | A4:1 F4:1 G4:2 | Eb4:0.5 F4:0.5 G4:1 C5:2 | Bb4:4'
  const CHORDS =
    '[Bb2 F3 Bb3]:4 | [F2 C3 A3]:2 [Eb2 Bb2 G3]:2 | [C3 G3]:2 [F2 Eb3 A3]:2 | [Bb2 F3 D4]:4'

  /** How loud each note of it comes out by itself, in dB, stroke by stroke, from the lowest note to the highest. */
  async function comesOut(sound: string): Promise<number[][]> {
    const document = piece('', {
      ...{ tempo: 72, performing: true, feel: {} },
      parts: { a: { sound, role: 'chords' } },
      sections: { A: { bars: 4, play: { a: [TUNE, CHORDS] } } },
    })
    const prepared = await prepareToPlay(await pieceOf(document), 48_000, {
      ...{ open: new HeldRenders().open(), workers: inline, run: { sliceMs: 0 } },
    })
    const [{ played, work }] = prepared.parts
    const sounds = work.flatMap(({ stretch }) => stretch.sounds)
    const still = { ...prepared, courses: [], lap: undefined }
    const strokes = strokesOf(played.notes, 'top')
    const loud = async (own: PlayedNote): Promise<number> => {
      const before = played.notes.filter(
        ({ note, atSec }) => note === own.note && atSec < own.atSec,
      )
      const { gain } = sounds.filter(({ note }) => note === own.note)[before.length]
      const note = { ...own, gain, atSec: 0, durSec: 0.8, beat: 0 }
      const alone = { part: { ...played.part, effects: [] }, notes: [note], held: [] }
      const job = { ...(await workIn(still, alone)[0].job()), onlyHeard: true, tail: 0 }
      const { power } = await inline.run('stretch', job, { sliceMs: 0 })
      return 10 * Math.log10(power.reduce((sum, each) => sum + each, 0))
    }
    return Promise.all(strokes.map(({ notes }) => Promise.all(notes.map(loud))))
  }

  it.each(['tine-piano', 'tines-over-felt', 'felt-piano'])(
    'goes far on %s and never jumps, and its tune stands over its chords',
    async (sound) => {
      const strokes = await comesOut(sound)
      const tune = strokes.map((stroke) => stroke[stroke.length - 1])
      expect(tune).toHaveLength(12)
      expect(Math.max(...tune) - Math.min(...tune)).toBeGreaterThan(8)
      const steps = tune.slice(1).map((loud, n) => Math.abs(loud - tune[n]))
      expect(Math.max(...steps)).toBeLessThan(5)
      const over = strokes.flatMap((stroke, n) =>
        stroke.length > 1 ? [tune[n] - Math.max(...stroke.slice(0, -1))] : [],
      )
      expect(over).toHaveLength(6)
      expect(Math.min(...over)).toBeGreaterThan(1.5)
      // And not alone either: where it is fullest its chord has come up with it.
      expect(Math.max(...over)).toBeLessThan(7)
    },
  )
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
