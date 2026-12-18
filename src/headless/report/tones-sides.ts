// What is left of a tone where left and right come out of one speaker. A tone
// that is turned over on one side is there on headphones and gone in the sum
// of both, and no level of a part shows that.

import {
  calledIn,
  type Code,
  doubleAt,
  less,
  moduleOf,
  pairAt,
  pairOf,
  putPair,
  type Routine,
  routine,
  sum,
  times,
  twice,
  upTo,
  whole,
} from '../../core/wasm-routines'
import { hzOf, PARTIAL } from './tones-figures'
import { earAt, HIGHEST_HZ, HOP, TONES_RATE } from './tones-looks'

/** A tone is looked at in so many places of it, for so many samples each, and by so many of its partials. */
const PLACES = 3
const LONG = 1024
const PARTIALS = 8
/** The most that is said, in dB: such a tone is gone. */
const GONE = 60

const WINDOW = Float64Array.from(
  { length: LONG },
  (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (LONG + 1)),
)

/** So many waves are held against both sides at a time, and so much is known of what comes of it. */
const WAVES = 4
const SUMS = 4
/** Where the samples of both sides lie in a memory, how far each wave turns with every sample, as cosines and as sines, and what each side comes to with each wave. */
const AT = { left: 0, right: 8 * LONG, turn: 16 * LONG, sums: 16 * LONG + 16 * WAVES } as const

/** Holds the samples from byte `at` up to `end` against the waves: every one is added up times where the wave is by then. */
function holding(): Routine {
  const two = Array.from({ length: WAVES / 2 }, (_, i) => i)
  const names = ['cos', 'sin', 're', 'im', 'leftRe', 'leftIm', 'rightRe', 'rightIm']
  const own = two.flatMap((i) => names.map((name) => `${name}${i}`))
  return routine({ takes: ['at', 'end'], pairs: ['l', 'r', 'next', ...own] }, (its) => {
    const { at, end, l, r, next } = its
    const nowhere = whole(0)
    const each = (does: (one: (name: string) => (typeof its)[string], i: number) => Code): Code =>
      two.flatMap((i) => does((name) => its[`${name}${i}`], i))
    return [
      ...each((one, i) => [
        ...one('cos').is(pairAt(nowhere, AT.turn + 16 * i)),
        ...one('sin').is(pairAt(nowhere, AT.turn + 8 * WAVES + 16 * i)),
        ...one('re').is(pairOf(1, 1)),
      ]),
      ...upTo(at, end.now, 8, [
        ...[...l.is(twice(doubleAt(at.now, AT.left))), ...r.is(twice(doubleAt(at.now, AT.right)))],
        ...each((one) => {
          const [cos, sin, re, im] = ['cos', 'sin', 're', 'im'].map((name) => one(name))
          const adds = (name: string, value: Code): Code => one(name).is(sum(one(name).now, value))
          return [
            ...[...adds('leftRe', times(l.now, re.now)), ...adds('leftIm', times(l.now, im.now))],
            ...[...adds('rightRe', times(r.now, re.now)), ...adds('rightIm', times(r.now, im.now))],
            ...next.is(less(times(re.now, cos.now), times(im.now, sin.now))),
            ...im.is(sum(times(re.now, sin.now), times(im.now, cos.now))),
            ...re.is(next.now),
          ]
        }),
      ]),
      ...each((one, i) =>
        ['leftRe', 'leftIm', 'rightRe', 'rightIm'].flatMap((name, k) =>
          putPair(nowhere, AT.sums + 8 * WAVES * k + 16 * i, one(name).now),
        ),
      ),
    ]
  })
}

/** The memory it is done in, made once. */
class Held {
  private readonly memory = new WebAssembly.Memory({ initial: 1 })
  readonly left = this.row(AT.left, LONG)
  readonly right = this.row(AT.right, LONG)
  readonly turn = this.row(AT.turn, 2 * WAVES)
  /** For every wave in turn: left with its cosine, left with its sine, and right with both. */
  readonly sums = this.row(AT.sums, SUMS * WAVES)
  private readonly calls = calledIn(moduleOf({ hold: holding() }), this.memory)

  private row(at: number, length: number): Float64Array {
    return new Float64Array(this.memory.buffer, at, length)
  }

  /** Holds the samples from the `first` up to the `last` against the waves. */
  against(first: number, last: number): void {
    if (last > first) this.calls.hold(8 * first, 8 * last)
    else this.sums.fill(0)
  }
}

let held: Held | undefined

/** Lays samples of a side from `at` on into `own`, from the `first` up to the `last`, each times its share of the window. */
function inWindow(
  own: Float64Array,
  side: Float32Array,
  at: number,
  first: number,
  last: number,
): void {
  for (let n = first; n < last; n += 1) own[n] = side[at + n] * WINDOW[n]
}

/**
 * How much softer a tone is once left and right are added, in dB: 0 for one
 * that is the same on both sides, 3 for one that is on one of them, and more
 * than 6 for one that is all but gone.
 */
export function lostOf(
  sides: readonly Float32Array[],
  {
    from,
    to,
    note,
    partials,
  }: {
    readonly from: number
    readonly to: number
    readonly note: number
    readonly partials: ArrayLike<number>
  },
): number {
  if (sides.length < 2) return 0
  const [left, right] = sides
  held ??= new Held()
  const { left: ownLeft, right: ownRight, turn, sums } = held
  const asked = Array.from({ length: PARTIALS }, (_, partial) => ({
    hz: hzOf(note + PARTIAL[partial]),
    isThere: partial === 0 || !Number.isNaN(partials[partial]),
  })).filter(({ hz, isThere }) => isThere && !(hz > HIGHEST_HZ))
  const turns = asked.map(({ hz }) => (2 * Math.PI * hz) / TONES_RATE)
  const ears = asked.map(({ hz }) => earAt(hz))
  let [apart, together] = [0, 0]
  for (let place = 0; place < PLACES; place += 1) {
    const at = Math.round((from + ((to - from) * (place + 0.5)) / PLACES) * HOP) - LONG / 2
    const [first, last] = [Math.max(0, -at), Math.min(LONG, left.length - at)]
    inWindow(ownLeft, left, at, first, last)
    inWindow(ownRight, right, at, first, last)
    for (let i = 0; i < asked.length; i += 1) {
      const wave = i % WAVES
      if (wave === 0) {
        for (let k = 0; k < WAVES && i + k < asked.length; k += 1) {
          turn[k] = Math.cos(turns[i + k])
          turn[WAVES + k] = Math.sin(turns[i + k])
        }
        held.against(first, last)
      }
      const leftRe = sums[wave]
      const leftIm = sums[WAVES + wave]
      const rightRe = sums[2 * WAVES + wave]
      const rightIm = sums[3 * WAVES + wave]
      apart += (ears[i] * (leftRe ** 2 + leftIm ** 2 + rightRe ** 2 + rightIm ** 2)) / 2
      together += (ears[i] * ((leftRe + rightRe) ** 2 + (leftIm + rightIm) ** 2)) / 4
    }
  }
  if (apart === 0) return 0
  return Math.min(GONE, Math.max(0, 10 * Math.log10(apart / Math.max(together, 1e-30))))
}
