// Whether something goes on or is struck once, where that was asked for. A loop is no better for
// being one where it is of another thing, so this wish counts how much an entry is the thing as
// well. The other wishes are in ./search-wish.ts.

import { type Card, stems } from './search-card'
import { CALLED_AFTER, NOT_MET, trust, WEIGHT, type Wish } from './search-wish'
import { type SoundFamily } from './types'

/** What a phrase that was played through once is worth where something that goes on is asked for. */
const PLAYED_THROUGH = 0.7
/** And what an instrument is, on which that can be played. */
const PLAYABLE = 0.5
/** How much of the thing asked for a single hat is where a loop of them is wanted: it goes for one, and is none. */
export const OTHERWISE = 0.68
/** What is struck so often among the licks of a folder is one, and not one chord of it. */
const STRIKES = 3

/**
 * What a loop of a trumpet is worth where one of a trombone was asked for: so little that a
 * trombone that is played once comes before it, and enough for it still to go for one.
 */
const OF_ANOTHER = 0.35

/**
 * Whether an entry is one of the instruments that were asked for by a name of their own, where
 * any was. A piano that stands upright is no upright bass, so it has to be the thing as well.
 */
export const isOneOf =
  (instruments: readonly Wish[], thing: Wish | undefined) =>
  (card: Card): boolean =>
    instruments.length === 0 ||
    ((thing?.grade(card) ?? 0) > NOT_MET &&
      instruments.some(({ grade }) => grade(card) > CALLED_AFTER))

/** What is to go on, or to be struck once. */
interface Going {
  /** How much an entry is it. */
  readonly thing: Wish['grade']
  /** Whether it is one of the instruments that were asked for by a name of their own. */
  readonly isOne?: (card: Card) => boolean
  /** The family that it was asked for by. */
  readonly family?: SoundFamily
  /** The words for it that say it is to go on, such as "lick". */
  readonly words?: readonly string[]
}

/**
 * Something that goes on, or that is struck once, of the thing that was asked for: a loop of
 * a shaker is no better for a hat than a single hat is.
 */
export function goingWish(
  goesOn: boolean,
  { thing, isOne = () => true, family, words = [] }: Going,
): Wish {
  // How sure a label is may not outweigh a tempo. That of the family was counted with the thing,
  // and how surely it is called by the name of an instrument with that.
  const isIt = (card: Card): number => {
    const { value, sure } = card.entry.family
    const it = value === family ? Math.min(1, thing(card) / trust(sure)) : thing(card)
    return isOne(card) ? it : OF_ANOTHER * it
  }
  const asked = words.map((word) => stems([word]))
  // A lick is that also where its file says that it is played once, and is as short as one chord.
  const isCalled = ({ name, folders, heard }: Card): boolean => {
    const isOften = (heard?.onsetsSec.length ?? 0) >= STRIKES
    return asked.some((word) => name.includes(word) || (isOften && folders.includes(word)))
  }
  return {
    ...{ weight: WEIGHT.thing, goesOn },
    grade: (card) => {
      const { entry, goes } = card
      if (entry.type === 'instrument') return (goesOn ? PLAYABLE : 1) * isIt(card)
      // That it goes on counts in full, and how sure that is by a half.
      if (entry.loop.value === goesOn) return ((1 + trust(entry.loop.sure)) / 2) * isIt(card)
      return goes === 'on' || isCalled(card) ? PLAYED_THROUGH * isIt(card) : 0
    },
    why: ({ entry, goes }) => {
      if (entry.type === 'instrument') return ''
      if (goes === 'on') return 'goes on for a while'
      // That it is called so is said with the word.
      if (entry.loop.value !== goesOn) return ''
      return goesOn ? 'a loop' : 'a one-shot'
    },
  }
}
