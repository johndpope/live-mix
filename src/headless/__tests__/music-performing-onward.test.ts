// What the line of a section is counted from, where it goes on over the end of one.

import { describe, expect, it } from 'vitest'

import { type Counted, countedFrom } from '../music/performing'

/** One of eight beats that is fullest in its middle, `from` what it is counted from there. */
const section = (n: number, from: number, [first, last]: readonly [number, number]): Counted => ({
  ...{ from, at: 8 * n + 4, first, last },
})

/**
 * What two of them are counted from: in the middle of the first, on its last
 * beat, on the first of the next, and in the middle of that.
 */
const across = (one: Counted, next: Counted): number[] => {
  const [a, b] = countedFrom([one, next])
  return [a(4), a(8), b(8), b(12)]
}

describe('what the line of a section is counted from', () => {
  it('is its own all the way through where nothing is beside it', () => {
    const [alone] = countedFrom([section(0, 10, [3, 17])])
    expect([0, 4, 8].map(alone)).toEqual([10, 10, 10])
  })

  it('goes evenly to that of the next where the line goes on over the bar line', () => {
    expect(across(section(0, 10, [0, 20]), section(1, 30, [20, 40]))).toEqual([10, 20, 20, 30])
    expect(across(section(0, 30, [40, 20]), section(1, 10, [20, 0]))).toEqual([30, 20, 20, 10])
  })

  it('steps by as much as the line does, and goes the rest of the way evenly', () => {
    expect(across(section(0, 10, [0, 20]), section(1, 30, [28, 40]))).toEqual([10, 16, 24, 30])
    expect(across(section(0, 30, [40, 20]), section(1, 10, [12, 0]))).toEqual([30, 24, 16, 10])
  })

  it('steps all of the way where the line steps as far, or further', () => {
    for (const first of [40, 55]) {
      expect(across(section(0, 10, [0, 20]), section(1, 30, [first, 40]))).toEqual([10, 10, 30, 30])
    }
    for (const first of [0, -15]) {
      expect(across(section(0, 30, [40, 20]), section(1, 10, [first, 0]))).toEqual([30, 30, 10, 10])
    }
  })

  it('never steps the other way than what lies between them does', () => {
    // The line falls over the bar line though the next section is over this one,
    // or rises though that is under it.
    expect(across(section(0, 10, [0, 20]), section(1, 30, [5, 40]))).toEqual([10, 20, 20, 30])
    expect(across(section(0, 30, [40, 20]), section(1, 10, [35, 0]))).toEqual([30, 20, 20, 10])
  })

  it('goes there from where the one holds to where the other does', () => {
    const [one, next] = [
      { ...section(0, 10, [0, 20]), at: 6 },
      { ...section(1, 30, [20, 40]), at: 14 },
    ]
    const [a, b] = countedFrom([one, next])
    expect([0, 6, 7, 8].map(a)).toEqual([10, 10, 12.5, 15])
    expect([8, 10, 14, 16].map(b)).toEqual([15, 20, 30, 30])
  })

  it('goes to neither side over a section in which the part does nothing', () => {
    const [a, , c] = countedFrom([section(0, 10, [0, 20]), undefined, section(2, 30, [20, 40])])
    expect([4, 8].map(a)).toEqual([10, 10])
    expect([16, 20].map(c)).toEqual([30, 30])
  })

  it('goes on from the last one into the first where the piece goes round, and only there', () => {
    const all = [section(0, 10, [20, 20]), section(1, 30, [20, 20])]
    const [a, b] = countedFrom(all, 16)
    expect([0, 4, 8].map(a)).toEqual([20, 10, 20])
    expect([8, 12, 16].map(b)).toEqual([20, 30, 20])
    const [first, last] = countedFrom(all)
    expect([first(0), last(16)]).toEqual([10, 30])
    // One by itself meets itself, and is what it was.
    const [round] = countedFrom([section(0, 10, [3, 17])], 8)
    expect([0, 4, 8].map(round)).toEqual([10, 10, 10])
  })
})
