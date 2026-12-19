// What is said of the strokes of a recording that no instrument was made of.

import { describe, expect, it } from 'vitest'

import { farOffSaid, leftOutSaid } from '../left-out'
import { type FoundStroke, type LeftOut } from '../strokes'

describe('what was left of a recording that somebody played', () => {
  it('is told by its reasons, the most frequent first, with where it lies', () => {
    const whys = new Map<string, LeftOut>([
      ['r', 'rung'],
      ['s', 'short'],
      ['m', 'more'],
      ['b', 'beside'],
      ['l', 'slides'],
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
    expect(leftOutSaid('take 3', strokesOf('lsl.'))).toBe(
      '3 of the 4 strokes of "take 3" are left out: 2 slide into their notes (at 0.5, 2.5 s), 1 is over too soon (at 1.5 s).',
    )
    expect(leftOutSaid('take 3', strokesOf('l'))).toMatch(/: it slides into its note \(at 0\.5 s\)/)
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

describe('the notes somebody played that no key is near to', () => {
  const left = (key: number, i: number): FoundStroke => ({ atSec: i, left: 'rung', read: [key] })
  // From C3, G3 and C5 they are 8, 5, 3 and 12 half steps away, and in a chord 2 and 8.
  const chord: FoundStroke = { atSec: 6, left: 'several', read: [50, 64] }
  const strokes = [...[40, 43, 52, 84].map(left), chord]
  const keys = [48, 55, 72]

  it('are named, each once, from five half steps away, below the keys, above them and between them', () => {
    expect(farOffSaid('take 3', [...strokes, ...strokes], keys)).toBe(
      'E2, G2, E4 and C6 are played in "take 3" too, 5 half steps or more away from every key, and none of their strokes could be taken. Struck by itself in another recording, each would be a key.',
    )
    expect(farOffSaid('take 3', [40, 40, 40].map(left), [48])).toBe(
      'E2 is played in "take 3" too, 5 half steps or more away from every key, and none of its strokes could be taken. Struck by itself in another recording, it would be a key.',
    )
  })

  it('are none that were read once: somebody who speaks, or a knock, is read as some note as well', () => {
    expect(farOffSaid('take 3', strokes, keys)).toBeUndefined()
    expect(farOffSaid('take 3', [chord, left(41, 7), left(64, 8)], keys)).toMatch(/^E4 is played /)
  })

  it('are none where every note has a key near it, or where nobody read which note it was', () => {
    const near = [44, 52, 59].map(left)
    const unread: FoundStroke = { atSec: 3, left: 'several' }
    expect(farOffSaid('take 3', [...near, ...near, unread, unread], [48, 55])).toBeUndefined()
  })
})
