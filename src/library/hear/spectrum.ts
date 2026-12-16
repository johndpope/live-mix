// How bright a sound is and in which bands its weight lies, over the parts of
// it that sound: every moment counts by its own power, so silence counts for
// nothing.

import { Fft } from '../../core/devices/native/cleanup/fft'

/** The length of a frame, before it is brought to a power of two of samples. */
const FRAME_SEC = 0.046
/** Frames looked at, however long the sound: nine seconds of it without a gap. */
const MOST_FRAMES = 400
/** Where the bands meet, in Hz. */
const EDGES = [150, 2000, 8000]

export interface Spectrum {
  /** The centre of the weight of the power spectrum, or null where there is no power. */
  readonly brightnessHz: number | null
  /** The share of the power in each band; they add up to 1, or are all 0 where there is none. */
  readonly shares: readonly [low: number, mid: number, high: number, air: number]
}

export function spectrumOf(samples: Float32Array, rate: number): Spectrum {
  const size = 2 ** Math.max(4, Math.round(Math.log2(FRAME_SEC * rate)))
  const powers = meanPowers(samples, size)
  const hzPerBin = rate / size
  const bands = [0, 0, 0, 0]
  let total = 0
  let weighed = 0
  for (let k = 1; k < powers.length; k += 1) {
    const hz = k * hzPerBin
    let band = 0
    while (band < EDGES.length && hz >= EDGES[band]) band += 1
    bands[band] += powers[k]
    total += powers[k]
    weighed += powers[k] * hz
  }
  if (!(total > 0)) return { brightnessHz: null, shares: [0, 0, 0, 0] }
  const [low, mid, high, air] = bands.map((power) => power / total)
  return { brightnessHz: weighed / total, shares: [low, mid, high, air] }
}

/**
 * The power spectrum over the whole of a sound, or over frames spread evenly
 * along a long one. Frames overlap by half under half a sine, whose squares
 * add up to one, so that no moment between two frames is lost.
 */
function meanPowers(samples: Float32Array, size: number): Float64Array {
  const half = size / 2
  const fft = new Fft(size)
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const window = Float64Array.from({ length: size }, (_, i) =>
    Math.sin((Math.PI * (i + 0.5)) / size),
  )
  const powers = new Float64Array(half + 1)
  const fill = (frame: number, into: Float64Array): void => {
    const from = frame * half - half
    for (let i = 0; i < size; i += 1) {
      const at = from + i
      into[i] = at >= 0 && at < samples.length ? samples[at] * window[i] : 0
    }
  }
  const frames = Math.ceil(samples.length / half) + 1
  const count = Math.min(frames, MOST_FRAMES)
  const frameAt = (n: number): number =>
    count > 1 ? Math.round((n * (frames - 1)) / (count - 1)) : 0
  for (let n = 0; n < count; n += 2) {
    // Two real frames go through one transform, one in each part, and their powers come out added.
    fill(frameAt(n), re)
    if (n + 1 < count) fill(frameAt(n + 1), im)
    else im.fill(0)
    fft.forward(re, im)
    for (let k = 0; k <= half; k += 1) {
      const other = (size - k) % size
      powers[k] += re[k] ** 2 + im[k] ** 2 + re[other] ** 2 + im[other] ** 2
    }
  }
  return powers
}
