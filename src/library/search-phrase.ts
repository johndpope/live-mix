// What a name of two words says by each of them, what says both in one, and what is called by
// another name for the same thing. The table of words files a "reverse cymbal" with what builds
// up, and a car horn with the effects, since that is what they are for. But whoever keeps them
// puts the one with the cymbals and calls it reversed, and the other with the brass. Both are
// what was asked for. And a maker of kits writes the first as "revcrash". A double bass stands
// with the basses, and a contrabass, which is the same, with the strings.

import { sameAs } from './same-words'
import { type Card, calling } from './search-card'
import { isThingOf, saysWhich } from './search-words'
import { SOUND_FAMILIES, type SoundFamily } from './types'
import { meaningOf } from './words'

/**
 * Reads whether an entry is what a phrase is the name of by each word of it: of the family that
 * the last one names, and called by all others or by what says the same. Undefined where the
 * last word names no other family than the phrase does.
 */
export function byEachWord(
  phrase: string,
  family: SoundFamily,
): ((card: Card) => boolean) | undefined {
  const words = phrase.split(' ')
  const last = meaningOf(words.pop() ?? '')?.family
  // The wind of a "wood wind" is no wind that blows.
  if (words.length === 0 || last === undefined || last === family || last === 'ambience') {
    return undefined
  }
  const others = words.map((word) => calling(word, ...sameAs(word).same))
  return (card) =>
    card.entry.family.value === last && others.every((isCalled) => isCalled(card) !== null)
}

/** Reads whether one word of an entry says all of a phrase, as the table of words has both. */
export function inOneWord(
  phrase: string,
  isMeant: (word: string) => boolean = () => true,
): (card: Card) => boolean {
  const { family, tag } = meaningOf(phrase) ?? {}
  if (!phrase.includes(' ') || family === undefined || tag === undefined) return () => false
  const known = new Map<string, boolean>()
  const isIt = (word: string): boolean => {
    let is = known.get(word)
    if (is === undefined) {
      const its = meaningOf(word)
      known.set(word, (is = its?.family === family && its.tag === tag && isMeant(word)))
    }
    return is
  }
  return ({ said }) => said.some(isIt)
}

/** The least letters that a name of a thing has at the end of another word. */
const LEAST = 3

/**
 * Reads whether an entry says one word of a phrase in a longer one that says all of it: the cymbal
 * of a reverse cymbal in "revcrash". What is only called "reverse" may be anything.
 */
export function inPartOf(phrase: string, part: string): (card: Card) => boolean {
  const family = meaningOf(part)?.family
  if (family === undefined) return () => false
  return inOneWord(phrase, (word) => {
    for (let at = 1; at <= word.length - LEAST; at += 1) {
      if (meaningOf(word.slice(at))?.family === family) return true
    }
    return false
  })
}

/**
 * Reads whether an entry is called by another name for a thing, and is filed where that name has
 * it, which is not where this one has. What nobody knows, or was only heard, is what it is called.
 */
export function byOtherName(
  word: string,
  family: SoundFamily,
): ((card: Card) => boolean) | undefined {
  const names = sameAs(word).same.flatMap((name) => {
    const its = meaningOf(name)?.family
    const isNear = its !== undefined && SOUND_FAMILIES[its] === SOUND_FAMILIES[family]
    return its === family || (its !== undefined && !isNear)
      ? []
      : [{ its, isCalled: calling(name) }]
  })
  if (names.length === 0) return undefined
  return (card) => {
    const { value, from } = card.entry.family
    const isOpen = value === 'unknown' || from === 'sound'
    return names.some(({ its, isCalled }) => (its === value || isOpen) && isCalled(card) !== null)
  }
}

/** The last word of a name of several, which says what the thing is, but not which: a horn, of a french horn. */
export const lastOf = (name: string): string | undefined =>
  name.includes(' ') ? name.slice(name.lastIndexOf(' ') + 1) : undefined

/**
 * Reads whether an entry is called by the last word of a name, is of the same family, and says
 * nothing of which it is. A bass that is made with a synth is no double bass, and says so.
 */
export function byLastWord(name: string, family: SoundFamily): (card: Card) => boolean {
  const last = lastOf(name)
  if (last === undefined) return () => false
  const isCalled = calling(last)
  const own = meaningOf(last)?.tag
  const isAnother = (tag: string): boolean =>
    tag !== last && tag !== own && tag !== family && (isThingOf(family, tag) || saysWhich(tag))
  return (card) =>
    card.entry.family.value === family &&
    isCalled(card) !== null &&
    !card.entry.tags.some(isAnother)
}
