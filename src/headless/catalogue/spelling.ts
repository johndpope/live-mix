// A word that is written wrong, set right: the nearest of those that the tables
// have and that something in the list is called by. It is asked for only where
// nothing has the word as it is, and most of such words are written right: the
// bank has no planet, and who asks for one means no plane.

import { editDistance } from '../names'
import { type Listing } from './listing'
import { saysNothing, sensesOf, wordsKnown } from './thesaurus'

/** A word without what people get wrong in it: which vowel it is, what is there twice, and where an h goes. */
const bones = (word: string): string =>
  word[0] +
  word
    .slice(1)
    .replace(/ph/g, 'f')
    .replace(/(.)\1+/g, '$1')
    .replace(/[aeiouyh]/g, '')

const sorted = (word: string): string => [...word].sort().join('')

/**
 * The word that another was meant to be, and whether that is doubted, or
 * nothing where none is near. One letter may be wrong, two in a long word, and
 * never the first, which nobody mistakes: "cobbles" is no wobble.
 */
export function setRight(word: string, listing: Listing): { word?: string; doubted?: boolean } {
  const most = word.length < 4 ? 0 : word.length < 8 ? 1 : 2
  let nearest: { word: string; apart: number; alike: boolean } | undefined
  let least = Infinity
  for (const words of [wordsKnown(), listing.names()]) {
    for (const other of words) {
      if (!other.startsWith(word[0]) || Math.abs(other.length - word.length) > most) continue
      const apart = editDistance(word, other)
      if (apart > most) continue
      const alike = bones(word) === bones(other)
      const cost = alike ? apart - 0.5 : apart
      if (cost < least) [nearest, least] = [{ word: other, apart, alike }, cost]
    }
  }
  if (!nearest) return {}
  const sure =
    // Two letters stand the wrong way round.
    (nearest.apart === 1 && sorted(word) === sorted(nearest.word)) ||
    // It is a word that people ask for, with a slip that they make.
    (nearest.alike && word.length >= 5 && sensesOf([nearest.word]) !== undefined) ||
    (nearest.apart === 1 && word.length >= 8)
  if (sure) return { word: nearest.word }
  // Taken for a word that says nothing, it would be dropped, and nobody told.
  return saysNothing(nearest.word) ? {} : { word: nearest.word, doubted: true }
}
