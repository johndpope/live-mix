// Each instruction against what JavaScript makes of the same numbers. The
// routines that are put together of them are held against their plain loops
// where they are used.

import { describe, expect, it } from 'vitest'

import {
  calledIn,
  type Code,
  doubleAt,
  doubled,
  firstOfBoth,
  halved,
  higher,
  isBoth,
  isNoLess,
  isOver,
  less,
  masked,
  moduleOf,
  pairAt,
  pairOf,
  plus,
  product,
  putPair,
  putWhole,
  routine,
  sampleAt,
  samplesAt,
  secondOfBoth,
  sum,
  times,
  turnedRound,
  twice,
  upTo,
  whichOf,
  whole,
  wholeAt,
} from '../wasm-routines'

const nowhere = whole(0)

/** A memory to try something in, seen as each kind of number. */
function tried() {
  const memory = new WebAssembly.Memory({ initial: 1 })
  const { buffer } = memory
  return {
    memory,
    wholes: new Int32Array(buffer),
    samples: new Float32Array(buffer),
    doubles: new Float64Array(buffer),
  }
}

/** What a whole number comes to. The first two are handed to the routine. */
function wholeOf(value: (a: Code, b: Code) => Code, a = 0, b = 0): number {
  const { memory, wholes } = tried()
  const does = routine({ takes: ['a', 'b'] }, (its) =>
    putWhole(nowhere, 400, value(its.a.now, its.b.now)),
  )
  calledIn(moduleOf({ does }), memory).does(a, b)
  return wholes[100]
}

/** What a pair comes to that is made of two others. */
function pairFrom(
  value: (a: Code, b: Code) => Code,
  a: readonly [number, number],
  b: readonly [number, number] = [0, 0],
): number[] {
  const { memory, doubles } = tried()
  doubles.set([...a, ...b], 2)
  const does = routine({}, () =>
    putPair(nowhere, 160, value(pairAt(nowhere, 16), pairAt(nowhere, 32))),
  )
  calledIn(moduleOf({ does }), memory).does()
  return [...doubles.subarray(20, 22)]
}

describe('a routine that is written out by hand', () => {
  it.each([
    ...[0, 1, -1, 63, 64, -64, -65, 127, 128, 8191, 8192, -8192, -8193, 65_536],
    ...[2 ** 27 - 1, 2 ** 27, 2 ** 31 - 1, -(2 ** 31)],
  ])('writes %i as it is', (value) => {
    expect(wholeOf(() => whole(value))).toBe(value)
  })

  it('reckons with whole numbers', () => {
    expect(wholeOf(plus, 1000, -7)).toBe(993)
    expect(wholeOf((a) => doubled(a, 3), 5)).toBe(40)
    expect(wholeOf((a) => halved(a, 3), 47)).toBe(5)
    expect(wholeOf((a) => masked(a, 6), 13)).toBe(4)
  })

  it('reads what lies far behind a place, of every kind', () => {
    const { memory, wholes, samples, doubles } = tried()
    wholes[200] = -12_345
    samples.set([0.1, -0.2], 300)
    doubles[200] = 1 / 3
    const does = routine({ wholes: ['at'] }, ({ at }) => [
      ...at.is(whole(8)),
      ...putWhole(nowhere, 40_000, wholeAt(at.now, 792)),
      ...putPair(nowhere, 40_016, twice(sampleAt(at.now, 1192))),
      ...putPair(nowhere, 40_032, samplesAt(at.now, 1192)),
      ...putPair(nowhere, 40_048, twice(doubleAt(at.now, 1592))),
      ...putPair(nowhere, 40_064, twice(product(sampleAt(at.now, 1196), doubleAt(at.now, 1592)))),
    ])
    calledIn(moduleOf({ does }), memory).does()
    const [first, second] = [Math.fround(0.1), Math.fround(-0.2)]
    expect(wholes[10_000]).toBe(-12_345)
    expect([...doubles.subarray(5002, 5010)]).toEqual([
      ...[first, first, first, second],
      ...[1 / 3, 1 / 3, second * (1 / 3), second * (1 / 3)],
    ])
  })

  it('reckons with two numbers as with each of them', () => {
    const [a, b] = [
      [0.1, -3e200],
      [0.7, 1.1],
    ] as const
    const each = (does: (one: number, other: number) => number) => [
      does(a[0], b[0]),
      does(a[1], b[1]),
    ]
    expect(pairFrom(sum, a, b)).toEqual(each((one, other) => one + other))
    expect(pairFrom(less, a, b)).toEqual(each((one, other) => one - other))
    expect(pairFrom(times, a, b)).toEqual(each((one, other) => one * other))
    expect(pairFrom(higher, a, b)).toEqual([0.7, 1.1])
    // Nothing is over what is no number, and that is over nothing.
    expect(pairFrom(higher, [1, NaN], [NaN, 1])).toEqual([1, NaN])
    expect(pairFrom((one) => sum(one, pairOf(0.25, -0)), a)).toEqual([0.1 + 0.25, -3e200])
    expect(pairFrom(firstOfBoth, a, b)).toEqual([0.1, 0.7])
    expect(pairFrom(secondOfBoth, a, b)).toEqual([-3e200, 1.1])
  })

  it('turns a pair round', () => {
    const { memory, doubles } = tried()
    doubles.set([2, 5])
    const does = routine({ pairs: ['x'] }, ({ x }) => [
      ...x.is(pairAt(nowhere)),
      ...putPair(nowhere, 16, turnedRound(x)),
    ])
    calledIn(moduleOf({ does }), memory).does()
    expect([...doubles.subarray(2, 4)]).toEqual([5, 2])
  })

  it('says of which of two numbers something is so', () => {
    const { memory, doubles, wholes } = tried()
    doubles.set([1, 3, 2, 3])
    const [a, b] = [pairAt(nowhere), pairAt(nowhere, 16)]
    const asked = [isOver(a, b), isOver(b, a), isNoLess(a, b), isBoth(isNoLess(a, b), isOver(b, a))]
    const does = routine({}, () =>
      asked.flatMap((each, n) => putWhole(nowhere, 400 + 4 * n, whichOf(each))),
    )
    calledIn(moduleOf({ does }), memory).does()
    expect([...wholes.subarray(100, 104)]).toEqual([0, 1, 2, 0])
  })

  it('does something again for as long as a place is under an end, and once at the least', () => {
    const { memory, wholes } = tried()
    const does = routine({ takes: ['at', 'end'], wholes: ['count'] }, ({ at, end, count }) => [
      ...upTo(at, end.now, 12, count.is(plus(count.now, whole(1)))),
      ...putWhole(nowhere, 400, count.now),
      ...putWhole(nowhere, 404, at.now),
    ])
    const calls = calledIn(moduleOf({ does }), memory)
    for (const [at, end, count, last] of [
      [0, 36, 3, 36],
      [0, 37, 4, 48],
      [24, 12, 1, 36],
    ]) {
      calls.does(at, end)
      expect([...wholes.subarray(100, 102)]).toEqual([count, last])
    }
  })

  it('stands beside others in one module, each with what it is handed', () => {
    const { memory, wholes } = tried()
    const module = moduleOf({
      one: routine({ takes: ['a'] }, ({ a }) => putWhole(nowhere, 0, a.now)),
      two: routine({ takes: ['a', 'b'], wholes: ['c'], pairs: ['x'] }, ({ a, b, c, x }) => [
        ...c.is(plus(a.now, b.now)),
        ...x.is(pairOf(1, 2)),
        ...putWhole(nowhere, 4, c.now),
      ]),
      three: routine({}, () => putWhole(nowhere, 8, whole(9))),
    })
    const calls = calledIn(module, memory)
    calls.one(5)
    calls.two(3, 4)
    calls.three()
    expect([...wholes.subarray(0, 3)]).toEqual([5, 7, 9])
    // The same routines in another memory leave this one alone.
    const other = tried()
    calledIn(module, other.memory).one(1)
    expect([wholes[0], other.wholes[0]]).toEqual([5, 1])
  })
})
