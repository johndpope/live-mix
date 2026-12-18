// Means over stretches of a sound that are asked for beforehand and taken
// while its frames go by, so that a part is read once and is never held whole.

import { type Bins } from './tones-bins'

/** Some frames of which the mean power is wanted between two bins, and what is done with it. */
export interface Stretch {
  readonly from: number
  readonly to: number
  readonly low: number
  readonly high: number
  readonly then: (power: Float64Array) => void
}

/** Adds up the power of stretches while the frames go by, so that no more than a second of them is ever held. */
export class Means {
  /** How many of them are open at one time, at the most. */
  readonly sums: number
  private readonly stretches: Stretch[]
  private open: Open[] = []
  /** The sums that no stretch is added up in. */
  private free: Float64Array[] | undefined

  constructor(stretches: readonly Stretch[]) {
    this.stretches = [...stretches].sort((a, b) => b.from - a.from)
    this.sums = mostAtOnce(stretches)
  }

  /** Takes in the look of the next frame. */
  take(frame: number, bins: Bins): void {
    this.free ??= [...bins.sums]
    this.begin(frame, this.free)
    let isOver = false
    for (const { stretch, sum } of this.open) {
      bins.addTo(sum, stretch.low, stretch.high)
      if (frame >= stretch.to - 1) isOver = true
    }
    if (isOver) this.end(frame, this.free)
  }

  /** Opens the stretches that begin in a frame. */
  private begin(frame: number, free: Float64Array[]): void {
    const { stretches, open } = this
    for (let next = stretches.at(-1); next && next.from <= frame; next = stretches.at(-1)) {
      const sum = free.pop()
      if (!sum) throw new Error('live-mix: more stretches are open than there are sums')
      open.push({ stretch: next, sum: sum.fill(0) })
      stretches.pop()
    }
  }

  /** Hands on the means of those that end in a frame. */
  private end(frame: number, free: Float64Array[]): void {
    const isOver = ({ stretch }: Open): boolean => frame >= stretch.to - 1
    for (const { stretch, sum } of this.open.filter(isOver)) {
      const { low, high, from, to, then } = stretch
      const mean = new Float64Array(high - low)
      for (let k = 0; k < mean.length; k += 1) mean[k] = sum[k] / (to - from)
      then(mean)
      free.push(sum)
    }
    this.open = this.open.filter((each) => !isOver(each))
  }
}

/** A stretch whose frames go by, and what they come to so far. */
interface Open {
  readonly stretch: Stretch
  readonly sum: Float64Array
}

/**
 * How many of some stretches are open in one frame, at the most. One that
 * begins before the first frame is opened in that, and is over in it at the
 * earliest.
 */
function mostAtOnce(stretches: readonly Stretch[]): number {
  const comes = new Map<number, number>()
  for (const stretch of stretches) {
    const from = Math.max(0, stretch.from)
    const to = Math.max(from + 1, stretch.to)
    comes.set(from, (comes.get(from) ?? 0) + 1)
    comes.set(to, (comes.get(to) ?? 0) - 1)
  }
  let [open, most] = [0, 0]
  for (const [, count] of [...comes].sort(([a], [b]) => a - b)) {
    open += count
    most = Math.max(most, open)
  }
  return most
}
