// Which part of a recording is looked at for a stretch that a held note goes round
// in: from where the note begins to where it is let go, or to where its end is
// faded. A stretch that reached into that would get softer each time it came by.

import { describe, expect, it } from 'vitest'

import { type Stroke } from '../../library/instruments/stroke'
import { inline, type Jobs, type Workers } from '../jobs'
import { assembledInRounds } from '../tools/instrument-round'

const RATE = 48_000
const STROKE: Stroke = {
  ...{ silent: false, from: RATE, to: 6 * RATE, db: -20, soonDb: -20, loudestDb: -18 },
  ...{ note: { value: 60, sure: 0.9 }, bends: 0, ringsSec: 5 },
}

/** How many frames of a stroke are looked at. */
async function lookedAt(over: Partial<Stroke>): Promise<number[]> {
  const seen: number[] = []
  const workers: Workers = {
    ...inline,
    run: (name, input, run) => {
      if (name === 'round') seen.push((input as Parameters<Jobs['round']>[0]).to)
      return inline.run(name, input, run)
    },
  }
  const silence = { channels: [new Float32Array(8 * RATE)], sampleRate: RATE }
  await assembledInRounds(
    [{ key: 60, takes: [{ take: { sound: 'a', name: 'a' }, stroke: { ...STROKE, ...over } }] }],
    {},
    true,
    { library: { audio: () => Promise.resolve(silence) }, workers },
    { signal: new AbortController().signal, onProgress: () => {}, onKept: () => {} },
  )
  return seen
}

describe('the part of a recording that is looked at for a stretch to go round in', () => {
  it('is all of a note that ends by itself', async () => {
    expect(await lookedAt({})).toEqual([5 * RATE])
  })

  it('ends where the end of one that was cut is faded', async () => {
    expect(await lookedAt({ fade: 960 })).toEqual([5 * RATE - 960])
  })

  it('ends where the note was let go', async () => {
    const letGo = { at: 4 * RATE, goneAt: 5 * RATE, ringsOn: false }
    expect(await lookedAt({ fade: 960, letGo })).toEqual([3 * RATE])
  })
})

describe('takes that were chosen out of one recording', () => {
  /** How many seconds a take lasts. Below nothing it is cut there while it sounds. */
  type Takes = readonly number[]
  /** What becomes of keys with some takes each, where a stretch is found in all that last for longer than two seconds. Those that last for as long as one of `later` begin in the middle of their note. */
  const madeOf = (
    keys: Readonly<Record<number, Takes>>,
    isChosen: boolean,
    later: readonly number[] = [],
  ) => {
    const silence = { channels: [new Float32Array(8 * RATE)], sampleRate: RATE }
    const run = (name: keyof Jobs, input: unknown) => {
      if (name !== 'round') throw new Error(`nobody asks for ${name}`)
      const { to } = input as Parameters<Jobs['round']>[0]
      return Promise.resolve(
        to > 2 * RATE ? { start: RATE, end: 2 * RATE, fadeSec: 0.1 } : undefined,
      )
    }
    return assembledInRounds(
      Object.entries(keys).map(([key, takes]) => ({
        key: Number(key),
        takes: takes.map((sec, i) => ({
          take: { sound: 'a', name: `${key} ${i}` },
          stroke: {
            ...{
              ...STROKE,
              to: (1 + Math.abs(sec)) * RATE,
              note: { value: Number(key), sure: 0.9 },
            },
            ...(sec < 0 && { ringsOn: false }),
            ...(later.includes(sec) && { fromMiddle: true }),
          },
        })),
      })),
      { isHeld: true, goesOn: true, isChosen, weak: ['the first'] },
      undefined,
      {
        library: { audio: () => Promise.resolve(silence) },
        workers: { ...inline, run: run as Workers['run'] },
      },
      { signal: new AbortController().signal, onProgress: () => {}, onKept: () => {} },
    )
  }
  const countsOf = ({ keys }: Awaited<ReturnType<typeof madeOf>>): number[] =>
    keys.map(({ takes }) => takes.length)

  it('all go round where one of their key does: every other long note would end too soon', async () => {
    const made = await madeOf({ 60: [3, 1.5, 4], 64: [1.5, 1.8], 67: [3, 1] }, true)
    expect(countsOf(made)).toEqual([2, 2, 1])
    expect(made.weak.slice(0, 2)).toEqual([
      'the first',
      '2 more are left out: they end by themselves, and what else there is of C4 and G4 goes round for as long as somebody holds it.',
    ])
    const [, one] = (await madeOf({ 60: [3, 1.5] }, true)).weak
    expect(one).toBe(
      '1 more is left out: it ends by itself, and what else there is of C4 goes round for as long as somebody holds it.',
    )
  })

  it('are over by themselves where none of their key goes round: every other long note would stop dead', async () => {
    const made = await madeOf({ 60: [1.2, -1.5], 64: [-1.8, -1.4], 67: [-3, 1, 4] }, true)
    // The two of E4 are all that there is, and those of G4 that go round need no end.
    expect(countsOf(made)).toEqual([1, 2, 2])
    expect(made.weak.slice(1, 3)).toEqual([
      '1 more is left out: it ends by itself, and what else there is of G4 goes round for as long as somebody holds it.',
      '1 more is left out: it is cut while it sounds, and what else there is of C4 is over by itself.',
    ])
  })

  it('begin with their note where any of their key does that, before it counts how they end', async () => {
    // From where a bow turned a note goes on, and does not begin, also where it goes round from there.
    const keys = {
      ...{ 60: [-1.2, -1.5, 1.6], 64: [-1.3, 1.6, 1.4], 67: [3, 4], 69: [-1.2, 1.6, 1.7] },
      // All that there is of these goes round from the middle, or does so where nothing else does.
      ...{ 71: [4, 4], 72: [1.4, 4] },
    }
    const made = await madeOf(keys, true, [1.6, 1.7, 4])
    expect(countsOf(made)).toEqual([2, 1, 1, 1, 2, 1])
    expect(made.keys.map(({ takes }) => takes[0].name)).toEqual([
      ...['60 0', '64 2', '67 0', '69 0'],
      ...['71 0', '72 1'],
    ])
    expect(made.weak.slice(2, 4)).toEqual([
      '5 more are left out: they begin in the middle of their notes, and what else there is of C4, E4, G4 and A4 begins where its note does.',
      '1 more is left out: it is cut while it sounds, and what else there is of E4 is over by itself.',
    ])
  })

  it('last nearly as long as the longest of their key where none goes round: every other long note would be over far sooner', async () => {
    const keys = { 60: [1.9, 1.1, 1.2], 64: [1, 1.9, 0.8], 67: [0.7, 0.8], 69: [2.1, 4] }
    const made = await madeOf(keys, true)
    // Those of A4 go round, so each lasts for as long as it is held.
    expect(countsOf(made)).toEqual([2, 1, 2, 2])
    expect(made.keys.map(({ takes }) => takes[0].name)).toEqual(['60 0', '64 1', '67 0', '69 0'])
    expect(made.weak.slice(1, 2)).toEqual([
      '3 more are left out: they are over far sooner, and what else there is of C4 and E4 lasts for longer.',
    ])
  })

  it('are all there where somebody named them one by one', async () => {
    expect(countsOf(await madeOf({ 60: [3, 1.5, 4], 64: [1.2, -1.5] }, false))).toEqual([3, 2])
    expect(countsOf(await madeOf({ 60: [1.9, 0.5] }, false))).toEqual([2])
  })
})
