// What a library has nothing of. Whoever is told that there is no harp goes without one, so
// such a word is held against all that is there, also what a field of the query leaves out,
// against every word that says the same or comes near to it, and at last against the letters
// of the names and the folders themselves. To leave the sentence out where it would be true
// costs less than to say it once where it is not.

import { ALSO, LISTED } from './name-pieces'
import { sameAs } from './same-words'
import { type Card, calling } from './search-card'
import { byLastWord, inOneWord, lastOf } from './search-phrase'
import { type Naming, type Wish } from './search-wish'
import { type LibrarySound } from './types'
import { meaningOf, singular, stem } from './words'

/** What nothing in a library is, or is called. */
export interface Lacks {
  /** What is asked for, by its word, where nothing is that and nothing is called so. */
  readonly thing?: string
  /**
   * The last word of its name, in its place where something is called by that alone and does not
   * tell which it is: the horn that may be a french one.
   */
  readonly which?: string
  /** What the words are said of: `piano` for a felt piano. Undefined where the request names no thing. */
  readonly of?: string
  /** Words that nothing which is that is called by, nor by any other that is like them. */
  readonly words: readonly string[]
  /** What was asked for and nothing of that is: a recording that goes round, or one that is played once. */
  readonly going?: 'loop' | 'one-shot'
  /** Of how many sounds nothing tells what they are, where those are many and may be the thing. */
  readonly untold?: { readonly many: number; readonly all: number }
}

/** The words of a request that a sound can be called by. */
export interface AskedWords {
  /** The word for what is asked for. Undefined where no thing is named. */
  readonly thing?: string
  /** What is said of that. */
  readonly words: readonly string[]
}

type Calling = NonNullable<Wish['called']>
interface Word {
  readonly word: string
  readonly called: Calling
  /** Whether its letters are joined to others in what an entry is called. */
  readonly stands: Standing
  /** The place of its wish among the others, and whether one that is graded 0 for that can be called so. */
  readonly at: number
  readonly isApart: boolean
}

/** An entry with what it was graded for each wish, where it was. */
export interface Read {
  readonly card: Card
  readonly grades?: readonly number[]
}

/** What is asked for, and the word that it is wished for by, where that is another. */
type NamedThing = Naming & { readonly wished: string }

/** The words that a request is held against a library by. */
interface Held {
  readonly thing?: NamedThing & Word
  readonly words: readonly Word[]
  /** Whether that is to go round, or to be struck once. Undefined where nobody says. */
  readonly goesOn?: boolean
}

/** Reads out of the wishes of a request which words of it a sound can be called by. */
export function heldBy(wishes: readonly Wish[]): Held {
  const at = wishes.findIndex(({ names, called }) => names !== undefined && called !== undefined)
  const naming = at < 0 ? undefined : wishes[at]
  const words = wishes.flatMap(({ word, called, names, isApart = false }, i): Word[] =>
    word !== undefined && called && !names
      ? [{ word, called, stands: standing(word), at: i, isApart }]
      : [],
  )
  const goesOn = wishes.find((wish) => wish.goesOn !== undefined)?.goesOn
  if (!naming?.names || !naming.called) return { words, goesOn }
  const { names, called: isCalled, of } = naming
  // A reversed cymbal is one only where it is a cymbal too. A hat that is not called closed may be so.
  const its = of === 'kind' ? names.word.split(' ').map(stem) : []
  const isPart = ({ word }: Word): boolean => its.includes(stem(word))
  const parts = words.filter(isPart)
  // A piano that has the word electric behind it is an electric piano as well.
  const each = names.word.split(' ').map((word) => calling(word))
  const hasEach = (card: Card): boolean =>
    each.length > 1 && each.every((has) => has(card) !== null)
  const isWhole = inOneWord(names.word)
  // What is called atmos is an ambience. Of a word for one thing among others the table knows only
  // what is like it: there is no dog where something is called a puppy, for all that is known.
  const isGeneral = names.family === singular(names.word)
  const isSame = isGeneral ? calling(...sameAs(names.word).same) : undefined
  const called: Calling = (card) => {
    const isIt = isCalled(card) === 'so' || hasEach(card)
    const hasParts = isIt && parts.every((part) => part.called(card) === 'so')
    return hasParts || isWhole(card) || (isSame && isSame(card) !== null) ? 'so' : null
  }
  const isApart = naming.isApart === true || each.length > 1
  return {
    thing: {
      ...{ ...names, called, stands: standing(names.word), at, isApart },
      wished: naming.word ?? names.word,
    },
    goesOn,
    words: words.filter((word) => !isPart(word)),
  }
}

export const askedIn = ({ thing, words }: Held): AskedWords => ({
  ...(thing && { thing: thing.word }),
  words: words.map(({ word }) => word),
})

// --- What the letters say ------------------------------------------------------------------------

/** So many letters more has one that is two words. No harp is in a harpoon, and no organ in what is organic. */
const MORE = 4
/** A word of so many letters is found in the middle of one too. There is no cat in "staccato". */
const LONG = 5

type Standing = (card: Card) => 'joined' | 'listed' | null

/** The first word of several, as a pattern. Most names hold none of it, and need not be read for that. */
const firstOf = (word: string): string =>
  word
    .toLowerCase()
    .split(' ')[0]
    .replace(/[^\p{L}\d]/gu, '.')

/**
 * Reads whether the letters of a word stand where an entry has its name from, though it is not
 * called so: joined to one that nobody knows, as the grand of an "aldergrandpiano", or in a
 * folder that lists several things, such as "Whisper and Laugh".
 */
function standing(word: string): Standing {
  const all = word.toLowerCase().split(' ')
  const first = new RegExp(firstOf(word), 'i')
  const isJoined = (each: string, run: string): boolean => {
    if (run.length < each.length + MORE || meaningOf(run) !== undefined) return false
    return each.length >= LONG ? run.includes(each) : run.startsWith(each) || run.endsWith(each)
  }
  const runsOf = (text: string): readonly string[] => text.match(/[\p{L}\d]+/gu) ?? []
  const isListed = (folder: string): boolean => {
    const its = runsOf(folder)
    const isList = LISTED.test(folder) || its.some((run) => ALSO.has(run))
    return isList && all.every((each) => its.map(singular).includes(singular(each)))
  }
  const read = (text: string): 'joined' | 'listed' | null => {
    if (!first.test(text)) return null
    const low = text.toLowerCase()
    const runs = runsOf(low)
    const joined = all.filter((each) => runs.some((run) => isJoined(each, run)))
    const isAll = all.every((each) => joined.includes(each) || runs.includes(each))
    if (joined.length > 0 && isAll) return 'joined'
    return low.split('/').slice(0, -1).some(isListed) ? 'listed' : null
  }
  return ({ entry }) => {
    let found = read(entry.name)
    for (const { path } of entry.places) found ??= read(path)
    return found
  }
}

/** Whether the letters of a word stand anywhere in a library, and whether in something that is the thing. */
interface Written {
  readonly anywhere: boolean
  readonly inThing: boolean
}

/**
 * Reads that of some words. A library is gone through once for all of them, so a request that
 * says much which nobody has costs no more than one that says little.
 */
function writtenIn(
  words: readonly string[],
  all: Iterable<Read>,
  isThing: (card: Card) => boolean,
): ReadonlyMap<string, Written> {
  const found = new Map<string, Written>()
  const open = new Map(words.map((word) => [word, standing(word)]))
  if (open.size === 0) return found
  const first = new RegExp([...open.keys()].map(firstOf).join('|'), 'i')
  for (const { card } of all) {
    if (open.size === 0) break
    const { name, places } = card.entry
    if (!first.test(name) && !places.some(({ path }) => first.test(path))) continue
    for (const [word, stands] of open) {
      if (stands(card) === null) continue
      const inThing = isThing(card)
      found.set(word, { anywhere: true, inThing })
      if (inThing) open.delete(word)
    }
  }
  return found
}

// --- What is there, and what is not --------------------------------------------------------------

/** The words of a request that an entry is called by, or by others that are like them. */
export const calledBy = ({ thing, words }: Held, card: Card): readonly string[] => [
  ...(thing && (thing.called(card) === 'so' || thing.stands(card) === 'joined')
    ? [thing.word]
    : []),
  ...words.flatMap(({ word, called, stands }) =>
    called(card) !== null || stands(card) === 'joined' ? [word] : [],
  ),
]

/** Those of them that it says itself, or in other words that say the same. */
export const saidBy = ({ thing, words }: Held, card: Card): readonly string[] =>
  [...(thing ? [thing] : []), ...words].flatMap(({ word, called }) =>
    called(card) === 'so' ? [word] : [],
  )

/** From such a share of sounds on that nobody knows what they are, the thing may be among them. */
const UNTOLD = 0.1

/** How many sounds nothing tells of what they are, where they are that many. */
function untoldIn(sounds: readonly LibrarySound[]): Pick<Lacks, 'untold'> {
  const many = sounds.filter(({ family }) => family.value === 'unknown').length
  return many === 0 || many < UNTOLD * sounds.length ? {} : { untold: { many, all: sounds.length } }
}

/** What a word is said of: a hat that is closed for a "closed hat", and a bass for a "sub". */
export function saidOf({ word, family }: Naming, missing: readonly string[]): string | undefined {
  const without = new Set(missing.flatMap((each) => each.split(' ')).map(stem))
  const left = word.split(' ').filter((each) => !without.has(stem(each)))
  return left.length > 0 ? left.join(' ') : family
}

/**
 * The last word of a name, where something is called by that and does not tell which it is. What
 * breaks in "breaking glass" is a glass, but that is asked for as a break, and is no kind of glass.
 */
function whichOf({ word, family, wished }: NamedThing, all: Iterable<Read>): string | undefined {
  const last = lastOf(word)
  if (last === undefined || family === undefined) return undefined
  if (stem(lastOf(wished) ?? last) !== stem(last)) return undefined
  const mayBe = byLastWord(word, family)
  for (const { card } of all) if (!card.silent && mayBe(card)) return last
  return undefined
}

const goesSo = ({ entry, goes }: Card, goesOn: boolean): boolean =>
  goesOn ? goes !== null || entry.type === 'instrument' : goes !== 'round'

/** All that a library has. */
interface There {
  /** Best that which meets the request first, since nothing more is read once all of it is there. */
  readonly all: () => Iterable<Read>
  readonly sounds: readonly LibrarySound[]
}

/** What a library has nothing of, and which words of a request nothing in it has to do with. */
export interface Missing {
  readonly lacks: Lacks
  readonly nowhere: readonly string[]
}

/**
 * What a library has nothing of, of what is asked for. `loop` is what a field says of whether
 * that goes round. Of the words that are `unmet`, those are told whose letters stand nowhere
 * either.
 */
export function missingIn(
  { all, sounds }: There,
  held: Held,
  loop: boolean | undefined,
  unmet: readonly string[],
): Missing {
  const { thing } = held
  const goesOn = loop ?? held.goesOn
  const left = new Set(held.words)
  const isIt = (card: Card): boolean => thing === undefined || thing.called(card) === 'so'
  let isThere = thing === undefined
  let isGoing = goesOn === undefined
  for (const { card, grades } of all()) {
    if (isThere && isGoing && left.size === 0) break
    // What is graded 0 for a word need not be asked whether it is called so. That is most of a library.
    const isOpen = grades === undefined || card.silent || card.also.length > 0
    const mayBe = ({ at, isApart }: Word): boolean => isOpen || isApart || grades[at] !== 0
    if (thing && !mayBe(thing)) continue
    const words = [...left].filter(mayBe)
    if ((isThere && isGoing && words.length === 0) || !isIt(card)) continue
    isThere = true
    isGoing ||= goesSo(card, goesOn === true)
    for (const one of words) if (one.called(card) !== null) left.delete(one)
  }
  const isNone = thing !== undefined && !isThere
  const its = isNone ? [thing.word] : [...left].map(({ word }) => word)
  const written = writtenIn([...its, ...unmet], all(), isIt)
  // Three letters begin many a word that has nothing to do with them, and count only in what is
  // the thing that the word is said of.
  const isNowhere = (word: string): boolean => {
    const { anywhere = false, inThing = false } = written.get(word) ?? {}
    return !(word.length > 3 ? anywhere : thing !== undefined && thing.word !== word && inThing)
  }
  const nowhere = unmet.filter(isNowhere)
  if (isNone) {
    if (written.get(thing.word)?.anywhere === true) {
      return { lacks: { of: thing.word, words: [] }, nowhere }
    }
    const which = whichOf(thing, all())
    const lacks: Lacks = which
      ? { of: thing.word, which, words: [] }
      : { thing: thing.word, words: [], ...untoldIn(sounds) }
    return { lacks, nowhere }
  }
  const words = its.filter((word) => written.get(word)?.inThing !== true)
  const lacks: Lacks = {
    of: thing && saidOf(thing, words),
    words,
    ...(!isGoing && thing && { going: goesOn ? 'loop' : 'one-shot' }),
  }
  return { lacks, nowhere }
}
