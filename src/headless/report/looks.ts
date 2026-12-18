// Close looks at a sound, a stretch of it at a time. What two stretches have
// in common is looked at once.

import { BAND_EDGES } from '../piece/bands'
import { HOP_SEC } from '../piece/series'
import { Spectrum } from './spectrum'

/** How long one look is, in seconds. */
const LOOK_SEC = 0.0427
/** Where in its time a look lies goes by the square of its number and this. As far apart as each other they would fall into step with strokes, and each would see the same moment of one. */
const IN_NO_STEP = (Math.sqrt(5) - 1) / 2

export class Looks {
  private readonly seen: Spectrum
  /** The looks of the last stretch, by their numbers, and room of others that the next ones can have. */
  private readonly kept = new Map<number, Float64Array>()
  private readonly spare: Float64Array[] = []

  /** Each stretch is so many rows long, one look is made in the time of `every` so many, and `look` makes it, from a frame of the sound on. */
  constructor(
    private readonly sampleRate: number,
    private readonly rows: number,
    private readonly every: number,
    private readonly look: (seen: Spectrum, from: number) => Float64Array,
  ) {
    this.seen = new Spectrum(2 ** Math.round(Math.log2(LOOK_SEC * sampleRate)))
  }

  /** Where a band begins in a look. */
  edgeOf(band: number): number {
    return Math.ceil((BAND_EDGES[band] * this.seen.size) / this.sampleRate)
  }

  /** How strong a band is in a look. */
  powerOf(look: Float64Array, band: number): number {
    const to = this.edgeOf(band + 1)
    let sum = 0
    for (let at = this.edgeOf(band); at < to; at += 1) sum += look[at]
    return sum
  }

  /** What is seen in the stretch from a row on. They are asked for in order, and each is gone once the next is asked for. */
  from(row: number): Float64Array[] {
    const { sampleRate, rows, seen, kept, spare } = this
    const hop = Math.round(HOP_SEC * sampleRate)
    const apart = this.every * seen.size
    const [first, last] = [row * hop, (row + rows) * hop - seen.size]
    const begin = Math.floor(first / apart)
    for (const [n, powers] of kept) if (n < begin && kept.delete(n)) spare.push(powers)
    const looks: Float64Array[] = []
    for (let n = begin; n * apart <= last; n += 1) {
      const at = Math.floor((n + ((n * n * IN_NO_STEP) % 1)) * apart)
      if (at < first || at > last) continue
      let powers = kept.get(n)
      if (!powers) {
        powers = spare.pop() ?? new Float64Array(seen.size / 2)
        powers.set(this.look(seen, at))
        kept.set(n, powers)
      }
      looks.push(powers)
    }
    return looks
  }
}
