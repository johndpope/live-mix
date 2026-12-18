// How a sound is spread from low to high, in tenths of a second.

import { describe, expect, it } from 'vitest'

import { Fft } from '../../core/devices/native/cleanup/fft'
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

/** The bands of a sound, each of its windows by itself and frequency by frequency. */
function plainly({ channels, sampleRate }: PlanarAudio, share: (hz: number) => number): number[] {
  const [hop, size] = [sampleRate / 10, 2 ** Math.ceil(Math.log2(0.08 * sampleRate))]
  const window = Array.from({ length: size }, (_, i) => Math.sin((Math.PI * (i + 0.5)) / size) ** 2)
  const weight = window.reduce((sum, w) => sum + w * w, 0)
  const fft = new Fft(size)
  return Array.from({ length: Math.ceil(channels[0].length / hop) }, (_, at) => {
    const own = new Float32Array(BANDS)
    for (const n of [0, 1, 2]) {
      const start = Math.round((at + (n + 0.5) / 3) * hop) - size / 2
      const [re, im] = channels.map((channel) =>
        Float64Array.from(window, (w, i) => (channel[start + i] ?? 0) * w),
      )
      fft.forward(re, im)
      own.forEach((_, band) => {
        let all = 0
        for (let bin = 1; bin < size / 2; bin += 1) {
          const hz = (bin * sampleRate) / size
          if (hz < BAND_EDGES[band] || hz >= BAND_EDGES[band + 1]) continue
          const [a, b] = [bin, size - bin]
          all += share(hz) * (re[a] * re[a] + im[a] * im[a] + re[b] * re[b] + im[b] * im[b])
        }
        own[band] += all / (size * weight * 3)
      })
    }
    return [...own]
  }).flat()
}

describe('the bands of a sound', () => {
  it('are what each of its windows has in them, with a rest among them', () => {
    const [loud, soft] = [hiss(0.5), tone(700, 0.2)]
    const left = take(0.97, (sec) => (sec > 0.2 && sec < 0.5 ? 0 : soft(sec) + loud()))
    const right = take(0.97, (sec) => (sec > 0.25 && sec < 0.6 ? 0 : loud()))
    const audio = { sampleRate: RATE, channels: [left.channels[0], right.channels[0]] }
    for (const share of [() => 1, (hz: number) => 1 / (1 + (hz / 900) ** 2)]) {
      expect([...bandsOf(audio, share)]).toEqual(plainly(audio, share))
    }
  })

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
