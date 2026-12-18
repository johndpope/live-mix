// A sound with a whole part of its samples, as the search for tones takes it:
// every fourth one of a render, with what lies over the new rate taken out
// first. Each sample that stays is made of eighty others, and a piece of three
// minutes in eight parts has thirty-five million of them, so it is done for
// both sides and for four samples at a time.

import {
  type Called,
  calledIn,
  firstOfBoth,
  moduleOf,
  pairAt,
  plus,
  putPair,
  routine,
  samplesAt,
  secondOfBoth,
  sum,
  times,
  upTo,
  whole,
} from '../../core/wasm-routines'

/** A sample, and two doubles, in bytes: one of the left side and one of the right. */
const [SAMPLE, PAIR] = [4, 16]
/** How many samples are made in one go, and how many of them side by side. */
const ROW = 256
const ABREAST = 4
/** How far a sample reaches to either side, in samples of the new rate. */
const REACH = 10

/** Every `by`th sample of each side, with what lies over the new rate taken out first. */
export function thinned(sides: readonly Float32Array[], by: number): Float32Array[] {
  const thinner = made.get(by) ?? new Thinner(by)
  made.set(by, thinner)
  const pairs = Array.from({ length: Math.ceil(sides.length / 2) }, (_, i) => 2 * i)
  return pairs.flatMap((first) => thinner.done(sides.slice(first, first + 2)))
}

/** What was made for each share of the samples that was asked for. */
const made = new Map<number, Thinner>()

/** How much a sample takes of itself and of those beside it, one after the other. */
function tapsOf(by: number): Float64Array {
  const half = REACH * by
  const taps = new Float64Array(half + 1)
  let sum = 0
  for (let i = 0; i <= half; i += 1) {
    const x = (Math.PI * 0.9 * i) / by
    const sinc = i === 0 ? 1 : Math.sin(x) / x
    taps[i] = sinc * (0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1)))
    sum += i === 0 ? taps[i] : 2 * taps[i]
  }
  for (let i = 0; i <= half; i += 1) taps[i] /= sum
  return taps
}

/** Where the taps lie, the samples of both sides that a row is made of, the same in pairs, and the row. */
function placesOf(by: number) {
  const half = REACH * by
  const count = 2 * half + by * ROW
  const left = PAIR * (half + 1)
  const right = left + SAMPLE * count
  const given = right + SAMPLE * count
  const row = given + PAIR * count
  return { half, count, taps: 0, left, right, given, row, end: row + PAIR * ROW }
}

function moduleFor(by: number): WebAssembly.Module {
  const { half, taps, left, right, given, row, end } = placesOf(by)
  const each = Array.from({ length: ABREAST }, (_, i) => i)
  return moduleOf({
    /** Lays the samples of both sides out as pairs of doubles. */
    pair: routine({ wholes: ['from', 'at'], pairs: ['l', 'r'] }, ({ from, at, l, r }) => [
      ...at.is(whole(given)),
      ...upTo(at, whole(row), 2 * PAIR, [
        ...[...l.is(samplesAt(from.now, left)), ...r.is(samplesAt(from.now, right))],
        ...putPair(at.now, 0, firstOfBoth(l.now, r.now)),
        ...putPair(at.now, PAIR, secondOfBoth(l.now, r.now)),
        ...from.is(plus(from.now, whole(2 * SAMPLE))),
      ]),
    ]),
    /** A row: for each sample `taps[0] * given[at]`, and to that `taps[i] * (given[at - i] + given[at + i])` for one `i` after the other. */
    thin: routine(
      { wholes: ['to', 'at', 'under', 'over', 'tap'], pairs: ['share', 'a', 'b', 'c', 'd'] },
      ({ to, at, under, over, tap, share, a, b, c, d }) => {
        const sums = [a, b, c, d]
        return [
          ...[...to.is(whole(row)), ...at.is(whole(given + PAIR * half))],
          ...upTo(to, whole(end), PAIR * ABREAST, [
            ...share.is(pairAt(whole(taps))),
            ...each.flatMap((i) => sums[i].is(times(share.now, pairAt(at.now, PAIR * by * i)))),
            ...[...under.is(at.now), ...over.is(at.now), ...tap.is(whole(taps + PAIR))],
            ...upTo(tap, whole(taps + PAIR * (half + 1)), PAIR, [
              ...[
                ...under.is(plus(under.now, whole(-PAIR))),
                ...over.is(plus(over.now, whole(PAIR))),
              ],
              ...share.is(pairAt(tap.now)),
              ...each.flatMap((i) => {
                const on = PAIR * by * i
                const both = sum(pairAt(under.now, on), pairAt(over.now, on))
                return sums[i].is(sum(sums[i].now, times(share.now, both)))
              }),
            ]),
            ...each.flatMap((i) => putPair(to.now, PAIR * i, sums[i].now)),
            ...at.is(plus(at.now, whole(PAIR * by * ABREAST))),
          ]),
        ]
      },
    ),
  })
}

/** Thins two sides at a time, a row after the other. */
class Thinner {
  /** The samples of either side that a row is made of. */
  private readonly given: readonly Float32Array[]
  /** The row: at the even places the samples of the first side, at the odd ones those of the second. */
  private readonly row: Float64Array
  private readonly calls: Readonly<Record<string, Called>>

  constructor(private readonly by: number) {
    const { count, taps, left, right, row, end } = placesOf(by)
    const memory = new WebAssembly.Memory({ initial: Math.ceil(end / 65_536) })
    const { buffer } = memory
    this.given = [left, right].map((from) => new Float32Array(buffer, from, count))
    this.row = new Float64Array(buffer, row, 2 * ROW)
    const pairs = new Float64Array(buffer, taps, (left - taps) / 8)
    tapsOf(by).forEach((tap, i) => pairs.fill(tap, 2 * i, 2 * i + 2))
    this.calls = calledIn(moduleFor(by), memory)
  }

  /** One side, or two. */
  done(sides: readonly Float32Array[]): Float32Array[] {
    const out = sides.map(({ length }) => new Float32Array(Math.ceil(length / this.by)))
    const length = Math.max(...out.map((side) => side.length))
    for (let from = 0; from < length; from += ROW) {
      sides.forEach((side, place) => {
        this.take(side, (from - REACH) * this.by, place)
      })
      this.calls.pair()
      this.calls.thin()
      out.forEach((side, place) => {
        this.give(side, from, place)
      })
    }
    return out
  }

  /** Takes the samples of a side from one of them on. Before the first and after the last it is silent. */
  private take(side: Float32Array, from: number, place: number): void {
    const given = this.given[place]
    const first = Math.max(0, from)
    const last = Math.min(side.length, from + given.length)
    if (last - first < given.length) given.fill(0)
    if (last > first) given.set(side.subarray(first, last), first - from)
  }

  /** Hands a side what was made of it, from one of its samples on. */
  private give(side: Float32Array, from: number, place: number): void {
    const { row } = this
    const count = Math.min(ROW, side.length - from)
    for (let i = 0; i < count; i += 1) side[from + i] = row[2 * i + place]
  }
}
