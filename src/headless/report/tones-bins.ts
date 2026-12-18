// What is asked of every bin of every look at a part: how loud all of them are
// to the ear, where the mean of the looks lies, which bins are tops, and what
// they come to over some looks. A part of three minutes has twelve million
// bins, so this is done two at a time, in the memory that the transform leaves
// their powers in.

import { type PairedFft } from '../../core/devices/native/cleanup/paired-fft'
import {
  type Called,
  calledIn,
  type Code,
  doubled,
  halved,
  higher,
  isBoth,
  isNoLess,
  isOver,
  masked,
  moduleOf,
  pairAt,
  pairOf,
  plus,
  putPair,
  putWhole,
  routine,
  sum,
  times,
  upTo,
  whichOf,
  whole,
} from '../../core/wasm-routines'

/** A double and two of them, in bytes. */
const [DOUBLE, PAIR] = [8, 16]

/** Where the rows lie that go with the powers of so many bins, and what a loop has to say, in bytes. The sums come last. */
const placesOf = (count: number, from = 0) => ({
  mean: from,
  weights: from + DOUBLE * count,
  said: from + 2 * DOUBLE * count,
  tops: from + 2 * DOUBLE * count + 2 * PAIR,
  sums: from + 3 * DOUBLE * count,
})

/** The loops, for powers that begin at byte `power` of a memory and rows that begin at `free`. */
function moduleFor(count: number, keeps: number, power: number, free: number): WebAssembly.Module {
  const { mean, weights, said, tops } = placesOf(count, free)
  const nowhere = whole(0)
  return moduleOf({
    /** For each bin `mean = keeps * mean + (1 - keeps) * power`. And what `power * weight` comes to in all, and at the most. */
    takeIn: routine(
      { wholes: ['at'], pairs: ['here', 'all', 'most', 'stays', 'comes'] },
      ({ at, here, all, most, stays, comes }) => [
        ...[...stays.is(pairOf(keeps, keeps)), ...comes.is(pairOf(1 - keeps, 1 - keeps))],
        ...upTo(at, whole(DOUBLE * count), PAIR, [
          ...here.is(pairAt(at.now, power)),
          ...putPair(
            at.now,
            mean,
            sum(times(stays.now, pairAt(at.now, mean)), times(comes.now, here.now)),
          ),
          ...here.is(times(here.now, pairAt(at.now, weights))),
          ...[...all.is(sum(all.now, here.now)), ...most.is(higher(most.now, here.now))],
        ]),
        ...[...putPair(nowhere, said, all.now), ...putPair(nowhere, said + PAIR, most.now)],
      ],
    ),
    /** The strongest of the bins from byte `at` of the powers up to `end`. */
    strongest: routine({ takes: ['at', 'end'], pairs: ['most'] }, ({ at, end, most }) => [
      ...upTo(at, end.now, PAIR, most.is(higher(most.now, pairAt(at.now, power)))),
      ...putPair(nowhere, said, most.now),
    ]),
    /** Those of them that are over what is said, over the bin before and no less than the one after. */
    findTops: routine(
      { takes: ['at', 'end'], wholes: ['to', 'which'], pairs: ['here', 'least'] },
      ({ at, end, to, which, here, least }) => {
        const [before, after] = [pairAt(at.now, power - DOUBLE), pairAt(at.now, power + DOUBLE)]
        const stands = isBoth(isOver(here.now, before), isNoLess(here.now, after))
        /** Writes a bin down. The next one goes after it where it is a top, and over it where it is none. */
        const listed = (bin: Code, isTop: Code): Code => [
          ...putWhole(to.now, tops, bin),
          ...to.is(plus(to.now, isTop)),
        ]
        return [
          ...least.is(pairAt(nowhere, said)),
          ...upTo(at, end.now, PAIR, [
            ...here.is(pairAt(at.now, power)),
            ...which.is(whichOf(isBoth(isOver(here.now, least.now), stands))),
            ...listed(halved(at.now, 3), doubled(masked(which.now, 1), 2)),
            ...listed(plus(halved(at.now, 3), whole(1)), doubled(masked(which.now, 2), 1)),
          ]),
          ...putWhole(nowhere, said, to.now),
        ]
      },
    ),
    /** Adds the bins from byte `from` of the powers on to what lies from byte `at` up to `end`. */
    addTo: routine({ takes: ['at', 'end', 'from'] }, ({ at, end, from }) =>
      upTo(at, end.now, PAIR, [
        ...putPair(at.now, 0, sum(pairAt(at.now), pairAt(from.now, power))),
        ...from.is(plus(from.now, whole(PAIR))),
      ]),
    ),
  })
}

/** The loops of every layout that was asked for. */
const made = new Map<string, WebAssembly.Module>()

/** The bins of one look after another, as a transform leaves their powers. */
export class Bins {
  /** What the bins of the last look come to by their weights, and the most that one of them does. */
  all = 0
  most = 0
  /** The mean of the looks so far, in which each counts for less than the one after it. */
  readonly mean: Float64Array
  /** The tops that were found last, from the lowest bin to the highest. */
  readonly tops: Int32Array
  /** Rows to add looks up in. */
  readonly sums: readonly Float64Array[]
  private readonly said: Float64Array
  private readonly count: Int32Array
  private readonly calls: Readonly<Record<string, Called>>

  /** How many bytes it needs beside the powers of so many bins, for so many sums. */
  static bytesFor(bins: number, sums: number): number {
    return placesOf(bins).sums + sums * DOUBLE * bins
  }

  /** For as many bins as there are weights, an even number. The mean keeps so much of itself with every look. */
  constructor(
    { memory, powersAt, free }: PairedFft,
    { weights, keeps, sums }: { weights: Float64Array; keeps: number; sums: number },
  ) {
    const bins = weights.length
    const places = placesOf(bins, free)
    this.mean = new Float64Array(memory.buffer, places.mean, bins)
    this.said = new Float64Array(memory.buffer, places.said, 4)
    this.count = new Int32Array(memory.buffer, places.said, 1)
    this.tops = new Int32Array(memory.buffer, places.tops, bins)
    this.sums = Array.from(
      { length: sums },
      (_, i) => new Float64Array(memory.buffer, places.sums + i * DOUBLE * bins, bins),
    )
    new Float64Array(memory.buffer, places.weights, bins).set(weights)
    const name = [bins, keeps, powersAt, free].join(' ')
    const module = made.get(name) ?? moduleFor(bins, keeps, powersAt, free)
    made.set(name, module)
    this.calls = calledIn(module, memory)
  }

  /** Takes in the look whose powers stand in the memory. */
  takeIn(): void {
    const { said } = this
    this.calls.takeIn()
    this.all = said[0] + said[1]
    this.most = Math.max(said[2], said[3])
  }

  /**
   * Looks for the tops among some bins, an even number of them: those that are
   * over `floor`, and over `under` times the strongest. It says how many there
   * are.
   */
  findTops(first: number, last: number, floor: number, under: number): number {
    const { said, calls } = this
    const [from, end] = [DOUBLE * first, DOUBLE * (last + 1)]
    calls.strongest(from, end)
    said.fill(Math.max(floor, Math.max(said[0], said[1]) * under), 0, 2)
    calls.findTops(from, end)
    return this.count[0] / Int32Array.BYTES_PER_ELEMENT
  }

  /** Adds the bins from `low` on and up to `high` to one of the sums, which begins with that of `low`. Where they are an odd number the next one goes with them. */
  addTo(sum: Float64Array, low: number, high: number): void {
    const at = sum.byteOffset
    this.calls.addTo(at, at + DOUBLE * (high - low), DOUBLE * low)
  }
}
