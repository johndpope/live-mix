// Which strokes of a take an instrument is made of. What was measured of each is
// plain data here, so no sound is needed.

import { describe, expect, it } from 'vitest'

import { chosen } from '../chosen'
import { type FoundStroke } from '../strokes'
import { heard, RATE } from './made-strokes'

interface Played {
  readonly key: number
  /** How long it rings, in seconds, and when a hand stopped it. */
  readonly rings?: number
  readonly stopped?: number
  /** How loud what rang before is in it, and what was struck with it, in dB, and how many cents it begins off its note. */
  readonly rest?: number
  readonly beside?: number
  readonly off?: number
  /** Whether it was cut while it sounded, and whether it sounded then as one that is held does. */
  readonly cut?: boolean
  readonly held?: boolean
  readonly db?: number
  /** Whether its note is struck again and again in it. */
  readonly rolled?: boolean
}

/** A stroke for each, a second apart. */
const strokesOf = (played: readonly Played[]): FoundStroke[] =>
  played.map((one, atSec) => {
    const { key, rings = 2, stopped, rest = -40, beside = -90, off } = one
    const { cut = false, held, db = -20, rolled } = one
    const all = Math.max(rest, beside)
    const from = atSec * RATE
    const at = from + (stopped ?? 0) * RATE
    const { stroke } = heard(String(atSec), {
      ...{ from, to: from + RATE, ringsSec: rings, note: { value: key, sure: 0.9 }, db },
      ...(stopped !== undefined && { letGo: { at, goneAt: at + 0.1 * RATE, ringsOn: true } }),
      ...(cut && { ringsOn: false, held }),
    })
    if (!stroke) throw new Error('no stroke was made')
    return {
      atSec,
      kept: {
        ...{ key, isSure: true, isBare: false, stroke, rung: all > -15 },
        rest: { before: rest, beside, all },
        ...(off !== undefined && { startsOff: off }),
        ...(rolled && { isRolled: true as const }),
      },
    }
  })

/** The key of each that is taken, or why it is not. */
const takenOf = (played: readonly Played[], ending = {}): (number | string)[] =>
  chosen(strokesOf(played), RATE, ending).map(({ kept, left }) => left ?? kept?.key ?? '')

describe('a stroke that a hand stopped soon after it was struck', () => {
  it('gives way to one of its key that rings, and to a longer one where none does', () => {
    expect(takenOf([{ key: 60, stopped: 0.2 }, { key: 60 }])).toEqual(['short', 60])
    expect(
      takenOf([
        { key: 60, stopped: 0.15 },
        { key: 60, stopped: 0.35 },
      ]),
    ).toEqual(['short', 60])
  })

  it('leaves its key to one that rings a half step or two away, and stays where that is further', () => {
    const over = { key: 60, stopped: 0.2, rings: 0.3 }
    for (const beside of [58, 59, 61, 62]) {
      expect(takenOf([over, { key: beside }])).toEqual(['short', beside])
    }
    expect(takenOf([{ key: 57 }, over, { key: 63 }])).toEqual([57, 60, 63])
    // One that is no better cannot stand in for it: in a take of short notes all of them stay.
    expect(takenOf([over, { ...over, key: 61 }])).toEqual([60, 61])
    expect(takenOf([over, { key: 61, rings: 0.45 }])).toEqual([60, 61])
  })

  it('keeps its key where it is heard for longer than that: the room rings on after it', () => {
    expect(takenOf([{ key: 60, stopped: 0.2, rings: 0.5 }, { key: 61 }])).toEqual([60, 61])
  })
})

describe('a stroke that was left out', () => {
  it('stays so where one of the same second is kept', () => {
    const [kept] = strokesOf([{ key: 60 }])
    const both: readonly FoundStroke[] = [{ atSec: kept.atSec, left: 'several' }, kept]
    expect(chosen(both, RATE).map((one) => one.left ?? one.kept?.key)).toEqual(['several', 60])
  })
})

describe('a stroke in which its note is struck again and again', () => {
  const roll = { key: 60, rings: 3, rolled: true }

  it('gives way to one that is struck once, though that is far shorter, and stays where none is', () => {
    expect(takenOf([roll, { key: 60, rings: 0.9 }])).toEqual(['more', 60])
    expect(takenOf([roll])).toEqual([60])
  })
})

describe('a stroke that another note sounds in', () => {
  /** What becomes of a key that another one is so many half steps away from. */
  const besideIt = (its: Omit<Played, 'key'>, away: number, more = {}): string | number =>
    takenOf([
      { key: 60, ...its },
      { key: 60 + away, ...more },
    ])[0]

  it('is as good as any where that is the room it was played in', () => {
    // What a room leaves of the notes before is still there under the next one.
    for (const rest of [-20, -17, -15]) {
      const short = { key: 60, rings: 0.6 }
      expect(takenOf([{ key: 60, rest }, short])).toEqual([60, 'short'])
      expect(besideIt({ rest }, 1)).toBe(60)
    }
  })

  it('gives way to one of its key with less of the room in it that lasts nearly as long', () => {
    const goesTo = (rest: number, rings: number): (string | number)[] =>
      takenOf([
        { key: 60, rest: -16 },
        { key: 60, rest, rings },
      ])
    expect(goesTo(-21, 1.3)).toEqual(['rung', 60])
    expect(goesTo(-21, 1.1)).toEqual([60, 'short'])
    expect(goesTo(-19, 1.3)).toEqual([60, 60])
  })

  it('stays where it is clean itself and the clearer one is a good deal shorter', () => {
    const goesTo = (rest: number, rings: number): string | number =>
      takenOf([
        { key: 60, rings: 0.8, rest },
        { key: 60, rings, rest: -30 },
      ])[0]
    expect(goesTo(-18, 0.5)).toBe(60)
    expect(goesTo(-17, 0.5)).toBe(60)
    expect(goesTo(-16, 0.5)).toBe('rung')
    expect(goesTo(-18, 0.7)).toBe('rung')
  })

  it('gives way to one of its key that is alone, however much longer it seems to be itself', () => {
    for (const rest of [-14, -9]) {
      const short = { key: 60, rings: 0.3 }
      expect(takenOf([{ key: 60, rest }, short])).toEqual(['rung', 60])
    }
  })

  it('leaves its key to one beside it only where what rang before is about as loud as its note', () => {
    expect([1, 2, 3].map((away) => besideIt({ rest: -9 }, away))).toEqual([60, 60, 60])
    expect([3, 4, 5].map((away) => besideIt({ rest: -7 }, away))).toEqual(['rung', 'rung', 60])
    // What a string has of its own beside its tones can look like a note that was struck with it.
    expect(besideIt({ beside: -4 }, 1)).toBe(60)
  })

  it('leaves it to none that is far shorter, or far softer, or is not clean itself', () => {
    const its = { rest: -7, db: -12 }
    expect(besideIt(its, 3, { rings: 1.3, db: -20 })).toBe('rung')
    expect(besideIt(its, 3, { rings: 1.1, db: -20 })).toBe(60)
    // The hum of a room can be taken for a note.
    expect(besideIt(its, 3, { db: -24 })).toBe(60)
    expect(besideIt(its, 3, { rest: -12 })).toBe(60)
    expect(besideIt(its, 3, { off: 40 })).toBe(60)
  })

  it('comes in turn with none: where none is clean the cleanest is all that is taken', () => {
    const taken = (rests: readonly number[]) => takenOf(rests.map((rest) => ({ key: 60, rest })))
    expect(taken([-13, -19])).toEqual(['rung', 60])
    expect(taken([-11, -13, -12])).toEqual(['rung', 60, 'rung'])
    expect(taken([-40, -21, -20])).toEqual([60, 60, 60])
  })
})

describe('a stroke that slides into its note', () => {
  it('gives way to one that does not, of its key or no more than three half steps away', () => {
    expect(takenOf([{ key: 60, off: -49 }, { key: 60 }])).toEqual(['slides', 60])
    expect(takenOf([{ key: 60, off: 30 }, { key: 63 }])).toEqual(['slides', 63])
    expect(takenOf([{ key: 60, off: 30 }, { key: 64 }])).toEqual([60, 64])
    expect(takenOf([{ key: 60, off: -20 }, { key: 61 }])).toEqual([60, 61])
  })

  it('gives way to none that is far shorter', () => {
    const slides = { key: 60, off: 30 }
    expect(takenOf([slides, { key: 60, rings: 0.6 }])).toEqual([60, 'short'])
    expect(takenOf([slides, { key: 61, rings: 0.6 }])).toEqual([60, 61])
  })

  it('is told by what is worse where another note is in it as well', () => {
    const both = { key: 60, off: 30, rest: -7 }
    expect(takenOf([both, { key: 64 }])).toEqual(['rung', 64])
    expect(takenOf([both, { key: 65 }])).toEqual([60, 65])
  })
})

describe('a stroke that was cut while it rang', () => {
  const played = [
    { key: 60, rings: 1.8, cut: true },
    { key: 60, rings: 0.8 },
  ]
  it('is worth less than one that ends by itself, since nobody knows how it goes on', () => {
    expect(takenOf(played)).toEqual(['short', 60])
  })
  it('is as good for as long as it is where it is known to be struck and only seems to be held: it rings on', () => {
    expect(takenOf(played, { isStruck: true })).toEqual(['short', 60])
    const seems = [{ key: 60, rings: 1.8, cut: true, held: true }, played[1]]
    expect(takenOf(seems, { isStruck: true })).toEqual([60, 'short'])
    expect(takenOf(seems)).toEqual(['short', 60])
  })
})

describe('a stroke of a note that is held', () => {
  const turned = [
    { key: 60, rings: 5, cut: true },
    { key: 60, rings: 1.8 },
  ]
  it('goes by how long it is, however it ends: what goes round needs no end', () => {
    expect(takenOf(turned, { isHeld: true })).toEqual([60, 60])
    expect(takenOf(turned)).toEqual(['short', 60])
  })
  it('is over too soon where it is far shorter than the longest', () => {
    expect(
      takenOf(
        [
          { key: 60, rings: 5 },
          { key: 60, rings: 1 },
        ],
        { isHeld: true },
      ),
    ).toEqual([60, 'short'])
  })
  it('is one of the four longest of its key where there are more', () => {
    const all = [2.1, 6, 3, 2.5, 4].map((rings) => ({ key: 60, rings }))
    expect(takenOf(all, { isHeld: true })).toEqual(['more', 60, 60, 60, 60])
    // Of what is struck, those that come first are as good.
    expect(takenOf(all)).toEqual([60, 60, 60, 60, 'more'])
  })
})
