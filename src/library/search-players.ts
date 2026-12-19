// How many play in a sound. It is asked for as a "section" or a "solo", and most names say
// nothing of it: what says so comes first, then what may be either, and what says the
// other last.

import { PLAYERS, playersIn } from './same-words'
import { type Card, calling } from './search-card'
import { AROUND, SAME } from './search-same'
import { WEIGHT, type Wish } from './search-wish'
import { meaningOf } from './words'

/** What says nothing of it may be either, and is worth less than half as much as what says it. */
const NOT_SAID = 0.4
/** An instrument with a name of its own is one alone before it is many. */
const ONE_OF_THEM = 0.2

/** Whether an entry is called by the name of one instrument: a cello, and not strings. */
const isOneInstrument = ({ said, entry }: Card): boolean =>
  said.some((word) => {
    const { family, tag, weight = 1 } = meaningOf(word) ?? {}
    return family === entry.family.value && tag !== undefined && weight === 1
  })

/** That many play at once, or one alone. What says the other is none of it. */
export function playersWish(word: string): Wish {
  const which = playersIn(word) ?? 'many'
  const [its, others] = [PLAYERS[which], PLAYERS[which === 'many' ? 'one' : 'many']]
  const called = calling(word)
  return {
    ...{ weight: WEIGHT.kind, word, over: NOT_SAID, isApart: true },
    grade: (card) => {
      if (called(card) !== null) return 1
      if (card.said.some((each) => its.has(each))) return SAME
      if (card.said.some((each) => others.has(each))) return 0
      if (card.around.some((each) => its.has(each))) return SAME * AROUND
      return which === 'many' && isOneInstrument(card) ? ONE_OF_THEM : NOT_SAID
    },
    called: (card) =>
      called(card) !== null || [...card.said, ...card.around].some((each) => its.has(each))
        ? 'so'
        : null,
    why: (card) => called(card) ?? '',
  }
}

/** The words of a request that say how many are to play. The name of a family can hold one: "string section". */
export const playersAsked = (words: readonly string[]): readonly string[] =>
  words.filter((word) => playersIn(word) !== undefined && !isOther(word))

/** What says that and more: an orchestra is of the strings, and a single hit is one that is struck once. */
const isOther = (word: string): boolean =>
  ['single', 'alone', 'sec', 'group', 'band', 'stacked'].includes(word) ||
  meaningOf(word)?.family !== undefined
