// How a sound is spread from low to high over time: one row of numbers for
// every tenth of a second, one number for each band. The bands are about as
// wide as those in which one sound hides another from the ear. A part is
// measured this way once, where it is rendered, and the finished piece once,
// and what hides what is told from the two.

import { type PlanarAudio } from '../../core/render/encode'
import { Fft } from '../../core/devices/native/cleanup/fft'
import { HOP_SEC } from './series'

/**
 * Where the bands begin and end, in Hz. Each is a third of an octave wide, and
 * at the low end two thirds, where the ear tells less apart.
 */
export const BAND_EDGES: readonly number[] = [
  ...[20, 45, 71, 112, 141, 178, 224, 282, 355, 447, 562, 708, 891, 1122, 1413, 1778],
  ...[2239, 2818, 3548, 4467, 5623, 7079, 8913, 11_220, 14_130, 17_780],
]
export const BANDS = BAND_EDGES.length - 1

/** A window of at least this long is heard at a time, so that the lowest bands can be told apart. */
const WINDOW_SEC = 0.08
/** How many windows are taken in a tenth of a second: a hit is heard as loud wherever it falls. */
const WINDOWS = 3

/**
 * The power of a sound in two channels in each band, in rows of `BANDS`, one
 * for every tenth of a second. What lies in no band is left out. With `share`
 * only so much of it counts at each frequency, in Hz, as is left behind a filter.
 */
export function bandsOf(
  { channels, sampleRate }: PlanarAudio,
  share: (hz: number) => number = () => 1,
): Float32Array {
  const hop = Math.round(HOP_SEC * sampleRate)
  const { length } = channels[0]
  const rows = Math.ceil(length / hop)
  const out = new Float32Array(rows * BANDS)
  const size = 2 ** Math.ceil(Math.log2(WINDOW_SEC * sampleRate))
  const fft = new Fft(size)
  const window = Float64Array.from(
    { length: size },
    (_, i) => Math.sin((Math.PI * (i + 0.5)) / size) ** 2,
  )
  const weight = window.reduce((sum, w) => sum + w * w, 0)
  const firstBin = BAND_EDGES.map((hz) => Math.min(size / 2, Math.ceil((hz * size) / sampleRate)))
  const shares = Float64Array.from({ length: size / 2 }, (_, bin) =>
    share((bin * sampleRate) / size),
  )
  const [left, right] = channels
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  for (let row = 0; row < rows; row += 1) {
    for (let n = 0; n < WINDOWS; n += 1) {
      const start = Math.round((row + (n + 0.5) / WINDOWS) * hop) - size / 2
      const [first, last] = [Math.max(0, -start), Math.min(size, length - start)]
      // What lies outside of it is silence.
      if (last - first < size) {
        re.fill(0)
        im.fill(0)
      }
      let sounds = 0
      for (let i = first; i < last; i += 1) {
        re[i] = left[start + i] * window[i]
        im[i] = right[start + i] * window[i]
        sounds += Math.abs(re[i]) + Math.abs(im[i])
      }
      if (sounds === 0) continue
      // Both channels go through one transform: the two halves of it hold them.
      fft.forward(re, im)
      for (let band = 0; band < BANDS; band += 1) {
        let sum = 0
        for (let bin = firstBin[band]; bin < firstBin[band + 1]; bin += 1) {
          const other = size - bin
          sum +=
            shares[bin] *
            (re[bin] * re[bin] + im[bin] * im[bin] + re[other] * re[other] + im[other] * im[other])
        }
        out[row * BANDS + band] += sum / (size * weight * WINDOWS)
      }
    }
  }
  return out
}
