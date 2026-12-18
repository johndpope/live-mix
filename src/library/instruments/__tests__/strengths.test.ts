// Which recording of a key answers to which strokes, where somebody said so of
// some of them: every stroke has one, and no stroke has two that nobody meant.

import { describe, expect, it } from 'vitest'

import { type Take } from '../own'
import { withStrengths } from '../strengths'

const take = (name: string, strength?: readonly [number, number]): Take => ({
  ...{ sound: `lib:${name.padEnd(12, 'a')}`, name },
  ...(strength && { strength }),
})

/** Which strokes each of them is for, by its name. */
const those = (takes: readonly Take[]) => {
  const its = withStrengths(takes)
  return 'wrong' in its ? its.wrong : its.takes.map(({ name, strength }) => [name, strength])
}

describe('the strokes that a recording is for', () => {
  it('are left as they are where nobody said anything of them', () => {
    const takes = [take('one'), take('two')]
    expect(withStrengths(takes)).toEqual({ takes })
  })

  it('are those that are left, for one of which nothing is said', () => {
    expect(those([take('soft'), take('hard', [90, 127])])).toEqual([
      ['soft', [1, 89]],
      ['hard', [90, 127]],
    ])
    // Two that are for the same ones are played in turn.
    expect(those([take('a', [1, 60]), take('b'), take('c', [1, 60]), take('d')])).toEqual([
      ['a', [1, 60]],
      ['b', [61, 127]],
      ['c', [1, 60]],
      ['d', [61, 127]],
    ])
  })

  it('go on to the next ones where none is for these, and that is told', () => {
    const its = withStrengths([take('soft', [20, 59]), take('hard', [90, 120])])
    expect(its).toEqual({
      takes: [take('soft', [1, 89]), take('hard', [90, 127])],
      said: 'Nothing was given for strokes of 1 to 19, 60 to 89 and 121 to 127, so these are played for more of them: "soft" for 1 to 89, "hard" for 90 to 127.',
    })
  })

  it('are all there are where nothing else is on the key', () => {
    const its = withStrengths([take('soft', [1, 60])])
    // All of them is what one is for that says nothing.
    expect(its).toMatchObject({ takes: [take('soft')] })
    expect('takes' in its && its.takes[0].strength).toBeUndefined()
    expect(its).toHaveProperty('said')
    expect(withStrengths([take('all', [1, 127])])).toEqual({ takes: [take('all')] })
  })

  it('are all there are for several that are for the same ones, which keeps them in turn', () => {
    const all = [take('soft', [1, 127]), take('hard', [1, 127])]
    // Without a word a soft one and a hard one are told apart by their level.
    expect(withStrengths(all)).toEqual({ takes: all })
    expect(withStrengths([take('soft', [1, 60]), take('hard', [1, 60])])).toEqual({
      takes: all,
      said: 'Nothing was given for strokes of 61 to 127, so "soft" and "hard" are played for all of them.',
    })
  })

  it('are not those of another one', () => {
    expect(those([take('soft', [1, 90]), take('hard', [80, 127])])).toBe(
      '"soft" is for strokes of 1 to 90 and "hard" for 80 to 127, so 80 to 90 are for both. Those that are for the same strokes are taken in turn, and others have strokes of their own',
    )
  })

  it('are asked for where some are left in two places, or none', () => {
    expect(those([take('middle', [40, 80]), take('other')])).toBe(
      'strokes of 1 to 39 and 81 to 127 are left for "other". Say which of them it is for: "strength":[1,39] or "strength":[81,127]',
    )
    expect(those([take('all', [1, 127]), take('other')])).toBe(
      'no strokes are left for "other", since the others are for all from 1 to 127',
    )
  })
})
