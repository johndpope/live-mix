// How well an entry says in other words what a request does: a "pizz" for what was asked
// for as plucked, and a city for a street. The words are in ./same-words.ts.

import { againstOf, sameAs } from './same-words'
import { type Card, calling, stems } from './search-card'
import { type SoundGroup } from './types'

/**
 * What says the same in other words counts a little less than the word itself: it comes right
 * after that, and still goes for what was asked for.
 */
export const SAME = 0.9
/** What is near to it is told, and never goes for it: this is under what counts as the very thing. */
export const NEAR = 0.6
/**
 * What a folder is called is said of all that lies in it, and is a little less sure. The title of
 * a pack is so often a word of something else that what is only near to it says nothing.
 */
export const AROUND = 0.9

/** One phrase of the table: what it is worth, and the whole of it where it is more than one word. */
interface Phrase {
  readonly worth: number
  readonly whole: string | null
}

/** How an entry says a word in other words. */
export interface OtherWords {
  /** How well, 0 to 1. 0 where it says nothing like it. */
  readonly grade: (card: Card) => number
  /** The words that it says it by. */
  readonly called: (card: Card) => string | null
}

const NO_OTHER: OtherWords = { grade: () => 0, called: () => null }

interface Beside {
  /** The group of the thing that the word is said of. */
  readonly group?: SoundGroup
  /** The stems of all words of the request. What it says by a word of its own is no other word for this one. */
  readonly asked?: ReadonlySet<string>
  /** What it is worth to say the same, and what is only near to it, where that is less than usual. */
  readonly same?: number
  readonly near?: number
}

/** Reads what else a word of a request is called. */
export function inOtherWords(
  word: string,
  { group, asked, same: isSame = SAME, near: isNear = NEAR }: Beside = {},
): OtherWords {
  const found = sameAs(word, group)
  const isAnother = (phrase: string) => !asked?.has(stems([phrase]).trim())
  const [same, near] = [found.same.filter(isAnother), found.near.filter(isAnother)]
  if (same.length + near.length === 0) return NO_OTHER
  // By the first word of each, since most entries have none of them.
  const phrases = new Map<string, Phrase[]>()
  const add = (worth: number) => (phrase: string) => {
    const whole = stems([phrase])
    const words = whole.trim().split(' ')
    const known = phrases.get(words[0]) ?? []
    known.push({ worth, whole: words.length > 1 ? whole : null })
    phrases.set(words[0], known)
  }
  same.forEach(add(isSame))
  near.forEach(add(isNear))
  const best = (words: readonly string[], text: string, other: string, least = 0): number => {
    let most = least
    for (const each of words) {
      const its = phrases.get(each)
      if (!its) continue
      for (const { worth, whole } of its) {
        if (worth <= most) continue
        if (whole === null || text.includes(whole) || other.includes(whole)) most = worth
      }
    }
    return most > least ? most : 0
  }
  // Thousands of sounds lie in the same folders, and those are read once.
  const known = new Map<string, number>()
  const inFolders = ({ around, folders }: Card): number => {
    let worth = known.get(folders)
    if (worth === undefined) {
      worth = AROUND * best(around, folders, '', isNear)
      known.set(folders, worth)
    }
    return worth
  }
  return {
    grade: (card) => Math.max(best(card.said, card.name, card.tags), inFolders(card)),
    called: calling(...same, ...near),
  }
}

/** Whether a request says by another of its words what this one says as well: "hey" beside "shout". */
export function isSaidTwice(
  word: string,
  { group, asked }: Pick<Beside, 'group' | 'asked'>,
): boolean {
  return sameAs(word, group).same.some((phrase) => asked?.has(stems([phrase]).trim()))
}

/** Whether an entry says the opposite of a word, or null where nothing is the opposite of that. */
export function sayingAgainst(word: string): ((card: Card) => boolean) | null {
  const against = againstOf(word)
  return against.size === 0 ? null : ({ said }) => said.some((each) => against.has(each))
}
