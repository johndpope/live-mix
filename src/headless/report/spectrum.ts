// A close look at a few milliseconds of a sound: how strong it is at each
// height. The bands of a piece are heard a tenth of a second at a time, and a
// tick, or a line in a noise, is in none of them.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type PlanarAudio } from '../../core/render/encode'

export class Spectrum {
  /** The mean power of all channels together at each height of the last look, from nothing up. */
  readonly powers: Float64Array
  private readonly fft: Fft
  private readonly window: Float64Array
  private readonly re: Float64Array
  private readonly im: Float64Array

  /** `size` frames are looked at in one go, a power of two. */
  constructor(readonly size: number) {
    this.fft = new Fft(size)
    // One that fades in and out, so that what lies at one height is found there and next to it only.
    const window = Float64Array.from(
      { length: size },
      (_, i) => Math.sin((Math.PI * i) / size) ** 2,
    )
    // Its squares come to three eighths of its frames.
    this.window = window.map((w) => (w / size) * Math.sqrt(8 / 3))
    this.re = new Float64Array(size)
    this.im = new Float64Array(size)
    this.powers = new Float64Array(size / 2)
  }

  /** Looks at a sound from a frame on. What lies outside of it is silence. */
  look({ channels: [left, right] }: PlanarAudio, from: number): Float64Array {
    const { size, window, re, im, powers } = this
    const [first, last] = [Math.max(0, -from), Math.min(size, left.length - from)]
    if (last - first < size) re.fill(0)
    if (last - first < size || !right) im.fill(0)
    for (let i = first; i < last; i += 1) re[i] = left[from + i] * window[i]
    if (right) for (let i = first; i < last; i += 1) im[i] = right[from + i] * window[i]
    this.fft.forward(re, im)
    for (let bin = 1; bin < powers.length; bin += 1) {
      const other = size - bin
      powers[bin] = re[bin] ** 2 + im[bin] ** 2 + re[other] ** 2 + im[other] ** 2
    }
    return powers
  }
}
