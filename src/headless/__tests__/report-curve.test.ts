// What a level that moves over the whole piece does in a stretch of it, as a
// section would have to say it to have the same.

import { describe, expect, it } from 'vitest'

import { type Curve, stretchOf } from '../report/curve'

/** Two beats a second. */
const steady = (beat: number): number => beat / 2

describe('a stretch of a curve', () => {
  it('begins and ends where the curve is by then, counted from its own start', () => {
    const rising: Curve = [
      [0, -4],
      [40, 4],
    ]
    expect(stretchOf(rising, [10, 30], steady)).toEqual([
      [0, -2],
      [20, 2],
    ])
  })

  it('goes on in a straight line of seconds, also where a beat is longer in it than elsewhere', () => {
    // Eight beats in four seconds, and then eight in twelve.
    const slower = (beat: number): number => (beat <= 8 ? beat / 2 : 4 + (beat - 8) * 1.5)
    const rising: Curve = [
      [0, 0],
      [16, 16],
    ]
    expect(stretchOf(rising, [8, 16], slower)).toEqual([
      [0, 4],
      [8, 16],
    ])
  })

  it('has the points on its way, and on a step at one of its ends the side that is in it', () => {
    const steps: Curve = [
      [0, 0],
      [8, 0],
      [8, -6],
      [12, -6],
      [16, 2],
      [16, 9],
      [24, 9],
    ]
    expect(stretchOf(steps, [8, 16], steady)).toEqual([
      [0, -6],
      [4, -6],
      [8, 2],
    ])
  })

  it('stays where the curve ended before it', () => {
    const early: Curve = [
      [2, 0],
      [4, -6],
    ]
    expect(stretchOf(early, [8, 16], steady)).toEqual([
      [0, -6],
      [8, -6],
    ])
  })
})
