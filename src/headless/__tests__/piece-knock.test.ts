// A space is knocked on, and what comes back says when it gives back what a part
// sends it. How much comes back in all is told by the part, as it was tried there.

import { describe, expect, it } from 'vitest'

import { BAND_EDGES, BANDS, bandsOf } from '../piece/bands'
import { type PieceSpace } from '../piece/format'
import { fallsOf, type Knocked, knocksOn } from '../piece/knock'
import { hear } from '../piece/series'

const RATE = 48_000
const space = (name: string, deviceId: string): PieceSpace => ({
  ...{ name, level: 0, devices: [{ deviceId }] },
})

const [KNOCK] = knocksOn([space('hall', 'hall-reverb')], RATE, 1).values()
const sumOf = (of: ArrayLike<number>): number => Array.from(of).reduce((sum, each) => sum + each, 0)

/** What is heard of a knock for so many tenths of a second, when so much of each band comes back so many tenths later. */
const heardOf = (
  rows: number,
  share: (late: number, band: number) => number,
  knock = KNOCK,
): Knocked => ({
  knock,
  heard: {
    bands: Float32Array.from(
      { length: rows * BANDS },
      (_, at) => knock.into[at % BANDS] * share(Math.floor(at / BANDS), at % BANDS),
    ),
  },
})
/** The same in every band. */
const evenly = (shares: Readonly<Record<number, number>>): Knocked =>
  heardOf(41, (late) => shares[late] ?? 0)

/** A part that lies in some of the bands. */
const lyingIn = (...bands: readonly number[]): { lies: Float64Array } => ({
  lies: Float64Array.from({ length: BANDS }, (_, band) => (bands.includes(band) ? 1 : 0)),
})
/** What came back of a part that never rests, as that tells it itself: at once, and as much as this. */
const back = (much: number): Float64Array => Float64Array.of(much / 2, much / 2, 0)

describe('when a space gives back what a part sends it', () => {
  it('is told by a knock on the space, and how much by the part', () => {
    const falls = fallsOf(lyingIn(12), back(0.5), evenly({ 0: 2, 14: 12, 28: 6 }))
    expect(sumOf(falls)).toBeCloseTo(0.5, 6)
    expect(falls[0]).toBeCloseTo(0.05, 6)
    expect(falls[14]).toBeCloseTo(0.3, 6)
    expect(falls[28]).toBeCloseTo(0.15, 6)
  })

  it('is as late as the space is where the part lies', () => {
    // Down low it rings on for three seconds, and up high it is gone after half a one.
    const rings = heardOf(41, (late, band) => (late < (band < BANDS / 2 ? 30 : 5) ? 1 : 0))
    const lateOf = (...bands: number[]): number =>
      sumOf(fallsOf(lyingIn(...bands), back(1), rings).slice(5))
    expect(lateOf(2)).toBeCloseTo(25 / 30, 3)
    expect(lateOf(22)).toBeCloseTo(0, 6)
    // Most of what comes back of both comes back down low.
    expect(lateOf(2, 22)).toBeCloseTo(25 / 35, 3)
  })

  it('is told by the bands there are, where a piece is made at a rate that has no room for the highest', () => {
    const [low] = knocksOn([space('hall', 'hall-reverb')], 22_050, 1).values()
    expect(low.into[BANDS - 1]).toBe(0)
    const rings = heardOf(41, (late, band) => (late < (band < BANDS / 2 ? 30 : 5) ? 1 : 0), low)
    // A part that never rests would say that nothing comes late.
    const falls = fallsOf(lyingIn(2, BANDS - 1), back(1), rings)
    expect(sumOf(falls)).toBeCloseTo(1, 6)
    expect(sumOf(falls.slice(5))).toBeCloseTo(25 / 30, 3)
  })

  it('goes on as it fell last where it still rings when nobody listens any more', () => {
    /** It falls by so many dB in ten seconds, and is heard for so many tenths of one. */
    const falling = (db: number, rows: number): Float64Array =>
      fallsOf(
        lyingIn(12),
        back(1),
        heardOf(rows, (late) => 10 ** ((-db * late) / 1000)),
      )
    const shares = falling(60, 41)
    expect(shares.length).toBeGreaterThan(97)
    expect(shares.length).toBeLessThan(103)
    expect(10 * Math.log10(shares[80] / shares[30])).toBeCloseTo(-30, 1)
    // What is rendered after the four seconds is eased away, and does not say how it falls.
    const eased = heardOf(71, (late) => (late > 40 ? 0 : 10 ** ((-60 * late) / 1000)))
    expect(fallsOf(lyingIn(12), back(1), eased)).toEqual(shares)
    // One that has rung out by then ends there, and one that never falls has an end too.
    expect(falling(60, 20).length).toBe(20)
    expect(falling(0, 41).length).toBeLessThan(700)
  })

  it('is as the part has it where nothing comes back of a knock, and never where nothing comes back at all', () => {
    // A gate opens for the part and stays shut for a knock.
    expect(fallsOf(lyingIn(12), back(0.5), evenly({}))).toEqual(back(0.5))
    expect(Math.max(...fallsOf(lyingIn(12), back(0), evenly({ 0: 1, 9: 1 })))).toBe(0)
  })
})

describe('a knock', () => {
  it('is one for each space, and the same one wherever a space is made alike', () => {
    const of = (...spaces: PieceSpace[]) => knocksOn(spaces, RATE, 1)
    const both = of(space('hall', 'hall-reverb'), space('plate', 'plate-reverb'))
    expect([...both.keys()]).toEqual(['hall', 'plate'])
    expect(both.get('hall')?.key).toBe(KNOCK.key)
    expect(both.get('plate')?.key).not.toBe(KNOCK.key)
    expect(of(space('other', 'hall-reverb')).get('other')?.key).toBe(KNOCK.key)
    expect(of().size).toBe(0)
  })

  it('is a tenth of a second of noise that is as loud in every band, and is heard in bands until it has rung out', async () => {
    const { recordings, tail, inBands } = await KNOCK.job()
    const { channels, sampleRate } = recordings?.takes[0] ?? { channels: [], sampleRate: 0 }
    expect(channels.map(({ length }) => length / sampleRate)).toEqual([0.1, 0.1])
    // Three seconds more than it is heard, since what still sounds at the end is eased away.
    expect(tail).toBe(7 * RATE)
    expect(inBands).toBe(true)
    // It is about as loud as a stroke is where a part is tried.
    const [power] = hear({ channels, sampleRate }).power
    expect(-0.691 + 10 * Math.log10(power)).toBeCloseTo(-20, 0)
    const mean = sumOf(KNOCK.into) / BANDS
    for (const its of KNOCK.into) expect(Math.abs(10 * Math.log10(its / mean))).toBeLessThan(7)
  })

  it('sounds everywhere in a band, so that a space that rings at one place of it is heard', async () => {
    const { recordings } = await KNOCK.job()
    const lower = bandsOf(recordings?.takes[0] ?? { channels: [], sampleRate: RATE }, (hz) => {
      const band = BAND_EDGES.filter((edge) => edge <= hz).length - 1
      return hz < Math.sqrt(BAND_EDGES[band] * BAND_EDGES[band + 1]) ? 1 : 0
    })
    // Further down one tone of a tenth of a second is about as wide as half a band.
    for (let band = 10; band < BANDS; band += 1) {
      expect(lower[band] / KNOCK.into[band]).toBeGreaterThan(0.1)
      expect(lower[band] / KNOCK.into[band]).toBeLessThan(0.9)
    }
  })
})
