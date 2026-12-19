// How high the strongest tone of a moment is.
//
// A tone is told from noise by how much of the power lies about its peak, and
// its pitch by how far its wave has come a little later, which is far finer than
// the bins of a transform are.

import { frameOf, powerOf, readerOf } from './fit-partials'

/** Where the strongest tone is looked for, in Hz, and how far from one it was at: some two semitones. */
const LOWEST_HZ = 30
const HIGHEST_HZ = 5000
const NEAR = 1.15
/** A tone has its power in a few bins, and noise has it anywhere: no less than this part of all is in so many on each side of its peak. */
const ITS_PART = 0.2
const ITS_BINS = 3

/**
 * How high the strongest tone of `x` is in the `length` frames from `at` on, or
 * the strongest of those about the pitch `near` where that is not 0. How far its
 * wave has come `by` frames later tells that far better than its bin. It is no
 * number where nothing stands out as a tone does.
 */
export function toneAt(
  x: Float32Array,
  sampleRate: number,
  at: number,
  length: number,
  by: number,
  near: number,
): number {
  const size = 2 ** Math.ceil(Math.log2(length))
  const reader = readerOf([x], frameOf(size, length))
  const [one, two] = [reader.empty(), reader.empty()]
  reader.read(at + length / 2, one)
  reader.read(at + by + length / 2, two)
  const power = new Float64Array(size / 2 + 1)
  powerOf(one, power)
  const [low, high] = near === 0 ? [LOWEST_HZ, HIGHEST_HZ] : [near / NEAR, near * NEAR]
  let bin = Math.round((low * size) / sampleRate)
  for (let k = bin; k <= (high * size) / sampleRate; k += 1) if (power[k] > power[bin]) bin = k
  let its = 0
  let all = 0
  power.forEach((value, k) => {
    all += value
    if (Math.abs(k - bin) <= ITS_BINS) its += value
  })
  if (its < ITS_PART * all) return NaN
  const [a, b, c, d] = [one.re[0][bin], one.im[0][bin], two.re[0][bin], two.im[0][bin]]
  const turned = Math.atan2(d * a - c * b, c * a + d * b) / (2 * Math.PI)
  const waves = (bin * by) / size
  return ((turned - Math.round(turned - waves)) * sampleRate) / by
}
