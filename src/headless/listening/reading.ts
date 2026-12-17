// The words of a text one by one: which of them are the name of a part or a
// section, which only join two names, and what is set apart from what stands in
// front of it. "the bass and the claps" names two, "the bass under the claps" is
// about one, and in "the bass and the claps come late" the second can be
// something else.

import { plainName } from '../names'
import { isOwnWord } from './own-words'

/** A word of a text, or several that are a name together. */
export interface Item {
  /** As it is written there, and what stands between it and the word before it. */
  readonly text: string
  readonly gap: string
  /** The name it is, where it is one. */
  readonly name?: string
}

/** A letter that stands alone keeps its case: a section can be called "A". */
const asCompared = (word: string): string => (word.length === 1 ? word : plainName(word))

const WORD = /[\p{L}\p{N}\p{M}]+/gu

/** The words of a name, as they are compared. */
const wordsOf = (name: string): string =>
  (name.match(WORD) ?? [])
    .map(asCompared)
    .filter((word) => word !== '')
    .join(' ')

/** What a name can leave out behind one like it: in "verse 1 and 2" the second is no more than its last word. */
function leftOut(before: readonly Item[], gap: string): string[] {
  const last = before.at(-1)
  const isJoined = last !== undefined && isWord(last, JOINING)
  const like = isJoined ? before.at(-2) : /^\s+$/.test(gap) ? undefined : last
  return wordsOf(like?.name ?? '')
    .split(' ')
    .slice(0, -1)
}

/**
 * The words of a text, with the names that stand in it. Of two names that begin
 * with one word it is the longer. Of two that have the same letters it is one of
 * the later kind, and in one kind the one that is written there as it is.
 */
export function itemsIn(text: string, ...kinds: readonly (readonly string[])[]): Item[] {
  const asWritten = (name: string): number => (text.includes(name) ? name.length : 0)
  const names = kinds.flatMap((kind) => [...kind].sort((a, b) => asWritten(a) - asWritten(b)))
  const byWords = new Map(names.map((name) => [wordsOf(name), name]))
  const longest = Math.max(0, ...[...byWords.keys()].map((words) => words.split(' ').length))
  const words = [...text.matchAll(WORD)].flatMap(({ 0: word, index }) => {
    const compared = asCompared(word)
    return compared === '' ? [] : [{ compared, from: index, to: index + word.length }]
  })
  const items: Item[] = []
  let at = 0
  while (at < words.length) {
    const first = words[at]
    const gap = text.slice(at === 0 ? 0 : words[at - 1].to, first.from)
    const isOwn = isOwnWord(text, first.from, first.to)
    let [count, name]: [number, string | undefined] = [1, undefined]
    for (let size = Math.min(longest, words.length - at); size > 0 && !name; size -= 1) {
      const asked = words.slice(at, at + size).map(({ compared }) => compared)
      const found = byWords.get(asked.join(' '))
      if (found !== undefined && !(size === 1 && isOwn)) [count, name] = [size, found]
    }
    if (!isOwn) name ??= byWords.get([...leftOut(items, gap), first.compared].join(' '))
    items.push({
      ...{ text: text.slice(first.from, words[at + count - 1].to), gap },
      ...(name !== undefined && { name }),
    })
    at += count
  }
  return items
}

/**
 * The letters of what stands behind a code that a text begins with, "too" in
 * front of it or not. There are none where it is the code alone. Undefined for a
 * text that begins with something else.
 */
export function behindCode(text: string, code: string): string | undefined {
  const [all, own] = [text, code].map((each) => (each.match(WORD) ?? []).map(plainName))
  const [name, written] = [own, all.slice(0, own.length)].map((its) =>
    its.join('').replace(/s$/, ''),
  )
  if (written === name) return all.slice(own.length).join('')
  return all[0] === 'too' ? behindCode(all.slice(1).join(' '), code) : undefined
}

/** The names among some words, in their order. */
export const namesOf = (items: readonly Item[]): string[] => items.flatMap(({ name }) => name ?? [])

/** The names that stand in a text as whole words, in its order. */
export const namesIn = (text: string, ...kinds: readonly (readonly string[])[]): string[] =>
  namesOf(itemsIn(text, ...kinds))

/** Splits a list where something begins. `begins` is told with what the list before it begins. */
function splitAt<T>(all: readonly T[], begins: (each: T, first: T | undefined) => boolean): T[][] {
  const lists: T[][] = [[]]
  for (const each of all) {
    if (begins(each, lists[lists.length - 1].at(0))) lists.push([])
    lists[lists.length - 1].push(each)
  }
  return lists
}

/** A sign that ends a thought, or begins another one. */
const BREAK = /[,;.!?\n]/
/** What joins two things that are said of one: `dark & dry`, `dark/dry`, `dark - dry`. */
const JOINS = /[/&+]|\s[-–—]+\s/
const JOINING = ['and', 'but', 'or', 'nor', 'also', 'plus', 'except']

/** Behind a sign that is in a number, which ends nothing and joins nothing: `4.5`, `2,5`, `.5`, `3/4`. */
const isInNumber = ({ gap, text }: Item): boolean => /[.,/]$/.test(gap) && /^\p{N}/u.test(text)

const isAfterBreak = (item: Item): boolean => BREAK.test(item.gap) && !isInNumber(item)
const isJoined = (item: Item): boolean => JOINS.test(item.gap) && !isInNumber(item)

/** The things that are said in a text one after the other, whatever joins them. */
export const thingsIn = (items: readonly Item[]): Item[][] =>
  splitAt(items, (item) => isAfterBreak(item) || isJoined(item) || isWord(item, JOINING))

const isWord = ({ text, name }: Item, words: readonly string[]): boolean =>
  name === undefined && words.includes(text.toLowerCase())

/** Words that say nothing between two names, or in front of one. */
const SMALL = [
  ...['a', 'an', 'the', 'my', 'your', 'its', 'and', 'or', 'nor', 'both', 'neither', 'also', 'too'],
  ...['plus', 'in', 'at', 'of', 'on', 'part', 'parts', 'section', 'sections'],
]

/** Whether there is nothing in it but names and what joins them. */
export const isNames = (items: readonly Item[]): boolean =>
  items.every((item) => item.name !== undefined || isWord(item, SMALL))

/**
 * The names that stand in a row, with nothing but small words between them, for
 * each row. "from 1 to 2" is one as well. Behind a "not" are none that anything
 * is said of, and nor are there behind an "except".
 */
export function rowsIn(items: readonly Item[]): string[][] {
  const [said] = splitAt(items, (item) => isWord(item, ['except']))
  const isUpTo = (item: Item, first: Item | undefined): boolean =>
    isWord(item, ['to']) && first !== undefined && isWord(first, ['from'])
  const rows = splitAt(
    said,
    (item, first) => item.name === undefined && !isWord(item, SMALL) && !isUpTo(item, first),
  )
  return rows
    .filter(([first]) => first === undefined || !isWord(first, ['not']))
    .map(namesOf)
    .filter((names) => names.length > 0)
}

/** Whether somebody is named in it, and only to say that it is not of them: "but not the bass". */
export const leavesOut = (items: readonly Item[]): boolean =>
  items.some(({ name }) => name !== undefined) && rowsIn(items).length === 0

/**
 * How many of the things that a word joins to a first one go on with the list that
 * this ends with. They are names and nothing else, and a list is of parts or of
 * places. The first place can stand behind the parts: "behind the keys and the
 * claps in the verse". In "the claps are gone in the chorus and the bass in the
 * verse" something else is said of the second one. Behind a "not" whatever is named
 * goes on: "not in the verse or the bass".
 */
function goingOn(
  near: readonly Item[],
  more: readonly (readonly Item[])[],
  isSection: (name: string) => boolean,
): number {
  const last = near.at(-1)?.name
  if (last === undefined || !more.every(isNames)) return 0
  if (last !== rowsIn(near).at(-1)?.at(-1)) return more.length
  const named = [near, ...more].flatMap((its, thing) =>
    namesOf(its).map((name) => ({ thing, isPlace: isSection(name) })),
  )
  const place = named.findIndex(({ isPlace }) => isPlace)
  const other = named.find(
    ({ thing, isPlace }, n) => thing > 0 && n !== place && isPlace !== named[n - 1].isPlace,
  )
  return other === undefined ? more.length : other.thing - 1
}

/** The first of some words without the sign in front of it, and each other one as it is. */
const withoutSign = (item: Item, n: number): Item => (n === 0 ? { ...item, gap: '' } : item)

/**
 * What stands behind a code: first what is said of that, and then each thing that
 * can be something else. This is what comes behind a sign, and what a word joins
 * to it that does not go on with a list: in "the bass and the claps come late"
 * nothing tells whether the claps are in it. The first list is empty where there is
 * a sign or such a word right behind the code.
 */
export function apartIn(
  items: readonly Item[],
  isSection: (name: string) => boolean,
): (readonly Item[])[] {
  const [stretch, ...others] = splitAt(items, isAfterBreak)
  // A dash right behind the code is as good as a colon.
  const things = thingsIn(stretch.map(withoutSign))
  const isPlace = (item: Item | undefined): boolean =>
    item?.name !== undefined && isSection(item.name)
  // While nothing is said but names, a section that is joined to another is one place with that:
  // "the bass in the verse and the chorus is gone".
  const goesOn = (before: readonly Item[], its: readonly Item[]): boolean =>
    isNames(before) && isPlace(before.at(-1)) && isPlace(its.find((item) => !isWord(item, SMALL)))
  const end = things.findIndex((its, n) => n > 0 && !goesOn(things[n - 1], its))
  const [near, more] =
    end < 0 ? [things.flat(), []] : [things.slice(0, end).flat(), things.slice(end)]
  const count = goingOn(near, more, isSection)
  return [
    [...near, ...more.slice(0, count).flat()],
    ...[more.slice(count).flat(), ...others].filter((its) => its.length > 0),
  ]
}

/**
 * Names that stand alone, list by list. A list is of parts with their places behind
 * them, "the bass and the pad in the verse", or the other way round, "in the verse
 * and the chorus the bass". "The bass in the verse and the keys in the bridge" are two.
 */
function listsIn(items: readonly Item[], isSection: (name: string) => boolean): Item[][] {
  // Whether the list that is read begins with a place, and whether the last that it names is one. It
  // begins as if one stood in front of all.
  let [first, last] = [true, true]
  const lists = splitAt(thingsIn(items), (its) => {
    const kinds = namesOf(its).map(isSection)
    const turn = kinds.findIndex((isPlace) => isPlace !== last)
    // It turns once from the one kind to the other. A part that is joined to a place is not in it.
    const goesOn = turn < 0 || (first === last && (turn > 0 || kinds[0]))
    if (!goesOn) first = kinds[0]
    last = kinds.at(-1) ?? last
    return !goesOn
  })
  return lists.map((its) => its.flat())
}

/**
 * The things that are said one after the other behind a code that all of it is of.
 * Whoever is named in front of what is said is in that: "in the verse the claps and
 * the keys come late". Names that stand alone are in it list by list.
 */
export function eachIn(
  items: readonly Item[],
  isSection: (name: string) => boolean,
): (readonly Item[])[] {
  // A sign right behind the code parts nothing.
  const [stretch, ...others] = splitAt(items.map(withoutSign), isAfterBreak)
  const things = thingsIn(stretch)
  const said = things.findIndex((its) => !isNames(its)) + 1
  const [near, more] = [things.slice(0, said).flat(), things.slice(said)]
  const count = goingOn(near, more, isSection)
  return [
    [...near, ...more.slice(0, count).flat()],
    ...[more.slice(count).flat(), ...others],
  ].flatMap((its) => (isNames(its) ? listsIn(its, isSection) : [its]))
}
