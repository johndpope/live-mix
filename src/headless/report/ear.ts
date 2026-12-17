// What an ear makes of a frequency, as loudness is measured: the low end
// counts for less, and the top for a little more.

import { type BiquadCoefficients, kWeightingCoefficients } from '../../core/analysis/loudness'
import { BAND_EDGES, BANDS } from '../piece/bands'

const RATE = 48_000

const { shelf, highpass } = kWeightingCoefficients(RATE)

/** A factor on the power of a sound at this frequency. */
export const weightAt = (hz: number): number => through(shelf, hz) * through(highpass, hz)

/** The power a filter lets through at a frequency. */
function through({ b0, b1, b2, a1, a2 }: BiquadCoefficients, hz: number): number {
  const turn = (2 * Math.PI * hz) / RATE
  const at = (c0: number, c1: number, c2: number): number =>
    (c0 + c1 * Math.cos(turn) + c2 * Math.cos(2 * turn)) ** 2 +
    (c1 * Math.sin(turn) + c2 * Math.sin(2 * turn)) ** 2
  return at(b0, b1, b2) / at(1, a1, a2)
}

/** The middle of each band a piece is measured in, in Hz, and what the ear makes of a sound there. */
export const BAND_MIDDLES: readonly number[] = Array.from({ length: BANDS }, (_, band) =>
  Math.sqrt(BAND_EDGES[band] * BAND_EDGES[band + 1]),
)
export const BAND_WEIGHTS: readonly number[] = BAND_MIDDLES.map(weightAt)

/** The power of a row of bands as the ear weighs it. */
export const weighed = (bands: Float32Array, row: number): number =>
  BAND_WEIGHTS.reduce((sum, weight, band) => sum + weight * bands[row * BANDS + band], 0)
