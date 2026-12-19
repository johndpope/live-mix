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

vi.setConfig({ testTimeout: 60_000 })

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

  it('is by each where one of them falls by 3 dB more from hard to soft than the others, and by one where it is 1 dB', async () => {
    // It is struck 89 units softer to hear that.
    const often = async (more: number): Promise<number[]> => {
      const heard = await heardOn((strike, note) => (0.2 + (note === 76 ? more / 89 : 0)) * strike)
      return [48, 60, 67, 71, 76].map((note) => heard.get(note)?.length ?? 0)
    }
    expect(Math.min(...(await often(3)))).toBeGreaterThan(6)
    expect((await often(1)).filter((strikes) => strikes === 2)).toHaveLength(4)
  })

  it('is by each where one of them answers in another way to soft strikes alone', async () => {
    const heard = await heardOn((strike, note) =>
      note === 76 && strike < 88 ? 0.3 * strike - 8.8 : 0.2 * strike,
    )
    expect(Math.min(...[...heard.values()].map((strikes) => strikes.length))).toBeGreaterThan(6)
  })

  it.each([
    ['0.2 seconds in quick notes', 75, 'C4:0.25@80 E4:0.25@90 D4:0.25@60 C4:3.25@70', 0.2],
    [
      '0.5 seconds where most of them are so long',
      60,
      'C4:0.5@80 E4:0.5@90 D4:0.5@60 C4:2.5@70',
      0.5,
    ],
    ['0.8 seconds where they are longer', 60, LINE, 0.8],
    [
      'a tenth of a second where they are shorter',
      120,
      'C4:0.05@80 E4:0.05@90 D4:0.05@60 C4:3.85@70',
      0.1,
    ],
  ])('is for as long as its notes are held: %s', async (_, tempo, line, held) => {
    const { asked, hears } = answering((strike) => 0.2 * strike)
    await inDepth(await read(piece(line, { tempo })), hears)
    const jobs = await Promise.all(asked.map((one) => one.job()))
    for (const { hands = [], sampleRate } of jobs) {
      expect(hands[0].notes[0].frames / sampleRate).toBeCloseTo(held, 3)
    }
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

describe('how long a note is held to hear how loud it is', () => {
  /** That of every note that is heard, in seconds. */
  async function heldOn(a: string, part: JsonObject = {}): Promise<number[]> {
    const { asked, hears } = answering((strike) => strike / 4)
    const parts = { a: { sound: 'my-bow', role: 'lead', ...part } }
    await inDepth(await read(piece(a, { parts, tempo: 100 })), hears)
    const jobs = await Promise.all(asked.map((one) => one.job()))
    return [...new Set(jobs.map(({ hands = [] }) => hands[0].notes[0].frames / 48_000))]
  }

  it('is as long as the notes of its part usually are, and no longer than 0.8 s', async () => {
    expect(await heldOn('C4:.5@110 E4:.5@60 D4:1@85 C4:.5@60')).toEqual([expect.closeTo(0.3, 6)])
    expect(await heldOn('C4:2@110 E4:2@60')).toEqual([expect.closeTo(0.8, 6)])
  })

  it('is as long as they ring where the pedal is down, and not as long as their keys are', async () => {
    const quick = 'C4:.5@110 E4:.5@60 D4:.5@85 C4:.5@60'
    expect(await heldOn(quick, { pedal: 'down' })).toEqual([expect.closeTo(0.8, 6)])
  })

  it('is as long as that too on an instrument whose own pedal the foot moves', async () => {
    const quick = 'C4:.5@110 E4:.5@60 D4:.5@85 C4:.5@60'
    const felt = { sound: 'felt-piano' }
    expect(await heldOn(quick, felt)).toEqual([expect.closeTo(0.3, 6)])
    expect(await heldOn(quick, { ...felt, pedal: 'down' })).toEqual([expect.closeTo(0.8, 6)])
    // Changed with each beat, the pedal lets the notes on a beat sound for all of it.
    expect(await heldOn(quick, { ...felt, pedal: 1 })).toEqual([expect.closeTo(0.6, 6)])
  })
})

describe('how hard a note is struck by a hand that goes deep', () => {
  it('is counted from how the notes usually answer that a part strikes, each as often as it does', async () => {
    // One key is softer than the two others, and most of what is played is on that one.
    const law: Law = (strike, note) => 0.2 * strike + (note === 60 ? 0 : 4)
    const line = 'C4:0.5@110 C4:0.5@104 E4:0.5@98 C4:0.5@95 C4:0.5@90 D4:0.5@86 C4:0.5@82 C4:0.5@80'
    const [struck, even] = [
      await comesOn(law, piece(line)),
      await comesOn((strike) => 0.2 * strike, piece(line)),
    ]
    for (const [n, { note, strike }] of struck.entries()) {
      expect(strike).toBeCloseTo(even[n].strike - (note === 60 ? 0 : 20), 0)
    }
  })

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

  it('makes a part as deep on an instrument that gives little by itself as on one that gives more, and leaves what one has that gives more than that', async () => {
    const line = 'C4:1@110 E4:1@104 D4:1@95 C4:1@85'
    const deep = (each: number): Promise<number[]> =>
      stepsOn((strike) => each * strike, piece(line))
    const [little, more] = [await deep(0.2), await deep(0.35)]
    expect(little).toHaveLength(3)
    for (const [n, units] of [6, 9, 10].entries()) {
      expect(little[n]).toBeCloseTo(more[n], 0)
      expect(-more[n]).toBeGreaterThan(0.3 * units)
    }
    const most = await struckOn((strike) => 0.6 * strike, piece(line))
    expect(most[2]).toBeCloseTo(95, 1)
    expect(most[3]).toBeCloseTo(85, 1)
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
      await goes(1, (strike) => 0.35 * strike),
      await goes(2, (strike) => 0.35 * strike),
    ]
    expect(twice[0] / once[0]).toBeCloseTo(2, 1)
    // On one that has little it goes further as well, as far as anything is left.
    const little: Law = (strike) => 0.1 * strike
    const [some] = await goes(1, little)
    const [more] = await goes(2, little)
    expect(more).toBeGreaterThan(1.4 * some)
    expect(more).toBeLessThan(little(110, 60) - little(12, 60))
  })

  it('goes through all that an instrument has, in the same order, where that is little', async () => {
    const line = [120, 110, 100, 90, 80, 70, 60, 50, 40, 30, 20]
    const notes = line.map((strength) => `C4:0.25@${strength}`).join(' ')
    const comes = await comesOn((strike) => 0.08 * strike, piece(notes))
    expect(comes[0].strike).toBeGreaterThan(119)
    // One after the other, each softer than the one before it, and none softer than it goes.
    for (const [n, { loud }] of comes.slice(1).entries()) expect(loud).toBeLessThan(comes[n].loud)
    for (const [n, { strike }] of comes.entries()) {
      expect(strike).toBeGreaterThan(Math.min(12, line[n] / 3))
    }
    // By itself it goes through 3.2 dB from the third of them to the seventh, and it has 9.2 in all.
    expect(comes[2].loud - comes[6].loud).toBeGreaterThan(6)
    expect(comes[0].loud - comes[10].loud).toBeGreaterThan(8)
  })

  it('is through nearly all of that within thirty units of a phrase, and more than half of the way in fifteen', async () => {
    const sections = { A: { bars: 6, play: { a: 'C4:8@110 C4:8@95 C4:8@80' } } }
    const law = (strike: number): number => 0.08 * strike
    const [first, then, last] = await comesOn(law, piece('', { sections }))
    const has = first.loud - law(12)
    expect(has).toBeLessThan(8)
    expect((first.loud - then.loud) / has).toBeGreaterThan(0.5)
    expect((first.loud - then.loud) / has).toBeLessThan(0.6)
    // The nearer it comes to the softest that there is, the less is left to go.
    expect((first.loud - last.loud) / has).toBeGreaterThan(0.85)
    expect((first.loud - last.loud) / has).toBeLessThan(0.95)
  })

  it('is never so soft that an instrument makes no sound', async () => {
    const law = (strike: number): number => (strike < 38 ? -Infinity : 0.1 * strike)
    const struck = await struckOn(law, piece('C4:1@120 E4:1@80 D4:1@60 C4:1@45'))
    expect(struck[0]).toBeGreaterThan(119)
    expect(Math.min(...struck)).toBeGreaterThanOrEqual(38)
    expect(struck[1]).toBeLessThan(75)
    // Not even where nothing that is written is loud enough to be heard.
    for (const soft of ['C4:1@30 E4:1@24 D4:1@12 C4:1@6', ['E4:4@24', 'C4:4@20']]) {
      for (const strike of await struckOn(law, piece(soft))) expect(strike).toBeCloseTo(38, 4)
    }
  })

  it('is counted in each section from where the line of that one is fullest', async () => {
    const rises = 'C4:1@60 D4:1@85 E4:1@100 C4:1@110'
    const sections = {
      A: { bars: 1, play: { a: rises } },
      B: { bars: 1, play: { a: rises }, moves: { 'a.dynamics': 'p' } },
    }
    const law = (strike: number): number => 0.2 * strike
    const document = piece(rises, { sections, form: 'A B' })
    const prepared = await read(document)
    const meant = prepared.parts[0].played.notes.map(({ gain }) => 127 * gain)
    const struck = await struckOn(law, document)
    // The fullest of the soft one is about as hard as its player means it, and the others go down from there.
    expect(meant[7]).toBeLessThan(65)
    expect(Math.abs(struck[7] - meant[7])).toBeLessThan(5)
    const goes = (strikes: readonly number[]): number => law(strikes[7]) - law(strikes[4])
    expect(goes(struck)).toBeGreaterThan(1.05 * goes(meant))
    expect(struck.slice(4)).toEqual([...struck.slice(4)].sort((a, b) => a - b))
    expect(Math.min(...struck)).toBeGreaterThan(12)
    // A section that goes as far as the one beside it is nothing to that one.
    const alone = await struckOn(law, piece(rises))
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

  it('is the same for what is held in a section where nothing is struck as for the notes of one where all are plain', async () => {
    const sections = {
      A: { bars: 1, play: { a: LINE } },
      B: { bars: 1, play: { a: { hold: 'C3' } } },
      C: { bars: 1, play: { a: 'C4:1 C4:1 C4:1 C4:1' } },
    }
    const struck = await struckOn((strike) => 0.2 * strike, piece('', { sections, form: 'A B C' }))
    expect(struck).toHaveLength(9)
    for (const plain of struck.slice(5)) expect(plain).toBeCloseTo(struck[4], 4)
    expect(struck[4]).toBeLessThan(struck[0] - 10)
    // Alone in its piece a line like that has nothing beside it, and is struck as it is written.
    const alone = await struckOn(
      (strike) => 0.2 * strike,
      piece(['C4:1 C4:1 C4:1 C4:1', 'C3:4@80']),
    )
    expect(Math.max(...alone)).toBeCloseTo(127 * 0.72, 4)
  })

  it('is the same whether a hand lets go of each note for the next or holds it on over that', async () => {
    const by = (length: number): Promise<number[]> => {
      // Bows hold a note on for 70 ms where their hand does as much of that as it does by itself.
      const performing = { ...DEEP, hand: 'strings', length }
      const falls = 'C5:1@60 B4:1@75 A4:1@90 G4:1@105'
      return struckOn((strike) => 0.2 * strike, piece(falls, { performing }))
    }
    const [letGo, heldOn] = [await by(0), await by(1)]
    expect(heldOn).toEqual(letGo.map((strike) => expect.closeTo(strike, 6) as number))
  })

  it('is no harder than it is meant for a note that is meant softer than anybody strikes', async () => {
    const law: Law = (strike) => 40 * Math.log10(strike / 127)
    const line = 'C4:1@70 E4:1@30 D4:1@6 C4:1@3'
    for (const depth of [0.01, 0.5, 1, 2]) {
      const performing = { ...DEEP, depth }
      const [first, ...softer] = await struckOn(law, piece(line, { performing }))
      expect(first).toBeGreaterThan(50)
      // And not so soft either that nothing is left of it.
      for (const [n, meant] of [30, 6, 3].entries()) {
        expect(softer[n]).toBeLessThan(meant + 0.1)
        expect(softer[n]).toBeGreaterThanOrEqual(Math.min(12, meant / 3) - 1e-9)
      }
    }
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

describe('sections that one part plays one after the other', () => {
  const law: Law = (strike) => 0.2 * strike
  /** Four bars of quarter notes, each struck this hard. */
  const bars = (strengths: readonly number[], note = 'C4'): string =>
    [0, 4, 8, 12]
      .map((from) =>
        strengths
          .slice(from, from + 4)
          .map((strength) => `${note}:1@${strength}`)
          .join(' '),
      )
      .join(' | ')
  const flat = (strength: number): number[] => Array.from({ length: 16 }, () => strength)
  const lines = (sections: Readonly<Record<string, JsonObject>>): JsonObject =>
    piece('', {
      sections: Object.fromEntries(
        Object.entries(sections).map(([name, each]) => [name, { bars: 4, ...each }]),
      ),
      form: Object.keys(sections).join(' '),
    })
  /** How loud each note comes out, in dB, in the order they are struck. */
  const loudOn = async (document: JsonObject): Promise<number[]> =>
    (await comesOn(law, document)).map(({ loud }) => loud)

  it.each([
    ['an accent', 118],
    ['a note that is hardly there', 20],
  ])('are as loud as each other where they are meant alike, though one has %s', async (_, one) => {
    const odd = flat(70).map((each, n) => (n === 6 ? one : each))
    const loud = await loudOn(
      lines({ A: { play: { a: bars(flat(70)) } }, B: { play: { a: bars(odd) } } }),
    )
    const [without, beside] = [loud.slice(0, 16), loud.slice(16)]
    for (const [n, each] of beside.entries()) {
      if (n === 6) expect(Math.sign(one - 70) * (each - without[n])).toBeGreaterThan(5)
      else expect(Math.abs(each - without[n])).toBeLessThan(1.5)
    }
    // Those further from it than a bar are as loud as if it were not there.
    for (const n of [13, 14, 15]) expect(Math.abs(loud[16 + n] - loud[n])).toBeLessThan(0.5)
  })

  it('are as loud as each other where they are meant alike, though one goes up and down and one does not', async () => {
    const arch = [70, 74, 78, 82, 86, 90, 94, 98, 100, 97, 92, 87, 82, 77, 72, 68]
    const middle = Math.round(meanOf(arch))
    const loud = await loudOn(
      lines({ A: { play: { a: bars(arch) } }, B: { play: { a: bars(flat(middle)) } } }),
    )
    expect(Math.abs(meanOf(loud.slice(0, 16)) - meanOf(loud.slice(16)))).toBeLessThan(0.75)
    // Whichever comes first.
    const other = await loudOn(
      lines({ A: { play: { a: bars(flat(middle)) } }, B: { play: { a: bars(arch) } } }),
    )
    expect(other[0]).toBeCloseTo(loud[16], 1)
    expect(other[24]).toBeCloseTo(loud[8], 1)
  })

  /** From one strength to another over sixteen quarter notes, or over this many of them. */
  const ramp = (from: number, to: number, count = 16): number[] =>
    Array.from({ length: count }, (_, n) => Math.round(from + ((to - from) * n) / (count - 1)))
  /** Two phrases of eight quarter notes that go up from there and come home again. */
  const phrases = (low: number): number[] =>
    [0, 1].flatMap(() => [0, 5, 10, 14, 16, 12, 7, 0].map((over) => low + over))
  const inBars = (loud: readonly number[]): number[] =>
    Array.from({ length: loud.length / 4 }, (_, bar) => meanOf(loud.slice(4 * bar, 4 * bar + 4)))
  const both = (first: readonly number[], then: readonly number[], more = {}): JsonObject => ({
    ...lines({ A: { play: { a: bars(first) } }, B: { play: { a: bars(then) } } }),
    ...more,
  })

  it('go on into each other where a line is written to grow over both of them, or to die away', async () => {
    const all = ramp(45, 110, 32)
    const grows = await loudOn(both(all.slice(0, 16), all.slice(16)))
    // Nowhere does it fall back, least of all where they meet.
    for (let n = 1; n < 32; n += 1) expect(grows[n] - grows[n - 1]).toBeGreaterThan(-0.05)
    const [first, ...others] = inBars(grows)
    others.reduce((before, bar) => {
      expect(bar - before).toBeGreaterThan(0.25)
      return bar
    }, first)
    expect(grows[31] - grows[0]).toBeGreaterThan(15)
    // The fullest of each is about as loud as it is by itself.
    const alone = await loudOn(lines({ A: { play: { a: bars(all.slice(0, 16)) } } }))
    expect(alone[15] - grows[15]).toBeLessThan(1.5)
    expect(law(110, 60) - grows[31]).toBeLessThan(0.5)

    const down = [...all].reverse()
    const dies = await loudOn(both(down.slice(0, 16), down.slice(16)))
    for (let n = 1; n < 32; n += 1) expect(dies[n] - dies[n - 1]).toBeLessThan(0.05)
    expect(law(110, 60) - dies[0]).toBeLessThan(0.5)
  })

  it('go on from the end of a verse that builds up to a chorus', async () => {
    const verse = [...flat(64).slice(0, 8), ...ramp(66, 90, 8)]
    const loud = await loudOn(both(verse, phrases(90)))
    expect(loud[16] - loud[15]).toBeGreaterThan(-0.25)
    // Its first phrase goes hardly any higher for that than its second.
    const [first, second] = [loud.slice(16, 24), loud.slice(24)]
    expect(Math.max(...first)).toBeLessThan(Math.max(...second) + 0.75)
    expect(second[4] - second[7]).toBeGreaterThan(5)
  })

  it('go on where one sets in as softly as the last one came to its end', async () => {
    const falls = [110, 106, 102, 98, 94, 90, 86, 82, 78, 74, 70, 66, 62, 60, 60, 60]
    const loud = await loudOn(both(falls, ramp(60, 45)))
    // Both are meant alike there. Each by itself, the second would be as loud as the middle of the first.
    expect(Math.abs(loud[16] - loud[15])).toBeLessThan(0.5)
    const alone = await loudOn(lines({ A: { play: { a: bars(ramp(60, 45)) } } }))
    expect(alone[0] - loud[16]).toBeGreaterThan(1)
  })

  it('step from one to the other where their line does, and stay as they are up to there', async () => {
    const loud = await loudOn(both(flat(49), flat(96)))
    const [soft, full] = [loud.slice(0, 16), loud.slice(16)]
    for (const each of soft) expect(each).toBeCloseTo(soft[0], 6)
    for (const each of full) expect(each).toBeCloseTo(full[0], 6)
    expect(full[0] - soft[0]).toBeGreaterThan(law(96, 60) - law(49, 60) - 0.1)
  })

  it('go on from the middle of all that is nearly as full in one, and not from its fullest note', async () => {
    // Its first two notes are struck a little harder than the others, or its last two.
    const isHarder = [(n: number): boolean => n < 2, (n: number): boolean => n > 13]
    for (const isOne of isHarder) {
      const first = flat(60).map((each, n) => (isOne(n) ? each + 3 : each))
      const loud = await loudOn(both(first, ramp(60, 110)))
      expect(Math.abs(loud[8] - loud[3])).toBeLessThan(0.3)
      expect(loud[13] - loud[8]).toBeLessThan(-0.8)
    }
  })

  it('go on in notes of a bar as they do in notes of a beat', async () => {
    const [level, arch] = [
      [60, 60, 60, 60],
      [60, 90, 110, 80],
    ]
    const inBeats = [level, arch].map((each) => each.flatMap((one) => [one, one, one, one]))
    const short = inBars(await loudOn(both(inBeats[0], inBeats[1])))
    const [a, b] = [level, arch].map((each) =>
      each.map((strength) => `C4:4@${strength}`).join(' | '),
    )
    const long = await loudOn(lines({ A: { play: { a } }, B: { play: { a: b } } }))
    for (const bar of [0, 1, 2, 3]) expect(Math.abs(long[bar] - short[bar])).toBeLessThan(0.15)
    expect(long[3] - long[1]).toBeLessThan(-1)
  })

  it('go on over the end of a piece that goes round, and over none in which the part does nothing', async () => {
    const all = ramp(45, 110, 32)
    const [low, high] = [all.slice(0, 16), all.slice(16)]
    const stepIn = (loud: readonly number[]): number => loud[0] - (loud.at(-1) ?? 0)
    // The upper half first, so what is written to grow does so from the end to the start.
    expect(stepIn(await loudOn(both(high, low, { loop: true })))).toBeGreaterThan(-0.05)
    expect(stepIn(await loudOn(both(high, low)))).toBeLessThan(-5)
    const [A, B] = [low, high].map((each) => ({ play: { a: bars(each) } }))
    const apart = await loudOn(lines({ A, C: { play: {} }, B }))
    const turned = await loudOn(lines({ B, C: { play: {} }, A }))
    expect(apart.slice(0, 16)).toEqual(turned.slice(16))
    expect(apart.slice(16)).toEqual(turned.slice(0, 16))
    expect(apart[16] - apart[15]).toBeLessThan(-5)
  })

  it('do not take one another down where one goes from nothing to all there is', async () => {
    const climb = Array.from({ length: 16 }, (_, n) => 10 + 7 * n)
    const loud = await loudOn(both(climb, flat(60)))
    const alone = await loudOn(lines({ B: { play: { a: bars(flat(60)) } } }))
    // It is softer than by itself, by what a phrase has over its middle, and not by all that one has.
    expect(alone[0] - loud[16]).toBeGreaterThan(4.5)
    expect(alone[0] - loud[16]).toBeLessThan(6.5)
  })

  it('are none the softer for a pickup into the next, which is played with that one', async () => {
    const soft = bars(flat(60)).replace(/C4:1@60$/, 'r:1')
    const next = { play: { a: bars(flat(110)) } }
    const pickup = { pickup: 1, play: { a: `C4:0.5@110 C4:0.5@110 | ${bars(flat(110))}` } }
    const [without, before] = [
      await loudOn(lines({ A: { play: { a: soft } }, B: next })),
      await loudOn(lines({ A: { play: { a: soft } }, B: pickup })),
    ]
    expect(before).toHaveLength(without.length + 2)
    for (let n = 0; n < 15; n += 1) expect(Math.abs(before[n] - without[n])).toBeLessThan(0.25)
    // The pickup is as loud as what it leads into.
    expect(before[15]).toBeCloseTo(before[17], 1)
    // Of a piece that goes round it is heard at the end, over the last section, and is no more of that one.
    const round = (more: JsonObject): JsonObject => ({
      ...lines({ B: more, A: { play: { a: soft } } }),
      loop: true,
    })
    const [alone, over] = [await loudOn(round(next)), await loudOn(round(pickup))]
    for (let n = 16; n < 31; n += 1) expect(Math.abs(over[n] - alone[n])).toBeLessThan(0.25)
    // There too it is as loud as what it leads into, whatever that comes to further on.
    const [grows, led] = [ramp(80, 110), 'C4:0.5@80 C4:0.5@80']
    const next110 = { pickup: 1, play: { a: `${led} | ${bars(grows)}` } }
    const led80 = await loudOn(round(next110))
    expect(Math.abs((led80.at(-1) ?? 0) - led80[0])).toBeLessThan(0.75)
  })

  it('are none the softer for one in which the part does nothing', async () => {
    const two = {
      A: { play: { a: bars([44, 46, 48, 50, 52, 54, 55, 56, 56, 55, 53, 50, 47, 44, 41, 38]) } },
      B: { play: { a: bars(flat(52)) } },
    }
    const [without, beside] = [
      await loudOn(lines(two)),
      await loudOn(lines({ ...two, C: { play: {} } })),
    ]
    expect(beside).toEqual(without)
  })

  it('keep a note to themselves that is struck just before the next begins', async () => {
    const [full, soft] = [bars(flat(100)), bars(flat(50))]
    const short = full.replace(/C4:1@100$/, 'C4:0.5@100 r:0.5')
    const late = full.replace(/C4:1@100$/, 'C4:0.5@100 C4:0.5@100')
    const [without, before] = [
      await loudOn(lines({ A: { play: { a: short } }, B: { play: { a: soft } } })),
      await loudOn(lines({ A: { play: { a: late } }, B: { play: { a: soft } } })),
    ]
    expect(before.slice(17)).toEqual(
      without.slice(16).map((each) => expect.closeTo(each, 6) as number),
    )
  })

  it('are none the softer for a note that is held under one of them', async () => {
    const loud = await loudOn(
      lines({
        A: { play: { a: bars(flat(50)) } },
        B: { play: { a: [bars(flat(50)), { hold: 'C2' }] } },
      }),
    )
    const [first, held] = [loud[0], Math.max(...loud)]
    expect(loud.filter((each) => Math.abs(each - first) < 0.1)).toHaveLength(32)
    expect(held - first).toBeGreaterThan(5)
  })

  it('have all that is meant harder than the line over it, as far as the instrument goes', async () => {
    const chords = bars(flat(100), 'C3')
    const loud = await loudOn(lines({ A: { play: { a: [bars(flat(60)), chords] } } }))
    const [line, under] = [Math.min(...loud), Math.max(...loud)]
    // The line is as hard as it is written, for it is what the others are counted from.
    expect(line).toBeCloseTo(law(60, 60), 1)
    expect(under - line).toBeGreaterThan(9)
    expect(under - line).toBeLessThan(40 * 0.3)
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

  it('dies away to its end where a section does, though it is struck as softly as it goes long before', async () => {
    // Low down it is louder by far and hardly gets softer, as a felt piano is.
    const law = uneven(
      (note) => (note < 60 ? 0.08 : 0.2),
      (note) => (note < 60 ? 10 : 0),
    )
    const over = 'A4:1 C5:1 E5:1 D5:1 | F5:1 E5:1 D5:1 C5:1 | A4:1 D5:1 F5:1 E5:1 | D5:1 B4:1 C5:2'
    const under = 'A2:4 | F2:4 | D3:4 | C3:4'
    const moves = { 'a.dynamics': [33, 9] }
    const sections = { A: { bars: 4, moves, play: { a: [over, under] } } }
    const comes = await comesOn(law, piece('', { sections }))
    const low = comes.filter(({ note }) => note < 60)
    expect(low).toHaveLength(4)
    // As softly as anybody strikes who can choose, or softer, from the first of them.
    expect(low[0].strike).toBeLessThanOrEqual(12)
    for (const [n, { strike }] of low.slice(1).entries()) {
      expect(strike).toBeLessThan(low[n].strike - 1)
      expect(strike).toBeGreaterThan(2)
    }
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
    [
      'has a range that says how much louder harder is',
      piece(LINE, { parts: { a: { sound: 'my-bow', role: 'lead', range: 24 } } }),
      bowed(),
    ],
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
  /** What was heard of an instrument is heard once for all of these. */
  const renders = new HeldRenders()

  /** How loud each note of it comes out by itself, in dB, stroke by stroke, from the lowest note to the highest. */
  async function comesOut(
    sound: string,
    { mark, performing = true }: { mark?: string; performing?: JsonObject | true } = {},
  ): Promise<number[][]> {
    const moves: JsonObject = mark === undefined ? {} : { 'a.dynamics': mark }
    const document = piece('', {
      ...{ tempo: 72, performing, feel: {} },
      parts: { a: { sound, role: 'chords' } },
      sections: { A: { bars: 4, moves, play: { a: [TUNE, CHORDS] } } },
    })
    const prepared = await prepareToPlay(await pieceOf(document), 48_000, {
      ...{ open: renders.open(), workers: inline, run: { sliceMs: 0 } },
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

  it('leans from note to note as far as in the take that these rules were chosen by', async () => {
    // Stroke by stroke, from the lowest note to the highest, in dB beside the middle one of them all.
    const LIKED = [
      ...[[-3.2, -3.7, -3.3, -1.2], [-0.5], [-0.1], [1.6]],
      ...[[0.6, -2.4, -2, 3.1], [2], [-2, -2.9, -1.1, 2.5]],
      ...[[-0.6, -1.5, 2.7], [3.9], [7.2], [2.1, 0.9, 2.3, 8.7]],
      [0.4, 0, 0, 4.4],
    ]
    const strokes = await comesOut('tines-over-felt')
    expect(strokes.map(({ length }) => length)).toEqual(LIKED.map(({ length }) => length))
    const all = strokes.flat()
    const middle = [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)]
    for (const [n, stroke] of strokes.entries()) {
      for (const [i, loud] of stroke.entries()) {
        expect(loud - middle, `note ${i + 1} of stroke ${n + 1}`).toBeCloseTo(LIKED[n][i], 0)
      }
    }
  })

  it.each(['tine-piano', 'tines-over-felt'])(
    'goes further on %s than by itself where it is played softly too, and its tune stands no nearer to its chords',
    async (sound) => {
      for (const mark of ['p', 'pp']) {
        const [hand, itself] = [
          await comesOut(sound, { mark }),
          await comesOut(sound, { mark, performing: { depth: 0 } }),
        ].map((strokes) => {
          const tune = strokes.map((stroke) => stroke[stroke.length - 1])
          const over = strokes.flatMap((stroke, n) =>
            stroke.length > 1 ? [tune[n] - Math.max(...stroke.slice(0, -1))] : [],
          )
          return { goes: Math.max(...tune) - Math.min(...tune), over: meanOf(over) }
        })
        expect(hand.goes).toBeGreaterThan(1.3 * itself.goes)
        expect(hand.over).toBeGreaterThan(itself.over + 0.3)
      }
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

  it('is heard no further once the call is ended that asked for its piece', async () => {
    const [ended, workers] = [new AbortController(), counting()]
    const run = workers.run
    workers.run = (...call) => {
      ended.abort(new Error('ended by the test'))
      return run(...call)
    }
    const { signal } = ended
    await expect(
      prepareToPlay(await pieceOf(tines(LINE, DEEP)), 48_000, {
        ...{ open: new HeldRenders().open(), workers, run: { sliceMs: 0, signal } },
      }),
    ).rejects.toThrow('ended by the test')
    expect(workers.asked).toBe(1)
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
