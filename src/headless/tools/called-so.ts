// What is called by a word that was asked for, where nothing that is to be told of is. Of a
// thousand sounds of a synth the first are those that measure as plucked ones do, and the seven
// that are called plucked stand behind them. Whoever is told of the first alone takes it that
// there is no other, so the best of those seven takes the place of the last. And so does the
// best arpeggio of a synth where all others are those of a cello.

import { type SearchHit, type SearchResult } from '../../library/search'
import { VERY } from './spread'

/**
 * By no more than this may what comes in be less the thing itself than all that is told of. So
 * much less is one that is filed with some doubt.
 */
const LESS = 0.15

/**
 * What is told of, with the best that is called by each word that nothing of it is called by, and
 * the best of the family that was asked for where nothing of it is of that. `good` is all that
 * could be told of, the best first, and no more than `limit` are told.
 */
export function withCalled(
  told: readonly SearchHit[],
  good: readonly SearchHit[],
  { asked: { thing, words }, lacks }: Pick<SearchResult, 'asked' | 'lacks'>,
  limit: number,
): readonly SearchHit[] {
  // Where nothing in the library is called so, that is said, and nothing need be looked for.
  const asked = lacks.thing === undefined ? [thing, ...words] : []
  const isOpen = (word: string | undefined): word is string =>
    word !== undefined &&
    !lacks.words.includes(word) &&
    !told.some(({ called }) => called.includes(word))
  const open = new Set(told.length === 0 ? [] : asked.filter(isOpen))
  // A loop of a whole kit with an open hat in it is no open hat. And what is called house and
  // goes round at another tempo than all that is told of goes into no piece at that.
  const least = Math.min(...told.map(({ meets }) => meets)) - LESS
  const needed = told.reduce((bits, { goes }) => bits & goes, -1)
  const those: SearchHit[] = []
  let isOther = told.length > 0 && !told.some(({ isOfFamily }) => isOfFamily)
  for (const hit of good) {
    if (open.size === 0 && !isOther) break
    if (hit.meets < least || (needed & ~hit.goes) !== 0) continue
    const its = hit.says.filter((word) => open.has(word))
    const isIt = isOther && hit.isOfFamily && hit.meets >= VERY
    if (its.length === 0 && !isIt) continue
    those.push(hit)
    for (const word of its) open.delete(word)
    if (isIt) isOther = false
  }
  if (those.length === 0) return told
  const kept = [...told]
  // The last goes that is not the only one to be called by another word. The first always stays.
  const isNeeded = (hit: SearchHit): boolean =>
    hit === kept[0] ||
    hit.called.some((word) => !kept.some((one) => one !== hit && one.called.includes(word)))
  while (kept.length + those.length > limit) {
    const at = kept.map(isNeeded).lastIndexOf(false)
    if (at < 0) break
    kept.splice(at, 1)
  }
  // Each stands before what fits less well than it does.
  for (const hit of those) {
    const at = kept.findIndex(({ score }) => score < hit.score)
    kept.splice(at < 0 ? kept.length : at, 0, hit)
  }
  return kept.slice(0, limit)
}
