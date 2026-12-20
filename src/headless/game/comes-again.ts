// After how long all of some music comes again. A game plays its phrases in the order of the
// form, round and round. Where the form says one row of sections over and over, as A B A B
// does, that is so once the row is over: all that comes after it was there before.

import { type BankPhrase } from '../../game/types'
import { rounded } from '../report/say'

/** One row of the sections: what is played until all of it comes again. */
export function rowOf<T extends Pick<BankPhrase, 'section'>>(phrases: readonly T[]): T[] {
  const isRow = (count: number): boolean =>
    phrases.length % count === 0 &&
    phrases.every(({ section }, i) => section === phrases[i % count].section)
  return phrases.slice(0, phrases.findIndex((_, i) => isRow(i + 1)) + 1)
}

/**
 * The seconds until then. They are to the hundredth, as a report keeps them, so that a bake
 * and a rehearsal of it say the same second.
 */
export const comesAgainAfter = (
  phrases: readonly Pick<BankPhrase, 'section' | 'seconds'>[],
): number =>
  rounded(
    rowOf(phrases).reduce((sum, { seconds }) => sum + seconds, 0),
    2,
  )
