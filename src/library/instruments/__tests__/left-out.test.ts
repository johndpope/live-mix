// What is said of the strokes of a recording that no instrument was made of.

import { describe, expect, it } from 'vitest'

import { leftOutSaid } from '../left-out'
import { type FoundStroke, type LeftOut } from '../strokes'

describe('what was left of a recording that somebody played', () => {
  it('is told by its reasons, the most frequent first, with where it lies', () => {
    const whys = new Map<string, LeftOut>([
      ['r', 'rung'],
      ['s', 'short'],
      ['m', 'more'],
      ['b', 'beside'],
    ])
    const strokesOf = (signs: string): FoundStroke[] =>
      [...signs].map((sign, i) => {
        const left = whys.get(sign)
        return { atSec: 0.5 + i, ...(left && { left }) }
      })
    const strokes = strokesOf('rrrrrsm.....')
    expect(leftOutSaid('take 3', strokes)).toBe(
      '7 of the 12 strokes of "take 3" are left out: in 5 the ones before still sound (at 0.5, 1.5, 2.5 s and 2 more), 1 is over too soon (at 5.5 s), 1 is one more than the four that a key takes (at 6.5 s).',
    )
    expect(leftOutSaid('take 3', strokes.slice(7))).toBeUndefined()
    expect(leftOutSaid('take 3', strokes.slice(5, 9))).toBe(
      '2 of the 4 strokes of "take 3" are left out: 1 is over too soon (at 5.5 s), 1 is one more than the four that a key takes (at 6.5 s).',
    )
    expect(leftOutSaid('take 3', strokes.slice(6, 9))).toMatch(
      /^1 of the 3 strokes of "take 3" is /,
    )
    expect(leftOutSaid('take 3', strokes.slice(5, 6))).toBe(
      'The only stroke of "take 3" is left out: it is over too soon (at 5.5 s).',
    )
    // One note was read there, so nobody can say that it is several.
    expect(leftOutSaid('take 3', strokesOf('bb.'))).toBe(
      '2 of the 3 strokes of "take 3" are left out: in 2 something else sounds with their note (at 0.5, 1.5 s).',
    )
    expect(leftOutSaid('take 3', strokesOf('b.'))).toMatch(
      / is left out: in one something else sounds with its note \(at 0\.5 s\)\.$/,
    )
    expect(leftOutSaid('take 3', strokesOf('b'))).toMatch(
      / is left out: in it something else sounds with its note \(at 0\.5 s\)\.$/,
    )
  })
})
