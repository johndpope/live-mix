// The words of a text one by one: which of them are the name of a part or a
// section, which only join two names, and where a sign sets what comes behind
// it apart. "the bass and the claps" names two, "the bass under the claps" is
// about one, and in "the bass, and the claps come late" the second is something
// else.

import { plainName } from '../names'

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
    const [first, next] = words.slice(at, at + 2)
    // "a" in front of another word is a word of its own, also where a section is called so. "a and b" are two of those.
    const isArticle =
      first.compared === 'a' &&
      /^\s+$/.test(text.slice(first.to, next?.from)) &&
      !JOINING.includes(next?.compared)
    let [count, name]: [number, string | undefined] = [1, undefined]
    for (let size = Math.min(longest, words.length - at); size > 0 && !name; size -= 1) {
      const asked = words.slice(at, at + size).map(({ compared }) => compared)
      const found = byWords.get(asked.join(' '))
      if (found !== undefined && !(size === 1 && isArticle)) [count, name] = [size, found]
    }
    const last = words[at + count - 1]
    items.push({
      text: text.slice(first.from, last.to),
      gap: text.slice(at === 0 ? 0 : words[at - 1].to, first.from),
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

/** A sign that ends a thought, or begins another one. A dot does it only with a space behind it. */
const BREAK = /[,;!?\n]|\.(?:\s|$)/
/** What joins two things that are said of one: `dark & dry`, `dark/dry`, `dark - dry`. */
const JOINS = /[/&+]|\s[-–—]+\s/
const JOINING = ['and', 'but', 'or', 'also', 'plus']

const isAfterBreak = ({ gap }: Item): boolean => BREAK.test(gap)

/**
 * The words of a text up to its first sign, and what comes behind each sign.
 * The first list is empty where a sign comes before the first word.
 */
export const breaksIn = (items: readonly Item[]): Item[][] => splitAt(items, isAfterBreak)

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

/** The names that stand in a row, with nothing but small words between them, for each row. */
export function rowsIn(items: readonly Item[]): string[][] {
  const rows = splitAt(items, (item) => item.name === undefined && !isWord(item, SMALL))
  return rows
    .map((row) => row.flatMap(({ name }) => name ?? []))
    .filter((names) => names.length > 0)
}
