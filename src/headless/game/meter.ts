// Hears one group of a game while it is rehearsed. What it keeps is how strong
// that was in each tenth of a second, as the ear weighs it: the row of numbers
// that every loudness here is worked out from. Beside it stands how high its
// peaks were. The sound itself is not kept, which for five groups and all of
// them together would be six times the rehearsal.

import { Biquad, kWeightingCoefficients, TruePeakDetector } from '../../core/analysis/loudness'
import { type HeadlessContext } from '../context'
import { HeadlessNode } from '../context/node'
import { BLOCK_FRAMES } from '../context/param'
import { HOP_SEC } from '../piece/series'

export class Meter extends HeadlessNode {
  private readonly hop: number
  /** The two filters of each side. */
  private readonly ears: readonly (readonly [Biquad, Biquad])[]
  /** What finds the peaks of each side, also between its samples. */
  private readonly detectors: readonly TruePeakDetector[]
  private readonly powers: number[] = []
  private readonly highest: number[] = []
  private sum = 0
  private peak = 0
  /** How many frames of the tenth of a second at hand were heard. */
  private heard = 0

  constructor(context: HeadlessContext) {
    super(context, { inputs: 1, outputs: 0, channelCount: 2, channelCountMode: 'explicit' })
    const { shelf, highpass } = kWeightingCoefficients(context.sampleRate)
    this.hop = Math.round(HOP_SEC * context.sampleRate)
    this.ears = [0, 1].map(() => [new Biquad(shelf), new Biquad(highpass)])
    this.detectors = this.ears.map(() => new TruePeakDetector(context.sampleRate))
    context.keep(this)
  }

  process(): void {
    const { channels, silent } = this.inputs[0]
    // What rings on in the filters after a sound is far too little to count.
    if (silent) for (const each of [...this.ears.flat(), ...this.detectors]) each.reset()
    let from = 0
    while (from < BLOCK_FRAMES) {
      const end = Math.min(BLOCK_FRAMES, from + this.hop - this.heard)
      if (!silent) {
        this.sum += this.powerIn(channels, from, end)
        this.peak = this.peakIn(channels, from, end)
      }
      this.heard += end - from
      from = end
      if (this.heard < this.hop) continue
      this.powers.push(this.sum / this.hop)
      this.highest.push(this.peak)
      this.sum = 0
      this.peak = 0
      this.heard = 0
    }
  }

  /** A block that nobody hears is one of silence, and takes up its place in the rows. */
  override pass(): void {
    this.process()
  }

  private powerIn(channels: readonly Float32Array[], from: number, end: number): number {
    let sum = 0
    for (let side = 0; side < 2; side += 1) {
      const [shelf, highpass] = this.ears[side]
      const samples = channels[side]
      for (let i = from; i < end; i += 1) sum += highpass.process(shelf.process(samples[i])) ** 2
    }
    return sum
  }

  /** The highest peak of the tenth of a second at hand, with what is new of it. */
  private peakIn(channels: readonly Float32Array[], from: number, end: number): number {
    return this.detectors.reduce(
      (peak, detector, side) =>
        detector.pushBlock(channels[side].subarray(from, end), end - from, peak),
      this.peak,
    )
  }

  /** The mean square of each tenth of a second up to a time. Nothing was heard where it was not asked to listen. */
  power(seconds: number): Float32Array {
    return rowOf(this.powers, seconds)
  }

  /** The highest peak of each of them, as a factor. */
  peaks(seconds: number): Float32Array {
    return rowOf(this.highest, seconds)
  }
}

/** What was kept of each tenth of a second, up to a time. */
function rowOf(kept: readonly number[], seconds: number): Float32Array {
  const row = new Float32Array(Math.ceil(seconds / HOP_SEC - 1e-9))
  row.set(kept.slice(0, row.length))
  return row
}
