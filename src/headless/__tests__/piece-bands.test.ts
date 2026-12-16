// How a sound is spread from low to high, in tenths of a second.

import { describe, expect, it } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { BAND_EDGES, BANDS, bandsOf } from '../piece/bands'
import { click, hiss, take, tone } from './piece-support'

const RATE = 48_000

/** A sound in both channels, or in one of them alone. */
const sides = ({ channels: [channel], sampleRate }: PlanarAudio, right = true): PlanarAudio => ({
  sampleRate,
  channels: [channel, right ? channel.slice() : new Float32Array(channel.length)],
})

const row = (bands: Float32Array, at: number): number[] => [
  ...bands.subarray(at * BANDS, (at + 1) * BANDS),
]
const sum = (values: readonly number[]): number => values.reduce((all, value) => all + value, 0)
const bandOf = (hz: number): number => BAND_EDGES.findIndex((edge) => edge > hz) - 1

describe('the bands of a sound', () => {
  it.each([55, 130, 440, 3000, 12_000])('have a tone of %i Hz in its own', (hz) => {
    const bands = bandsOf(sides(take(1, tone(hz, 0.5))))
    expect(bands).toHaveLength(10 * BANDS)
    const middle = row(bands, 5)
    // Half of the square of its height, in each of two channels.
    expect(sum(middle)).toBeCloseTo(0.25, 2)
    expect(middle[bandOf(hz)] / sum(middle)).toBeGreaterThan(0.95)
  })

  it('have what is in one channel alone', () => {
    const audio = take(1, tone(440, 0.5))
    expect(sum(row(bandsOf(sides(audio, false)), 5))).toBeCloseTo(0.125, 2)
  })

  it('tell what is in both from what is against itself in them', () => {
    const [channel] = take(1, tone(440, 0.5)).channels
    const against = { sampleRate: RATE, channels: [channel, channel.map((x) => -x)] }
    expect(sum(row(bandsOf(against), 5))).toBeCloseTo(0.25, 2)
  })

  it('have all of a noise but what is over the last of them and under the first', () => {
    const noise = row(bandsOf(sides(take(4, hiss(0.5)))), 20)
    const all = (2 * 0.5 ** 2) / 3
    const inside = ((BAND_EDGES[BANDS] - BAND_EDGES[0]) / (RATE / 2)) * all
    expect(sum(noise) / inside).toBeGreaterThan(0.9)
    expect(sum(noise) / inside).toBeLessThan(1.1)
  })

  it('have a stroke as loud wherever in a tenth of a second it falls', () => {
    const levels = [0, 0.013, 0.033, 0.05, 0.071, 0.099].map((late) => {
      const stroke = click(0.8)
      const bands = bandsOf(sides(take(1, (sec) => stroke(sec - 0.5 - late))))
      return 10 * Math.log10(sum([...bands]))
    })
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(1)
  })

  it('are of their own tenth of a second, and reach no further before it than after it', () => {
    const loud = tone(1000, 0.5)
    const bands = bandsOf(sides(take(1, (sec) => (sec >= 0.5 && sec < 0.6 ? loud(sec) : 0))))
    const before = sum(row(bands, 4))
    const after = sum(row(bands, 6))
    expect(sum(row(bands, 5))).toBeGreaterThan(4 * before)
    expect(Math.abs(10 * Math.log10(before / after))).toBeLessThan(0.5)
  })

  it('are nothing where nothing sounds, and reach to the end of a sound that is no whole number of tenths', () => {
    const loud = tone(440, 0.5)
    const bands = bandsOf(sides(take(0.85, (sec) => (sec > 0.6 ? loud(sec) : 0))))
    expect(bands).toHaveLength(9 * BANDS)
    expect(sum(row(bands, 2))).toBe(0)
    expect(sum(row(bands, 8))).toBeGreaterThan(0.05)
  })
})
