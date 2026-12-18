// How strong a band of a sound is from one moment to the next. The bands of a
// piece are measured a tenth of a second at a time, and a sixteenth note is hardly
// longer than that. What falls away between two strokes, and where a low note
// ends, is only seen in shorter steps.

import { Biquad, type BiquadCoefficients } from '../../core/analysis/loudness'
import { type PlanarAudio } from '../../core/render/encode'
import { BAND_EDGES, BANDS } from '../piece/bands'
import { type RenderedPiece } from '../piece/render'
import { HOP_SEC } from '../piece/series'
import { type PartRows } from './rows'

/** Seconds from one number to the next. */
export const STEP_SEC = 0.005

/** From one height to another, in Hz. */
export type Band = readonly [low: number, high: number]

/** Where chords, tunes and voices lie, in Hz. The bass is under it, and what hats and a shaker do over it fills no hole. */
export const MIDDLE: Band = [250, 2500]
/** Where a kick and a bass meet, and where the ground of a chord lies. */
export const FLOOR: Band = [30, 120]

/** So many steps are 40 ms. */
const SMOOTH = 8

/** Two filters one behind the other fall by 24 dB an octave, and with these they lift nothing at their corner. */
const STEEP = [0.541, 1.307]
/** So many samples of the shortest wave in the band tell how strong it is. */
const SAMPLES = 4
/**
 * Each of them is a mean of means of means over the frames from one to the next,
 * or what lies far over the band would be taken for something in it. No more
 * frames than so many go into a mean.
 */
const FRAMES = 8

/** The power of a sound in a band, all its channels together, in each `STEP_SEC` of it. */
export function strengthIn({ channels, sampleRate }: PlanarAudio, [low, high]: Band): Float32Array {
  const step = sampleRate * STEP_SEC
  const { length } = channels[0]
  const power = new Float32Array(Math.ceil(length / step))
  const every = Math.max(1, Math.floor(sampleRate / (SAMPLES * high)))
  const apart = Math.ceil(every / FRAMES)
  const weights = Float64Array.from(bellOf(Math.floor(every / apart)))
  const filters = (what: 'low' | 'high', hz: number): Biquad[] =>
    STEEP.map((q) => new Biquad(passing(what, (hz * every) / sampleRate, q)))
  const whole = length - (weights.length - 1) * apart
  for (const channel of channels) {
    const [[first, second], [third, last]] = [filters('low', high), filters('high', low)]
    let frame = 0
    for (let at = 0; at < power.length; at += 1) {
      let [sum, samples] = [0, 0]
      for (const end = Math.min(length, (at + 1) * step); frame < end; frame += every) {
        const count = frame < whole ? weights.length : Math.ceil((length - frame) / apart)
        let mean = 0
        for (let n = 0; n < count; n += 1) mean += weights[n] * channel[frame + n * apart]
        const x = last.process(third.process(second.process(first.process(mean))))
        sum += x * x
        samples += 1
      }
      power[at] += sum / Math.max(1, samples)
    }
  }
  return power
}

/**
 * Adds how strong a part is in a band to each step of a piece: as it was made,
 * and with a gain on its power in each tenth of a second. What is played again
 * is measured once. Of a part that goes round, what lies past the end is at the
 * start.
 */
export function addStrength(
  sum: Float32Array,
  { part: { sounds } }: Pick<PartRows, 'part'>,
  band: Band,
  gains: ArrayLike<number>,
  { sampleRate, lap }: Pick<RenderedPiece['prepared'], 'sampleRate' | 'lap'>,
): void {
  const strengths = new Map(
    [...new Set(sounds.map(({ made }) => made))].map((made) => [
      made,
      strengthIn(made.audio, band),
    ]),
  )
  for (const { at, made } of sounds) {
    const first = Math.round(at / sampleRate / STEP_SEC)
    strengths.get(made)?.forEach((power, n) => {
      const step = lap === undefined ? first + n : (first + n) % sum.length
      if (step < sum.length) sum[step] += power * gains[Math.floor((step * STEP_SEC) / HOP_SEC)]
    })
  }
}

/** The same over 40 ms around each step: what lies at the bottom of a piece swings too slowly to be as strong in each of them. */
export function smoothed(power: Float32Array): Float32Array {
  const smooth = new Float32Array(power.length)
  for (let at = 0; at < power.length; at += 1) {
    const first = Math.max(0, at - SMOOTH / 2)
    const end = Math.min(power.length, at + SMOOTH / 2)
    let sum = 0
    for (let step = first; step < end; step += 1) sum += power[step]
    smooth[at] = sum / (end - first)
  }
  return smooth
}

/** How much of each band of a piece lies in another one, by the same measure. */
export const sharesIn = ([low, high]: Band): number[] =>
  Array.from({ length: BANDS }, (_, band) => {
    const hz = Math.sqrt(BAND_EDGES[band] * BAND_EDGES[band + 1])
    return 1 / ((1 + (low / hz) ** 8) * (1 + (hz / high) ** 8))
  })

/** The power of some rows of bands, all of them together, in so much of each band. */
export function powerIn(bands: Float32Array, shares: readonly number[]): number {
  let sum = 0
  for (let at = 0; at < bands.length; at += 1) sum += bands[at] * shares[at % BANDS]
  return sum
}

/**
 * How strong a part is in the finished piece from one second to another, in so
 * much of each band, with what its spaces give back of it. The tenth of a second
 * in which that ends is left out, or a stroke that comes next would count.
 */
export function strengthOf(
  { bands, wet }: Pick<PartRows, 'bands' | 'wet'>,
  shares: readonly number[],
  from: number,
  to: number,
): number {
  const first = Math.round(from / HOP_SEC)
  const last = Math.max(first + 1, Math.floor(to / HOP_SEC))
  const its = [bands, wet].map((rows) =>
    powerIn(rows.subarray(first * BANDS, last * BANDS), shares),
  )
  return (its[0] + its[1]) / (last - first)
}

/** The weights of a mean of means of means, each of so many that lie one frame apart. */
function bellOf(count: number): number[] {
  let weights = [1]
  for (let time = 0; time < 3; time += 1) {
    const next = Array.from({ length: weights.length + count - 1 }, () => 0)
    for (let n = 0; n < count; n += 1) weights.forEach((each, at) => (next[at + n] += each / count))
    weights = next
  }
  return weights
}

/** A filter that lets through what lies under its corner or over it, which is a share of the rate. */
function passing(what: 'low' | 'high', corner: number, q: number): BiquadCoefficients {
  const k = Math.tan(Math.PI * corner)
  const a0 = 1 + k / q + k * k
  const b0 = (what === 'low' ? k * k : 1) / a0
  return {
    ...{ b0, b1: what === 'low' ? 2 * b0 : -2 * b0, b2: b0 },
    ...{ a1: (2 * (k * k - 1)) / a0, a2: (1 - k / q + k * k) / a0 },
  }
}
