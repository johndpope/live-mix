// After how long nothing new comes in some music. A game plays its phrases in the order of the
// form, round and round. Once each of its sections was heard, all that comes after it was there
// before, in whatever order the form has it: as A B A B is over after A B, so is A B A A B B A B.
// That moment comes late where the last new section does, and what is heard until then can be the
// same few seconds again and again. So how much there is of the music is asked beside it.

import { type BankPhrase } from '../../game/types'
import { rounded } from '../report/say'

type Named = Pick<BankPhrase, 'section'>

/** All that is played until the last section that is new is over. A longer round begins like that. */
export function firstRound<T extends Named>(phrases: readonly T[]): T[] {
  const names = phrases.map(({ section }) => section)
  const last = Math.max(-1, ...names.map((name) => names.indexOf(name)))
  return phrases.slice(0, last + 1)
}

/**
 * The seconds that this lasts. They are to the hundredth, as a report keeps them, so that a
 * bake and a rehearsal of it say the same second.
 */
export function comesAgainAfter(
  phrases: readonly Pick<BankPhrase, 'section' | 'seconds'>[],
): number {
  return rounded(
    firstRound(phrases).reduce((sum, { seconds }) => sum + seconds, 0),
    2,
  )
}

/** The seconds that its different sections last, each of them once, to the hundredth as well. */
export function lastsOnce(phrases: readonly Pick<BankPhrase, 'section' | 'seconds'>[]): number {
  const each = new Map(phrases.map(({ section, seconds }) => [section, seconds]))
  return rounded(
    [...each.values()].reduce((sum, seconds) => sum + seconds, 0),
    2,
  )
}
