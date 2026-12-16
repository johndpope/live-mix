// The words of a text one by one: which of them are the name of a part or a
// section, which only join two names, and what is set apart from what stands in
// front of it. "the bass and the claps" names two, "the bass under the claps" is
// about one, and in "the bass and the claps come late" the second can be
// something else.

import { plainName } from '../names'

/** A word of a text, or several that are a name together. */
export interface Item {
  /** As it is written there, and what stands between it and the word before it. */
  readonly text: string
  readonly gap: string
  /** The name it is, where it is one. */
  readonly name?: string
}

/** A number is one word with the signs in it: `4.5`, `1:30`, `3/4`. */
const WORD = /\p{N}+(?:[.,:/]\p{N}+)+|[\p{L}\p{N}\p{M}]+/gu

/** A letter that stands alone keeps its case: a section can be called "A". A sign in a number is as good as a space. */
const asCompared = (word: string): string =>
  word
    .split(/[.,:/]/)
    .map((its) => (its.length === 1 ? its : plainName(its)))
    .join(' ')

// A section can be called "A", "I" or "2". Each of these is a word of its own as well, and then it goes
// with the one behind it, which is none of those that can come behind a name: "A and B", "in 2 the bass is gone".
const BUT_FOR = '(?!(?:and|but|or|plus|the|in|at|on|is|has|needs|it)\\b)'
/** "A lot of it", "I lose it", "I'm". */
const AS_WORD = new RegExp(`^[ai](?:['’](?!s\\b)|\\s+${BUT_FOR})[\\p{L}\\p{N}]`, 'iu')
/** "2 dB", "2 or 3 dB", "2-bar", "2%". */
const AS_COUNT = new RegExp(
  `^\\p{N}{1,2}(?:\\s*(?:[-–]|or|and)\\s*\\p{N}+)*(?:\\s*%|(?:-|\\s+${BUT_FOR})\\p{L})`,
  'iu',
)
/** A capital "A" inside a sentence is the name all the same, and so is the figure of "part 2". */
const AS_NAME = /[\p{L}\p{N}]\s+A$|(?:[Pp]art|[Ss]ection)\s+\p{N}+$/u

/** Whether a word that stands in a text from one place to another is no name there, whatever is called so. */
function isOwnWord(text: string, from: number, to: number): boolean {
  const rest = text.slice(from)
  return (AS_WORD.test(rest) || AS_COUNT.test(rest)) && !AS_NAME.test(text.slice(0, to))
}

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

/** The names that stand in a text as whole words, in its order. */
export const namesIn = (text: string, ...kinds: readonly (readonly string[])[]): string[] =>
  itemsIn(text, ...kinds).flatMap(({ name }) => name ?? [])

/** Splits a list where something begins. */
function splitAt<T>(all: readonly T[], begins: (each: T) => boolean): T[][] {
  const lists: T[][] = [[]]
  for (const each of all) {
    if (begins(each)) lists.push([])
    lists[lists.length - 1].push(each)
  }
  return lists
}

/** A sign that ends a thought, or begins another one. One in a number is none of these. */
const BREAK = /[,;.!?\n]/
/** What joins two things that are said of one: `dark & dry`, `dark/dry`, `dark - dry`. */
const JOINS = /[/&+]|\s[-–—]+\s/
const JOINING = ['and', 'but', 'or', 'also', 'plus']

const isAfterBreak = ({ gap }: Item): boolean => BREAK.test(gap)

/** The things that are said in a text one after the other, whatever joins them. */
export const thingsIn = (items: readonly Item[]): Item[][] =>
  splitAt(items, (item) => isAfterBreak(item) || JOINS.test(item.gap) || isWord(item, JOINING))

const isWord = ({ text, name }: Item, words: readonly string[]): boolean =>
  name === undefined && words.includes(text.toLowerCase())

/** Words that say nothing between two names, or in front of one. */
const SMALL = [
  ...['a', 'an', 'the', 'my', 'your', 'its', 'and', 'or', 'both', 'also', 'too', 'plus'],
  ...['in', 'at', 'of', 'on', 'part', 'parts', 'section', 'sections'],
]

/** Whether there is nothing in it but names and what joins them. */
export const isNames = (items: readonly Item[]): boolean =>
  items.every((item) => item.name !== undefined || isWord(item, SMALL))

/**
 * The names that stand in a row, with nothing but small words between them, for
 * each row. Behind a "not" are none that anything is said of.
 */
export function rowsIn(items: readonly Item[]): string[][] {
  const rows = splitAt(items, (item) => item.name === undefined && !isWord(item, SMALL))
  return rows
    .filter(([first]) => first === undefined || !isWord(first, ['not']))
    .map((row) => row.flatMap(({ name }) => name ?? []))
    .filter((names) => names.length > 0)
}

/**
 * What stands behind a code: first what is said of that, and then each thing that
 * can be something else. This is what comes behind a sign, and what a word joins
 * to it that is more than names: in "the bass and the claps come late" nothing
 * tells whether the claps are in it. The first list is empty where there is a sign
 * or such a word right behind the code.
 */
export function apartIn(
  items: readonly Item[],
  isSection: (name: string) => boolean,
): (readonly Item[])[] {
  const [stretch, ...others] = splitAt(items, isAfterBreak)
  // A dash right behind the code is as good as a colon.
  const things = thingsIn(stretch.map((item, n) => (n === 0 ? { ...item, gap: '' } : item)))
  const isPlace = (item: Item | undefined): boolean =>
    item?.name !== undefined && isSection(item.name)
  // While nothing is said but names, a section that is joined to another is one place with that:
  // "the bass in the verse and the chorus is gone".
  const goesOn = (before: readonly Item[], its: readonly Item[]): boolean =>
    isNames(before) && isPlace(before.at(-1)) && isPlace(its.find((item) => !isWord(item, SMALL)))
  const end = things.findIndex((its, n) => n > 0 && !goesOn(things[n - 1], its))
  const [near, more] =
    end < 0 ? [things.flat(), []] : [things.slice(0, end).flat(), things.slice(end)]
  if (near.at(-1)?.name !== undefined && more.every(isNames)) return [things.flat(), ...others]
  return [near, ...[more.flat(), ...others].filter((its) => its.length > 0)]
}
