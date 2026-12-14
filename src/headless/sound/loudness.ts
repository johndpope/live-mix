// How loud a sound is where it is loudest. Whoever writes a recipe cannot
// hear that one layer comes out 20 dB under another, so every layer is brought
// to one loudness before its level counts, and this is the measure of it: the
// power of the loudest 50 ms, weighted as loudness is. That is about as long
// as an ear takes to hear how loud a click is.

import { kWeightingCoefficients, TruePeakDetector } from '../../core/analysis/loudness'
import { type Channels } from './shape'

/** The stretch that counts, in steps of 1 ms. In longer ones two clicks at its ends would be one or two by where they lie. */
const STEPS = 50
const STEP_SEC = 0.001

/**
 * The mean weighted power of the loudest 50 ms, as the mean of the channels.
 * A shorter sound is counted as if silence followed it. 0 for silence.
 */
export function loudestPower(channels: Channels, rate: number, round = false): number {
  const frames = channels[0].length
  const size = Math.max(1, Math.round(rate * STEP_SEC))
  const steps = Math.ceil(frames / size)
  const power = new Float64Array(steps)
  for (const x of channels) weigh(x, rate, round, size, power)
  let sum = 0
  let most = 0
  // In a loop the stretch goes on over the join.
  const last = round ? steps + STEPS : steps
  for (let n = 0; n < last; n += 1) {
    sum += power[n % steps]
    if (n >= STEPS) sum -= power[(n - STEPS) % steps]
    if (sum > most) most = sum
  }
  return most / (STEPS * size * channels.length)
}

/** Adds the weighted power of each step of `x` to `power`. */
function weigh(
  x: Float32Array,
  rate: number,
  round: boolean,
  size: number,
  power: Float64Array,
): void {
  const { shelf, highpass } = kWeightingCoefficients(rate)
  const { b0, b1, b2, a1, a2 } = shelf
  const { a1: c1, a2: c2 } = highpass
  const frames = x.length
  let [s1, s2, h1, h2] = [0, 0, 0, 0]
  // A loop is begun a little before its start, so that the filter knows its end.
  for (let i = round ? -Math.min(frames, Math.round(rate / 10)) : 0; i < frames;) {
    const end = i < 0 ? 0 : Math.min(frames, i + size)
    const step = i < 0 ? -1 : i / size
    const from = i < 0 ? frames : 0
    let sum = 0
    for (; i < end; i += 1) {
      const into = x[from + i]
      const high = b0 * into + s1
      s1 = b1 * into - a1 * high + s2
      s2 = b2 * into - a2 * high
      const out = high + h1
      h1 = -2 * high - c1 * out + h2
      h2 = high - c2 * out
      sum += out * out
    }
    if (step >= 0) power[step] += sum
    // Left to ring on in silence, the filter would come to numbers so small that they take ten times as long.
    if (sum < 1e-60) [s1, s2, h1, h2] = [0, 0, 0, 0]
  }
}

/** The peak between the samples, as a factor. In a loop, also over the join. */
export function truePeakOf(channels: Channels, rate: number, round = false): number {
  let peak = 0
  for (const x of channels) {
    const detector = new TruePeakDetector(rate)
    // The samples of the end stand before those of the start.
    if (round) detector.pushBlock(x.subarray(Math.max(0, x.length - 16)), Math.min(16, x.length), 0)
    peak = detector.pushBlock(x, x.length, peak)
    // What the last samples do between them is heard a few samples later.
    const after = round ? x.subarray(0, 16) : new Float32Array(16)
    peak = detector.pushBlock(after, after.length, peak)
  }
  return peak
}

/** Multiplies every sample, in place. */
export function scaled(channels: Channels, gain: number): void {
  if (gain === 1) return
  for (const x of channels) for (let i = 0, frames = x.length; i < frames; i += 1) x[i] *= gain
}

/** Decibels as a factor. */
export const factor = (decibels: number): number => 10 ** (decibels / 20)
