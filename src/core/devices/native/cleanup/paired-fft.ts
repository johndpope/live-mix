// The transform of `Fft`, two numbers at a time. It takes the samples of a left
// and of a right side, each times its share of a window, and makes of them
// what `Fft` makes of the left as real and the right as imaginary part: every
// multiplication and addition is the same one, so the result is the same to
// the last bit. It is for whoever looks at a sound thousands of times over.
//
// Its tables are laid out in the order that they are read in, and the samples
// go to their places as the first two stages take them. Where the window is no
// longer than half of the transform the rest is silence, and is left out.

import {
  calledIn,
  type Code,
  doubleAt,
  doubled,
  less,
  type Local,
  moduleOf,
  pairAt,
  pairOf,
  plus,
  product,
  putPair,
  type Routine,
  routine,
  sampleAt,
  sum,
  times,
  turnedRound,
  twice,
  upTo,
  whole,
  wholeAt,
} from '../../../wasm-routines'

/** A sample, a whole number and a double, in bytes. */
const [SAMPLE, WHOLE, DOUBLE] = [4, 4, 8]
/** Memory is given out in pieces of this many bytes. */
const PAGE = 65_536

/** Where things lie in the memory of a transform. */
interface Places {
  readonly size: number
  /** Whether nothing but silence comes after its first half. */
  readonly isHalf: boolean
  readonly re: number
  readonly im: number
  readonly power: number
  readonly share: number
  readonly turns: number
  readonly order: number
  readonly window: number
  readonly left: number
  readonly right: number
  readonly free: number
}

function placesOf(size: number, isHalf: boolean): Places {
  const long = isHalf ? size / 2 : size
  let bytes = 0
  const take = (length: number): number => {
    const from = bytes
    bytes += Math.ceil(length / 16) * 16
    return from
  }
  return {
    ...{ size, isHalf, re: take(DOUBLE * size), im: take(DOUBLE * size) },
    // Up to the middle, and one more where they are written in pairs.
    ...{ power: take(DOUBLE * (size / 2 + 2)), share: take(2 * DOUBLE) },
    turns: take(2 * DOUBLE * size),
    ...{ order: take((WHOLE * size) / 2), window: take(DOUBLE * long) },
    ...{ left: take(SAMPLE * long), right: take(SAMPLE * long), free: bytes },
  }
}

/** Whether a transform has an odd number of stages, the first of which goes by itself. */
const isOdd = (size: number): boolean => Math.log2(size) % 2 === 1

/** How far apart the samples lie that the first stages take together, and how many blocks of them there are. */
const blocksOf = (size: number): { readonly points: number; readonly many: number } => {
  const points = isOdd(size) ? 2 : 4
  return { points, many: size / points }
}

/** The first stage, or the first two: `at` goes over what they write, and `from` over where each block has its samples. */
function begun({ size, isHalf, re, im, order, window, left, right }: Places): Routine {
  const { points, many } = blocksOf(size)
  const turn = (2 * Math.PI * (size / 4)) / size
  /** The turns of the second stage, for the two halves of a block. */
  const [along, across] = [pairOf(1, Math.cos(turn)), pairOf(-0, -Math.sin(turn))]
  return routine(
    { wholes: ['at', 'from', 'i'], pairs: ['a', 'b', 'c', 'd', 't', 'u'] },
    ({ at, from, i, a, b, c, d, t, u }) => {
      /** A sample of a side in its window, `on` samples after the first of the block, on both places of a pair. */
      const taken = (side: number, on: number): Code =>
        twice(
          product(
            sampleAt(doubled(i.now, 2), side + SAMPLE * on),
            doubleAt(doubled(i.now, 3), window + DOUBLE * on),
          ),
        )
      /** Two samples that lie half the transform apart: their sum, and what the first is over the second. */
      const joined = (side: number, on: number): Code =>
        isHalf
          ? taken(side, on)
          : sum(taken(side, on), times(taken(side, on + size / 2), pairOf(1, -1)))
      const last =
        points === 2
          ? [...putPair(at.now, re, joined(left, 0)), ...putPair(at.now, im, joined(right, 0))]
          : [
              ...[...a.is(joined(left, 0)), ...b.is(joined(right, 0))],
              ...[...c.is(joined(left, size / 4)), ...d.is(joined(right, size / 4))],
              ...t.is(less(times(c.now, along), times(d.now, across))),
              ...u.is(sum(times(c.now, across), times(d.now, along))),
              ...putPair(at.now, re, sum(a.now, t.now)),
              ...putPair(at.now, im, sum(b.now, u.now)),
              ...putPair(at.now, re + 2 * DOUBLE, less(a.now, t.now)),
              ...putPair(at.now, im + 2 * DOUBLE, less(b.now, u.now)),
            ]
      return upTo(from, whole(WHOLE * many), WHOLE, [
        ...i.is(wholeAt(from.now, order)),
        ...last,
        ...at.is(plus(at.now, whole(DOUBLE * points))),
      ])
    },
  )
}

/** Two stages that go together: `half` of what the first of them joins, and the place from which on the turns of both lie. */
interface TwoStages {
  readonly half: number
  readonly row: number
}

/** Some of the other stages, two at a time. */
function goneOn({ size, re, im, turns }: Places, stages: readonly TwoStages[]): Routine {
  const names = ['ar', 'ai', 'br', 'bi', 'cr', 'ci', 'x', 'y', 'tr', 'ti'] as const
  const own = ['p0', 'q0', 'p1', 'q1', 'p2', 'q2', 'p3', 'q3'] as const
  return routine({ wholes: ['at', 'row', 'end'], pairs: [...names, ...own] }, (its) => {
    const { at, row, end, ar, ai, br, bi, cr, ci, x, y, tr, ti } = its
    const { p0, q0, p1, q1, p2, q2, p3, q3 } = its
    /** Two numbers of each part turned by two others. */
    const turned = (r: Local, i: Local, wr: Local, wi: Local): Code => [
      ...tr.is(less(times(r.now, wr.now), times(i.now, wi.now))),
      ...ti.is(sum(times(r.now, wi.now), times(i.now, wr.now))),
    ]
    return stages.flatMap(({ half, row: own }): Code => {
      const [first, second, third] = [half, 2 * half, 3 * half].map((on) => DOUBLE * on)
      const rows = turns + DOUBLE * own
      const load = (on: number): Code => [
        ...x.is(pairAt(at.now, re + on)),
        ...y.is(pairAt(at.now, im + on)),
      ]
      return [
        ...at.is(whole(0)),
        ...upTo(at, whole(DOUBLE * size), third, [
          ...row.is(whole(0)),
          ...end.is(plus(at.now, whole(first))),
          ...upTo(at, end.now, 2 * DOUBLE, [
            ...[ar, ai, br, bi, cr, ci].flatMap((one, n) => one.is(pairAt(row.now, rows + 16 * n))),
            ...row.is(plus(row.now, whole(96))),
            ...[...load(first), ...turned(x, y, ar, ai), ...load(0)],
            ...[...p0.is(sum(x.now, tr.now)), ...q0.is(sum(y.now, ti.now))],
            ...[...p1.is(less(x.now, tr.now)), ...q1.is(less(y.now, ti.now))],
            ...[...load(third), ...turned(x, y, ar, ai), ...load(second)],
            ...[...p2.is(sum(x.now, tr.now)), ...q2.is(sum(y.now, ti.now))],
            ...[...p3.is(less(x.now, tr.now)), ...q3.is(less(y.now, ti.now))],
            ...turned(p2, q2, br, bi),
            ...putPair(at.now, re, sum(p0.now, tr.now)),
            ...putPair(at.now, im, sum(q0.now, ti.now)),
            ...putPair(at.now, re + second, less(p0.now, tr.now)),
            ...putPair(at.now, im + second, less(q0.now, ti.now)),
            ...turned(p3, q3, cr, ci),
            ...putPair(at.now, re + first, sum(p1.now, tr.now)),
            ...putPair(at.now, im + first, sum(q1.now, ti.now)),
            ...putPair(at.now, re + third, less(p1.now, tr.now)),
            ...putPair(at.now, im + third, less(q1.now, ti.now)),
          ]),
        ]),
      ]
    })
  })
}

/** Every stage after those of `begun`. */
function stagesOf(size: number): TwoStages[] {
  const stages: TwoStages[] = []
  let row = 0
  for (let { points: half } = blocksOf(size); half < size; half *= 4) {
    stages.push({ half, row })
    row += 6 * half
  }
  return stages
}

/** The power of the bins from the second on, up to `end`: that of each and of the one across from it, times what lies at `share`. */
function powered({ size, re, im, power, share }: Places): Routine {
  return routine(
    { takes: ['end'], wholes: ['at', 'other'], pairs: ['x', 'y', 'z', 'by'] },
    ({ end, at, other, x, y, z, by }) => {
      const squared = (part: Local): Code => times(part.now, part.now)
      return [
        ...[...at.is(whole(DOUBLE)), ...other.is(whole(DOUBLE * (size - 2)))],
        ...by.is(pairAt(whole(share))),
        ...upTo(at, end.now, 2 * DOUBLE, [
          ...[...x.is(pairAt(at.now, re)), ...y.is(pairAt(at.now, im))],
          ...z.is(sum(squared(x), squared(y))),
          ...[...x.is(pairAt(other.now, re)), ...x.is(turnedRound(x))],
          ...z.is(sum(z.now, squared(x))),
          ...[...y.is(pairAt(other.now, im)), ...y.is(turnedRound(y))],
          ...putPair(at.now, power, times(sum(z.now, squared(y)), by.now)),
          ...other.is(plus(other.now, whole(-2 * DOUBLE))),
        ]),
      ]
    },
  )
}

/** The routines of each size that was asked for. What they come to is the same for all of one size. */
const made = new Map<string, readonly WebAssembly.Module[]>()

/** Each of them is a module of its own: some browsers compile no more than 4 KB at once while a page waits. */
function modulesFor(places: Places): readonly WebAssembly.Module[] {
  const name = `${places.size} ${places.isHalf}`
  const known = made.get(name)
  if (known) return known
  const stages = stagesOf(places.size)
  const middle = stages.length >> 1
  const routines: readonly Readonly<Record<string, Routine>>[] = [
    { begin: begun(places) },
    { goOn: goneOn(places, stages.slice(0, middle)) },
    { end: goneOn(places, stages.slice(middle)) },
    { powers: powered(places) },
  ]
  const modules = routines.map(moduleOf)
  made.set(name, modules)
  return modules
}

export class PairedFft {
  /** What the samples come to: the real and the imaginary part of each bin. */
  readonly re: Float64Array
  readonly im: Float64Array
  /** The memory it works in, for whoever goes on with its powers: they lie from byte `powersAt` on, and from `free` on nothing does. */
  readonly memory: WebAssembly.Memory
  readonly powersAt: number
  readonly free: number
  private readonly sides: readonly [Float32Array, Float32Array]
  private readonly window: Float64Array
  /** How many samples of a side the window has. */
  private count = 0
  private readonly power: Float64Array
  private readonly share: Float64Array
  private readonly calls: ReturnType<typeof calledIn>
  /** As many of the powers as were asked for last. */
  private row: Float64Array = new Float64Array(0)

  /**
   * A transform of `size` points, a power of two and eight at the least.
   * `window` has a share for each sample, and what comes after them is silence.
   * `beside` more bytes of its memory are left free.
   */
  constructor(
    readonly size: number,
    window: Float64Array,
    beside = 0,
  ) {
    if (size < 8 || (size & (size - 1)) !== 0 || window.length > size) {
      throw new Error(`live-mix: no transform of ${size} points for ${window.length} samples`)
    }
    const places = placesOf(size, window.length <= size / 2)
    const memory = new WebAssembly.Memory({ initial: Math.ceil((places.free + beside) / PAGE) })
    const { buffer } = memory
    this.memory = memory
    this.powersAt = places.power
    this.free = places.free
    const long = places.isHalf ? size / 2 : size
    const doubles = (from: number, length: number) => new Float64Array(buffer, from, length)
    const [re, im] = [doubles(places.re, size), doubles(places.im, size)]
    this.re = re
    this.im = im
    this.power = doubles(places.power, size / 2 + 2)
    this.share = doubles(places.share, 2)
    this.sides = [
      new Float32Array(buffer, places.left, long),
      new Float32Array(buffer, places.right, long),
    ]
    this.window = doubles(places.window, long)
    this.lookThrough(window)
    layOrder(new Uint32Array(buffer, places.order, blocksOf(size).many), size)
    layTurns(doubles(places.turns, 2 * size), size)
    this.calls = Object.assign(
      {},
      ...modulesFor(places).map((module) => calledIn(module, memory)),
    ) as ReturnType<typeof calledIn>
  }

  /** Goes on with another window. Where the first one was no longer than half of the transform, this one is not either. What of a longer one lies behind it has nothing but silence to take a share of. */
  lookThrough(window: Float64Array): void {
    if (window.length > this.window.length) {
      throw new Error(`live-mix: a window of ${window.length} samples is too long here`)
    }
    this.window.set(window)
    this.count = window.length
  }

  /** Takes the samples of the left side, 0, or of the right, 1: as many as the window has, from `from` on. Where there are none it is silent. */
  take(side: 0 | 1, samples: Float32Array, from = 0): void {
    const into = this.sides[side]
    const first = Math.max(0, from)
    const last = Math.min(samples.length, from + this.count)
    if (last - first < into.length) into.fill(0)
    if (last > first) into.set(samples.subarray(first, last), first - from)
  }

  /** Transforms what was taken last into `re` and `im`. */
  forward(): void {
    const { calls } = this
    calls.begin()
    calls.goOn()
    calls.end()
  }

  /**
   * The power of both sides together in the first `bins` of what was
   * transformed, which are half of them and one at the most: the squares of a
   * bin and of the one across from it, times `share`. It stands until the next
   * call.
   */
  powers(bins: number, share: number): Float64Array {
    const { re, im, power } = this
    this.share.fill(share)
    if (bins > 1) this.calls.powers(DOUBLE * bins)
    power[0] = 2 * share * (re[0] * re[0] + im[0] * im[0])
    return this.first(bins)
  }

  /** The same of two sides that are silent, for which nothing has to be transformed. */
  silence(bins: number): Float64Array {
    return this.first(bins).fill(0)
  }

  private first(bins: number): Float64Array {
    if (this.row.length !== bins) this.row = this.power.subarray(0, bins)
    return this.row
  }
}

/** The first sample of each block of the first stages, in the order that `Fft` puts them in. */
function layOrder(order: Uint32Array, size: number): void {
  const { points, many } = blocksOf(size)
  const bits = Math.log2(size)
  for (let block = 0; block < many; block += 1) {
    let first = 0
    for (let b = 0; b < bits; b += 1) first |= (((block * points) >> b) & 1) << (bits - 1 - b)
    order[block] = first
  }
}

/** The turns of all stages after the first, one after the other as they are read: six pairs for every two numbers. */
function layTurns(turns: Float64Array, size: number): void {
  const cos = new Float64Array(size / 2)
  const sin = new Float64Array(size / 2)
  for (let i = 0; i < size / 2; i += 1) {
    cos[i] = Math.cos((2 * Math.PI * i) / size)
    sin[i] = -Math.sin((2 * Math.PI * i) / size)
  }
  for (const { half, row } of stagesOf(size)) {
    const step = size / (4 * half)
    for (let k = 0; k < half; k += 1) {
      // Two numbers go together: the first of them at the even places of a row, and the second beside it.
      const at = row + 12 * (k >> 1) + (k & 1)
      const [a, b, c] = [2 * k * step, k * step, k * step + half * step]
      turns[at] = cos[a]
      turns[at + 2] = sin[a]
      turns[at + 4] = cos[b]
      turns[at + 6] = sin[b]
      turns[at + 8] = cos[c]
      turns[at + 10] = sin[c]
    }
  }
}
