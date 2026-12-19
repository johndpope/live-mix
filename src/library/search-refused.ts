// What a request says is not wanted: "no hats", or "without strings". What says that it has
// none comes first, and what is one itself is left out.

import { type Card, calling, stems } from './search-card'
import { isOfFolder, WEIGHT, type Wish } from './search-wish'
import { SOUND_FAMILIES } from './types'
import { meaningOf } from './words'

const NO = 'no '
/** Whether a word of a request says what is not wanted, as "no hats" does. */
export const isRefusal = (word: string): boolean => word.startsWith(NO)

/**
 * What is not wanted. What says that it has none comes first. What says nothing of it may have
 * it all the same, and is refused only where it is one itself or is named with one.
 */
export function refusalWish(word: string): Wish {
  const refused = word.slice(NO.length)
  const { family, group, tag } = meaningOf(refused) ?? {}
  const [isFree, has, asked] = [calling(word), calling(refused), stems([refused])]
  const isOne = ({ entry }: Card): boolean =>
    entry.family.value === family || SOUND_FAMILIES[entry.family.value] === group
  // A pack of future bass has drums as well: a folder is believed of what can be one.
  const mayBeOne = (card: Card): boolean => (family ?? group) === undefined || isOne(card)
  const isNamed = (card: Card): boolean =>
    has(card) !== null && (!isOfFolder(card, asked) || mayBeOne(card))
  return {
    ...{ weight: WEIGHT.kind, word, of: 'order' },
    grade: (card) => (isFree(card) === null ? 0 : 1),
    // The word for a trumpet says that it is brass, and does not refuse all of that.
    refuses: (card) => (tag === undefined && isOne(card)) || isNamed(card),
    why: (card) => isFree(card) ?? '',
  }
}
