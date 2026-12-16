// How much of a part is heard beside the others: by itself, under another one
// in its place, beside one that lies elsewhere or plays at another time.

import { describe, expect, it } from 'vitest'

import { BAND_EDGES, BANDS } from '../piece/bands'
import { Masking } from '../report/masking'
import { type PartRows } from '../report/rows'

const ROWS = 4
const WHOLE = [{ from: 0, to: ROWS }]

/** A part with this much power in some of its bands, in every row or in those that are named. */
function part(
  name: string,
  inBands: Readonly<Record<number, number>>,
  { rows = [0, 1, 2, 3], send }: { rows?: readonly number[]; send?: number } = {},
): PartRows {
  const bands = new Float32Array(ROWS * BANDS)
  for (const row of rows) {
    for (const [band, power] of Object.entries(inBands)) bands[row * BANDS + Number(band)] = power
  }
  const sends = new Map(send === undefined ? [] : [['hall', send]])
  return { part: { part: { name, sends } }, bands } as unknown as PartRows
}

/** The parts in a file that holds them and nothing else, or what a space at some level gives back besides. */
function together(
  parts: readonly PartRows[],
  wet: Readonly<Record<number, number>> = {},
  level = 0,
): Masking {
  const file = new Float32Array(ROWS * BANDS)
  for (const { bands } of parts) bands.forEach((power, at) => (file[at] += power))
  for (const [at, power] of Object.entries(wet)) file[Number(at)] += power
  return new Masking(parts, file, [{ name: 'hall', level }])
}

const shareOf = (masking: Masking, index: number): number => masking.heard([index], WHOLE).share

describe('what is heard of a part', () => {
  it('is all of it when it is alone, and nothing when it does not sound', () => {
    expect(shareOf(together([part('a', { 5: 0.01, 12: 0.02 })]), 0)).toBeCloseTo(1, 5)
    expect(shareOf(together([part('a', {}), part('b', { 5: 1 })]), 0)).toBe(0)
  })

  it('falls fast as another one in its place grows stronger', () => {
    const beside = (db: number): number =>
      shareOf(together([part('a', { 8: 0.01 }), part('b', { 8: 0.01 * 10 ** (db / 10) })]), 0)
    expect(beside(0)).toBeCloseTo(0.231, 2)
    expect(beside(6)).toBeCloseTo(0.105, 2)
    expect(beside(12)).toBeCloseTo(0.042, 2)
  })

  it('is untouched by one that lies higher or lower, and by one that plays at another time', () => {
    expect(shareOf(together([part('a', { 8: 0.01 }), part('b', { 14: 1 })]), 0)).toBeCloseTo(1, 5)
    const apart = [part('a', { 8: 0.01 }, { rows: [0, 1] }), part('b', { 8: 1 }, { rows: [2, 3] })]
    expect(shareOf(together(apart), 0)).toBeCloseTo(1, 5)
  })

  it('is asked for over the stretches that are named alone', () => {
    const parts = [part('a', { 8: 0.01 }), part('b', { 8: 1 }, { rows: [2, 3] })]
    const masking = together(parts)
    expect(masking.heard([0], [{ from: 0, to: 2 }]).share).toBeCloseTo(1, 5)
    expect(masking.heard([0], [{ from: 2, to: 4 }]).share).toBeLessThan(0.02)
  })

  it('counts what a space gives back of it, and not what it gives back of another', () => {
    const wet = { [8]: 0.04, [BANDS + 8]: 0.04 }
    const parts = [part('a', { 8: 0.01 }, { send: 6 }), part('b', { 8: 0.01 })]
    const masking = together(parts, wet)
    const without = shareOf(together(parts), 0)
    expect(shareOf(masking, 0)).toBeGreaterThan(without * 1.5)
    expect(shareOf(masking, 1)).toBeLessThan(without)
  })

  it('falls as the part does, however much sounds that no part explains', () => {
    // Beside one that is much stronger what is left grows with the power to 0.7: with 0.3 of
    // it as it is heard, and with all of it as what is lost.
    const nobodys = Object.fromEntries(Array.from({ length: ROWS }, (_, n) => [n * BANDS + 8, 0.1]))
    const down = (db: number): number => {
      const soft = part('a', { 8: 0.01 * 10 ** (-db / 10) }, { send: -6 })
      return shareOf(together([soft, part('b', { 8: 1 })], nobodys), 0)
    }
    expect(down(12) / down(0)).toBeCloseTo(10 ** (-1.2 * 0.7), 2)
    expect(down(24) / down(0)).toBeCloseTo(10 ** (-2.4 * 0.7), 2)
  })

  it('counts as much of it as the space is turned up to', () => {
    // Sent there 12 dB under itself, and turned up by as much again, a part comes back as strong as it is.
    const parts = [part('a', { 8: 0.01 }, { rows: [0], send: -12 })]
    const at = (level: number): number => shareOf(together(parts, { 8: 0.01 }, level), 0)
    expect(at(12)).toBeCloseTo(1, 2)
    expect(at(0)).toBeLessThan(0.6)
  })

  it('counts what a space goes on giving back once a part has stopped', () => {
    const sent = { rows: [0], send: -6 }
    const parts = [part('a', { 8: 0.01 }, sent), part('b', { 8: 0.01 }, { rows: [3] })]
    const masking = together(parts, { [2 * BANDS + 8]: 0.001 })
    const after = [{ from: 2, to: 3 }]
    expect(masking.heard([0], after).share).toBeCloseTo(1, 5)
    expect(masking.heard([1], after).alone).toBe(0)
  })

  it('shares what a space gives back by how much each part was sent', () => {
    const parts = [-6, -12].map((send) => part('a', { 8: 0.01 }, { rows: [0], send }))
    const masking = together(parts, { [BANDS + 8]: 0.005 })
    const [more, less] = [0, 1].map((index) => masking.heard([index], [{ from: 1, to: 2 }]).alone)
    // Six dB is four times the power, and 0.3 of six dB as it is heard.
    expect(more / less).toBeCloseTo(10 ** (0.6 * 0.3), 4)
  })

  it('shares it by how long ago each part was sent as well: a space gives back less and less', () => {
    const parts = [0, 2].map((row) => part('a', { 8: 0.01 }, { rows: [row], send: -6 }))
    const masking = together(parts, { [3 * BANDS + 8]: 0.005 })
    const [early, late] = [0, 1].map((index) => masking.heard([index], [{ from: 3, to: 4 }]).alone)
    // A space that has died away after six seconds, which is 60 dB, falls 2 dB in two tenths of one.
    expect(early / late).toBeCloseTo(10 ** (-0.2 * 0.3), 1)
  })

  it('counts what is lost in the low end for less than what is lost in the middle', () => {
    const under = (band: number): number =>
      shareOf(together([part('a', { 0: 0.01, 12: 0.01 }), part('b', { [band]: 1 })]), 0)
    expect(under(0)).toBeGreaterThan(0.5)
    expect(under(12)).toBeLessThan(0.5)
  })

  it('is asked about with a level that moves', () => {
    const masking = together([part('a', { 8: 0.01 }), part('b', { 8: 1 })])
    const gone = new Map([[1, (row: number) => (row < 2 ? 1 : 0)]])
    expect(masking.heard([0], [{ from: 0, to: 2 }], gone).share).toBeLessThan(0.02)
    expect(masking.heard([0], [{ from: 2, to: 4 }], gone).share).toBeCloseTo(1, 5)
  })

  it('is what it would be at another level when one is asked about', () => {
    const at = (a: number, b: number): Masking =>
      together([part('a', { 8: a, 10: a }), part('b', { 8: b })])
    const masking = at(0.01, 0.1)
    const half = (): number => 10 ** (-6 / 20)
    const twice = (): number => 10 ** (6 / 20)
    const changed = masking.heard(
      [0],
      WHOLE,
      new Map([
        [0, twice],
        [1, half],
      ]),
    )
    const made = at(0.01 * 10 ** 0.6, 0.1 * 10 ** -0.6)
    expect(changed.share).toBeCloseTo(shareOf(made, 0), 4)
  })

  it('is no more than what comes of it where a space still holds what it was sent before', () => {
    /** A part as strong in the first tenth of a second as in the others, and what a space gives back that keeps so much of it for a tenth. */
    const inSpace = (powers: readonly number[], keeps: number): Masking => {
      const a = part('a', {}, { send: 0 })
      const wet: Record<number, number> = {}
      let held = 0
      powers.forEach((power, row) => {
        a.bands[row * BANDS + 8] = power
        held = held * keeps + power
        wet[row * BANDS + 8] = held / 2
      })
      return together([a, part('b', { 8: 0.1 })], wet)
    }
    const after = [{ from: 1, to: ROWS }]
    const tenDb = 10 ** (10 / 20)
    for (const keeps of [0.7, 0.8, 0.9]) {
      const soft = inSpace([0.01, 0.0001, 0.0001, 0.0001], keeps)
      const later = new Map([[0, (row: number) => (row === 0 ? 1 : tenDb)]])
      const [reckoned, made] = [
        soft.heard([0], after, later).share,
        inSpace([0.01, 0.001, 0.001, 0.001], keeps).heard([0], after).share,
      ]
      expect(reckoned).toBeLessThan(made + 1e-6)
      expect(reckoned).toBeGreaterThan(made * 0.8)
      // Where it is louder all the time what it is sent is louder as well.
      const louder = soft.heard([0], after, new Map([[0, () => tenDb]])).share
      const all = inSpace([0.1, 0.001, 0.001, 0.001], keeps).heard([0], after).share
      expect(louder).toBeCloseTo(all, 5)
    }
  })
})

describe('what a part is lost to', () => {
  it('is the part that takes most of it, and where', () => {
    const parts = [
      part('a', { 8: 0.01, 9: 0.01, 15: 0.001 }),
      part('b', { 15: 0.1 }),
      part('c', { 8: 0.5, 9: 0.5 }),
    ]
    const loss = together(parts).lossOf([0], WHOLE)
    expect(loss?.to.part.part.name).toBe('c')
    expect(loss?.between).toEqual([BAND_EDGES[8], BAND_EDGES[10]])
  })

  it('is never the part itself, however loud it is', () => {
    const loss = together([part('a', { 8: 1 }), part('b', { 8: 0.1 })]).lossOf([0], WHOLE)
    expect(loss?.to.part.part.name).toBe('b')
  })

  it('is nothing for a part that is alone', () => {
    expect(together([part('a', { 8: 0.01 })]).lossOf([0], WHOLE)).toBeUndefined()
  })
})
