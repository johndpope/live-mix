// The arithmetic that two recordings are blended by.

import { describe, expect, it } from 'vitest'

import { heldUp, sharedBy } from '../measures'

describe('a blend of two sounds', () => {
  it('is as loud as they are, however much they have in common', () => {
    // Half of each of two that are the same is that again. Of two that have nothing in common it has half the power.
    expect(heldUp(0.5, { first: 1, second: 1, both: 1 })).toBe(1)
    expect(heldUp(0.5, { first: 1, second: 1, both: 0 })).toBeCloseTo(Math.SQRT2, 12)
    // One that is the other upside down cannot be turned up to it: it is taken for one that has nothing in common.
    expect(heldUp(0.5, { first: 1, second: 1, both: -1 })).toBeCloseTo(Math.SQRT2, 12)
    for (const both of [0, 0.3, 1]) {
      expect(heldUp(0, { first: 1, second: 1, both })).toBe(1)
      expect(heldUp(1, { first: 1, second: 1, both })).toBe(1)
    }
  })

  it('goes from the power of the one to that of the other', () => {
    // A quarter of the way from a power of 1 to one of 4 is 1.75. The blend itself has 0.75² + 0.25² · 4.
    const gain = heldUp(0.25, { first: 1, second: 4, both: 0 })
    expect(gain ** 2 * (0.75 ** 2 + 0.25 ** 2 * 4)).toBeCloseTo(1.75, 12)
    // Where there is nothing to go over into, half of the power is left half way.
    expect((0.5 * heldUp(0.5, { first: 1, second: 0, both: 0 })) ** 2).toBeCloseTo(0.5, 12)
    expect(heldUp(0.5, { first: 0, second: 0, both: 0 })).toBe(1)
  })

  it('is measured over the frames of the first', () => {
    const [one, other] = [Float32Array.of(1, 2), Float32Array.of(3, -1, 100)]
    expect(sharedBy(one, other)).toEqual({ first: 5, second: 10, both: 1 })
  })
})
