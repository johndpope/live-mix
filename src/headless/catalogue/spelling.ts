// A word that is written wrong, set right: the nearest of those that the tables
// have and that something in the list is called by. It is asked for only where
// nothing has the word as it is, and most of such words are written right: the
// bank has no planet, and who asks for one means no plane. The same for a whole
// name, which is looked at as one: a "west-cost" costs nothing.

import { editDistance, plainName } from '../names'
import { type Listing } from './listing'
import { plainWords, stemOf } from './stems'
import { isWord, saysNothing, sensesOf, wordsKnown } from './thesaurus'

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

/** A name that a text was meant to be. */
export interface Meant {
  /** As names are compared. */
  readonly name: string
  /** Whether the text may as well be a word of its own, that nothing has. */
  readonly isDoubted: boolean
}

/** A shorter text is a letter from too many words to be sure of. */
const SURE = 8
/** One of so many letters is, where the slip is one that people make. */
const SURE_ALIKE = 5
/** From this length on, two letters of a name can be wrong. */
const LONG = 10
/** And two of one word, where that is as long as this. */
const LONG_WORD = 8

const numbers = (name: string): string => name.replace(/\D/g, '')

/** Written as an id is: words with a dash between them, and no space. */
const AS_ID = /^[^\s-]+(?:-[^\s-]+)+$/

/** Whether something that sounds is asked for by a word. */
const sounds = (word: string): boolean =>
  sensesOf([word])?.some(({ of }) => of === 'thing') === true

/**
 * Whether what is written as an id is one with a letter wrong, though all of its
 * words are words. Of two words the wrong one must be nothing that sounds: a
 * "metal-bass" is no "metal-bars", which nobody would have asked for by a bass.
 */
function isIdOf(asked: string, id: string): boolean {
  const [words, its] = [asked, id].map((each) => each.split('-'))
  if (words.length !== its.length) return false
  const at = words.findIndex((word, n) => word !== its[n])
  return words.length > 2 || stemOf(words[at]) === stemOf(its[at]) || !sounds(words[at])
}

/**
 * The names that a text was meant to be, the nearest first: a letter of it is
 * wrong, left out or put in, or two stand the wrong way round. That is in a word
 * that nobody asks by and that is in no name: a "dub bass" is no sub bass, and a
 * grey seal no "Grey sea". None where something has all of its words. Only what is
 * written with a dash, as an id is, can be an id whatever its words are.
 */
export function namesMeant(text: string, listing: Listing): readonly Meant[] {
  const asked = plainName(text)
  const words = plainWords(text)
  const wrong = words.filter((word) => !isWord(word) && !listing.names().has(word))
  const isRight = wrong.length === 0 || listing.matches(words.map(stemOf)).size > 0
  const written = text.trim().toLowerCase()
  // What is a name as it stands has no slip in it.
  const canBeId = AS_ID.test(written) && listing.calledBy(text).length === 0
  if (asked.length < 4 || (isRight && !canBeId)) return []
  const letters = isRight
    ? 1
    : wrong.reduce((sum, word) => sum + (word.length < LONG_WORD ? 1 : 2), 0)
  const isMeant = (name: string): boolean =>
    !isRight ||
    listing.calledBy(name).some((index) => {
      const { id } = listing.entries[index]
      return plainName(id) === name && isIdOf(written, id)
    })
  const its = sorted(asked)
  const near: (Meant & { readonly cost: number })[] = []
  for (const name of listing.whole()) {
    const most = Math.max(name.length, asked.length) < LONG ? 1 : Math.min(letters, 2)
    if (Math.abs(name.length - asked.length) > most) continue
    const isSwapped = name.length === asked.length && sorted(name) === its
    if (!name.startsWith(asked[0]) && !isSwapped) continue
    const apart = editDistance(asked, name)
    if (apart > most) continue
    // A number tells one of many from the next.
    if (numbers(name) !== numbers(asked) || !isMeant(name)) continue
    const isAlike = bones(asked) === bones(name)
    const isDoubted = !isSwapped && asked.length < (isAlike ? SURE_ALIKE : SURE)
    near.push({ name, isDoubted, cost: isSwapped || isAlike ? apart - 0.5 : apart })
  }
  return near.sort((a, b) => a.cost - b.cost)
}
