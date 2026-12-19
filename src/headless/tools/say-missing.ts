// What is said first of a person's own sounds: what is not there of what was asked for.
// Whoever reads that takes something else or makes it, so each word is told in the
// strongest sentence that is true of it, and in no other. That nothing in the library is
// called so was held against all of it, also against what a field of the call left out.

import { readWords } from '../../library/names'
import { type SearchHit } from '../../library/search'
import { asTyped } from '../../library/spelled'
import { singular } from '../../library/words'
import { listed } from '../names'
import { counted, quoted } from '../say'
import { type Found, type Look } from './look'
import { unmetIn } from './say-found'

/** What is not there of what was asked for. */
export interface Missing {
  /** What says so, the thing itself first. */
  readonly said: readonly string[]
  /** The words that are named in it. */
  readonly words: readonly string[]
  /** Whether what is told of is only near to what was asked for, as far as the library goes. */
  readonly isNearest: boolean
  /** Whether a person has nothing that is the thing itself. */
  readonly isThing: boolean
}

/** A word as it was typed. */
type Typed = (word: string) => string

/** The library while a folder of it is still being read. What is missing may come yet. */
const READ = 'what was read of the library so far'

/** Whether a word is for more than one: "chords" and "keys", and no "bass". */
const isMany = (word: string): boolean => singular(word) !== word

const calledSo = (words: readonly string[], typed: Typed): string =>
  `called ${listed(
    words.map((word) => quoted(typed(word))),
    'or',
  )}${words.length > 1 ? ', or anything like that' : ' or anything like it'}`

/** What is said of a thing that a person has: that none of it goes round, and what none is called. */
function noneOf(
  { lacks: { of, going }, scan }: NonNullable<Found['own']>,
  words: readonly string[],
  typed: Typed,
): string[] {
  const thing = of === undefined ? undefined : typed(of)
  const none =
    thing === undefined ? 'Nothing' : `${isMany(thing) ? 'None of the' : 'No'} ${quoted(thing)}`
  const start = `${none} in ${scan ? READ : 'the library'} is`
  const so = words.length === 0 ? undefined : calledSo(words, typed)
  if (going === undefined) return so === undefined ? [] : [`${start} ${so}.`]
  return [`${start} a ${going}${so === undefined ? '' : `, and none is ${so}`}.`]
}

/**
 * Says that nothing of a person's own comes near to what was asked for, where nothing is that. It
 * is known already where no word of the request has to do with anything.
 */
export function noneNear({ own }: Found): string[] {
  if (!own?.isAnyMet || own.good.length + own.nearest.length > 0) return []
  return [`Nothing in ${own.scan ? READ : 'the library'} comes near to it.`]
}

/** Reads what is not there out of what was found. `told` is what is told of a person's own. */
export function missingIn(found: Found, told: readonly SearchHit[], { text = '' }: Look): Missing {
  const none: Missing = { said: [], words: [], isNearest: false, isThing: false }
  const { own, bank } = found
  if (!own) return none
  const { asked, lacks, scan } = own
  const library = scan ? READ : 'the library'
  const typed = asTyped(text)
  const quote = (word: string): string => quoted(typed(word))
  if (lacks.thing !== undefined) {
    // A word that the program does not know is named with the others that nothing meets.
    if (told.length === 0 && readWords(text).families.length === 0) return none
    const isInBoth = bank?.isAny === true && bank.unused.includes(lacks.thing)
    const where = `${library}${isInBoth ? ' or in what comes with Live Mix' : ''}`
    const { untold } = lacks
    // A name that tells nothing may be that of the thing itself.
    const known = untold
      ? ` as far as is known: nothing tells what ${untold.many} of its ${counted(untold.all, 'sound')} are`
      : ''
    const is = isMany(typed(lacks.thing)) ? 'are' : 'is'
    return {
      said: [`There ${is} no ${quote(lacks.thing)} in ${where}${known}.`],
      ...{ words: [lacks.thing], isNearest: true, isThing: true },
    }
  }
  if (lacks.which !== undefined && lacks.of !== undefined) {
    const [asIs, last] = [lacks.of, lacks.which].map(quote)
    return {
      said: [
        `Nothing in ${library} is called ${asIs}, and what is called ${last} does not tell which one it is.`,
      ],
      ...{ words: [lacks.of], isNearest: true, isThing: false },
    }
  }
  const unmet = unmetIn(found)
  const isTold = (word: string): boolean => told.some(({ called }) => called.includes(word))
  const left = asked.words.filter((word) => !isTold(word))
  const nowhere = told.length === 0 ? [] : left.filter((word) => unmet.includes(word))
  const ofNone = lacks.words.filter((word) => !unmet.includes(word))
  // Others are called so, and were left out by a field or come later.
  const others = told.length === 0 ? [] : left.filter((word) => !lacks.words.includes(word))
  const isIt = asked.thing === undefined || isTold(asked.thing) || told.length === 0
  const ofLibrary = noneOf(own, ofNone, typed)
  const nothing = scan ? 'Nothing that was read so far has to do with' : 'Nothing has to do with'
  return {
    said: [
      ...(nowhere.length > 0 ? [`${nothing} ${listed(nowhere.map(quote))}.`] : []),
      ...ofLibrary,
      ...(isIt || lacks.going ? [] : [`None of these is called ${quote(asked.thing ?? '')}.`]),
      ...(others.length > 0 ? [`None of these is ${calledSo(others, typed)}.`] : []),
    ],
    words: [...nowhere, ...ofNone, ...others],
    ...{ isNearest: ofLibrary.length > 0, isThing: false },
  }
}

/** What was found in a person's own sounds is headed by what is not there, and by how much there is of it. */
export function ownHeading(
  told: readonly SearchHit[],
  { count }: NonNullable<Found['own']>,
  { like }: Look,
  { said, isNearest }: Missing,
): string {
  const many = count > told.length ? `, ${told.length} of ${count}` : ''
  const where = isNearest ? 'The nearest in it' : 'In the library'
  const over = `${where}${many}${like ? `, the most like ${quoted(like.name)} first` : ''}:`
  return [...said, over].join(' ')
}
