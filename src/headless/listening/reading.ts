// The words of a text one by one: which of them are the name of a part or a
// section, which only join two names, and what is set apart from what stands in
// front of it. "the bass and the claps" names two, "the bass under the claps" is
// about one, and in "the bass and the claps come late" the second can be
// something else.

import { plainName } from '../names'
import { isOwnEnd, isOwnWord } from './own-words'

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
 * with one word it is the longer, as long as its last word is no other one there.
 * Of two that have the same letters it is one of the later kind, and in one kind
 * the one that is written there as it is.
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
    for (let size = 1; size <= Math.min(longest, words.length - at); size += 1) {
      const asked = words.slice(at, at + size)
      const found = byWords.get(asked.map(({ compared }) => compared).join(' '))
      if (found === undefined) continue
      const { from, to } = asked[size - 1]
      const isNone = size === 1 ? isOwn : name !== undefined && isOwnEnd(text, from, to)
      if (!isNone) [count, name] = [size, found]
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
export function splitAt<T>(
  all: readonly T[],
  begins: (each: T, first: T | undefined) => boolean,
): T[][] {
  const lists: T[][] = [[]]
  for (const each of all) {
    if (begins(each, lists[lists.length - 1].at(0))) lists.push([])
    lists[lists.length - 1].push(each)
  }
  return lists
}

/** A sign that ends a thought, or begins another one. */
const BREAK = /[,;.!?\n]/
/** One that ends a sentence, and not only a thought in it. */
const ENDS = /[.!?\n]/
/** What joins two things that are said of one: `dark & dry`, `dark/dry`, `dark - dry`. */
const JOINS = /[/&+]|\s[-–—]+\s/
const JOINING = ['and', 'but', 'or', 'nor', 'also', 'plus', 'except']

/** Behind a sign that is in a number, which ends nothing and joins nothing: `4.5`, `2,5`, `.5`, `3/4`. */
const isInNumber = ({ gap, text }: Item): boolean => /[.,/]$/.test(gap) && /^\p{N}/u.test(text)

const isAfterBreak = (item: Item): boolean => BREAK.test(item.gap) && !isInNumber(item)
const isAfterEnd = (item: Item): boolean => ENDS.test(item.gap) && !isInNumber(item)
const isJoined = (item: Item): boolean => JOINS.test(item.gap) && !isInNumber(item)

/** The things that are said in a text one after the other, whatever joins them. */
export const thingsIn = (items: readonly Item[]): Item[][] =>
  splitAt(items, (item) => isAfterBreak(item) || isJoined(item) || isWord(item, JOINING))

const isWord = ({ text, name }: Item, words: readonly string[]): boolean =>
  name === undefined && words.includes(text.toLowerCase())

/** What stands in front of a place that is named for itself. */
const IN = ['in', 'at', 'on']
/** Words that say nothing between two names, or in front of one. */
const SMALL = [
  ...['a', 'an', 'the', 'my', 'your', 'its', 'and', 'or', 'nor', 'both', 'neither', 'also', 'too'],
  ...['plus', ...IN, 'of', 'part', 'parts', 'section', 'sections'],
]

/** Whether there is nothing in it but names and what joins them. */
export const isNames = (items: readonly Item[]): boolean =>
  items.every((item) => item.name !== undefined || isWord(item, SMALL))

/** Whether a name first stands as the place of one of `whom` in front of it: the hook, in "the bass in the hook". */
export function isPlaceOf(items: readonly Item[], place: string, whom: readonly string[]): boolean {
  const upTo = items.slice(0, items.findIndex(({ name }) => name === place) + 1)
  const [thought] = splitAt(upTo, isAfterBreak).slice(-1)
  const near = thought.slice(0, -1).filter((item) => !isWord(item, ['the']))
  const isWhom = (name: string): boolean => name !== place && whom.includes(name)
  return near.slice(-1).some((item) => isWord(item, IN)) && namesOf(upTo).some(isWhom)
}

/** What leaves out who is named behind it, as "except" does. In "apart from that, the bass drags" it is nobody. */
const APART =
  /\b(?:(?:apart|aside)\s+from|other\s+than|(?:but|except)\s+for|besides)\b(?!\s*[,;:.!?]|\s+(?:that|this)\b)/gi
/** Behind one of these a "but" does so too: "everything but the bass". */
const ALL = [
  ...['all', 'every', 'everybody', 'everyone', 'everything', 'everywhere'],
  ...['anybody', 'anyone', 'anything', 'anywhere'],
]
/** Behind one of these whoever is named is the only one: "nobody but the bass is late". */
const NOBODY = ['nobody', 'none', 'nothing']
/** What can stand between one of them and that, beside names. */
const BETWEEN = [
  ...[...SMALL, 'it', 'them', 'else', 'other', 'others', 'rest', 'instrument', 'instruments'],
]

const isExcept = (item: Item): boolean => isWord(item, ['except'])
const isBut = (item: Item): boolean => isWord(item, ['but'])
const isNot = ([first]: readonly Item[]): boolean => first !== undefined && isWord(first, ['not'])

/** Whether the first word in it that tells something is a name. */
const isOfName = (items: readonly Item[]): boolean =>
  items.find((item) => !isWord(item, SMALL))?.name !== undefined

/**
 * The words of an entry as `itemsIn` gives them, with an "except" for whatever
 * leaves out who is named behind it: "everything but the bass is late", "all late
 * but the bass", "late, apart from the bass". In "all good but the bass drags" more
 * is said of that one, so there it is a "but".
 */
export function entryIn(text: string, ...kinds: readonly (readonly string[])[]): Item[] {
  const words = text.replace(APART, 'except').replace(/\bno[\s-]+one\b/gi, 'nobody')
  return splitAt(itemsIn(words, ...kinds), isAfterEnd).flatMap((sentence) => {
    const stretches = splitAt(sentence, (item) => isBut(item) || isExcept(item))
    let isOfAll = false
    return stretches.flatMap((its, n) => {
      if (n === 0) return its
      const [before, [first, ...behind]] = [stretches[n - 1], its]
      isOfAll ||= before.some((item) => isWord(item, ALL))
      if (!isOfName(behind)) return its
      const isTelling = (item: Item): boolean => item.name === undefined && !isWord(item, BETWEEN)
      const [last = first] = before.filter(isTelling).slice(-1)
      const [next] = splitAt(behind, isAfterBreak)
      const isOut = isWord(last, ALL) || (isOfAll && isNames(next))
      const word = isWord(last, NOBODY) ? 'but' : isOut ? 'except' : first.text
      return [{ ...first, text: word }, ...behind]
    })
  })
}

/** The rows of names in it, each with the word that it begins with. "from 1 to 2" is one as well. */
function eachRow(items: readonly Item[]): Item[][] {
  const isUpTo = (item: Item, first: Item | undefined): boolean =>
    isWord(item, ['to']) && first !== undefined && isWord(first, ['from'])
  return splitAt(
    items,
    (item, first) => item.name === undefined && !isWord(item, SMALL) && !isUpTo(item, first),
  )
}

/**
 * The names that stand in a row, with nothing but small words between them, for
 * each row. Behind a "not" are none that anything is said of, and nor are there
 * behind an "except".
 */
export function rowsIn(items: readonly Item[]): string[][] {
  const [said] = splitAt(items, isExcept)
  return eachRow(said)
    .filter((row) => !isNot(row))
    .map(namesOf)
    .filter((names) => names.length > 0)
}

/**
 * Those that are left out, each as they are named together: behind a "not", or
 * behind an "except" up to where the sentence ends. With `orBut` whoever a "but" goes
 * on with is one of them, for what is said of that one can be the contrary: "tight
 * now, but the bass drags".
 */
export function outOf(items: readonly Item[], orBut = false): string[][] {
  const stretches = splitAt(items, (item) => isBut(item) || isExcept(item) || isAfterEnd(item))
  const behind = stretches.filter(
    ([first, ...its]) =>
      first !== undefined && (isExcept(first) || (orBut && isBut(first) && isOfName(its))),
  )
  return [...behind, ...splitAt(items, isAfterBreak).flatMap(eachRow).filter(isNot)]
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

/** What some words name, as they turn from the one kind to the other: a place is true, a part false. */
const kindsIn = (items: readonly Item[], isSection: (name: string) => boolean): boolean[] =>
  namesOf(items)
    .map(isSection)
    .filter((isPlace, n, all) => isPlace !== all[n - 1])

/**
 * Things that are said one after the other, those of one list together. A list is of
 * parts with their places behind them, "the bass and the pad in the verse", or the
 * other way round, "in the verse and the chorus the bass". So it turns from the one
 * to the other once: "the bass in the verse and the keys in the bridge" are two, and
 * a part that a word joins to a place begins another one. Words can stand in front of
 * it: "late behind the bass, the keys and the pad in the verse". A sign does not end
 * it, but for a full stop behind such words: "late behind the bass. The keys in the
 * verse too".
 *
 * A place with an "in" of its own can begin another one too, "it comes late in the
 * verse, in the chorus the bass". With `asOne` it does not.
 */
function listsOf(
  things: readonly (readonly Item[])[],
  isSection: (name: string) => boolean,
  asOne = false,
): Item[][] {
  const lists: Item[][] = []
  // What the last of them names so far, and the words that it begins with while it is only those.
  let [kinds, words]: [readonly boolean[], readonly Item[]] = [[], []]
  // Whether there are other words than names in one of them.
  let isSaid = false
  for (const its of things) {
    const own = kindsIn(its, isSection)
    const isTurn = own[0] !== kinds.at(-1)
    const all = [...kinds, ...own.slice(isTurn ? 0 : 1)]
    // In "the claps are fine, the bass too, in the outro" the place is not that of the bass alone.
    const isFirst = lists.length === 1
    const canTurn = !isTurn || (isAfterBreak(its[0]) ? isFirst : own[0])
    const isElse = own.length > 1 && isWord(its[0], IN) && !(asOne && isFirst)
    // Words can begin it where they end in a name that they do not deny: "late behind the bass".
    const isOpen =
      words.length === 0 ||
      (kinds.length === 1 && words.at(-1)?.name === rowsIn(words).at(-1)?.at(-1))
    const isOwn = isSaid && ENDS.test(its[0].gap)
    const goesOn = isOpen && isNames(its) && all.length < 3 && canTurn && !isElse && !isOwn
    if (goesOn && lists.length > 0) lists[lists.length - 1].push(...its)
    else lists.push([...its])
    ;[kinds, words] = [goesOn ? all : own, isNames(its) ? [] : its]
    isSaid ||= !isNames(its)
  }
  return lists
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
  const stretches = splitAt(items, isAfterBreak)
  // A sign ends nothing in a list that has parts and places: "I can't hear the bass, the keys and the
  // pad in the verse".
  const [[stretch], [list]] = [stretches, listsOf(stretches, isSection)]
  const upTo = (kindsIn(list, isSection).length > 1 ? list : stretch).length
  // A dash right behind the code is as good as a colon.
  const things = thingsIn(items.slice(0, upTo).map(withoutSign))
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
    ...[more.slice(count).flat(), ...splitAt(items.slice(upTo), isAfterBreak)].filter(
      (its) => its.length > 0,
    ),
  ]
}

/**
 * The things that are said one after the other behind a code that all of it is of.
 * Whoever is named in front of what is said is in that: "in the verse the claps and
 * the keys come late". Names that stand alone are in it list by list. Words that
 * name nobody are of those they stand with, who come in front of all of them or
 * behind: "the claps, fine. The bass, late", or "fine, the claps. Late, the bass".
 * `asOne` is that of the lists.
 */
export function eachIn(
  items: readonly Item[],
  isSection: (name: string) => boolean,
  asOne = false,
): (readonly Item[])[] {
  const isNamed = (its: readonly Item[]): boolean => namesOf(its).length > 0
  const isOfNobody = (its: readonly Item[]): boolean => !isNames(its) && !isNamed(its)
  const all = thingsIn(items.map(withoutSign))
  const [who, what] = [isNamed, isOfNobody].map((is) => all.findIndex(is))
  // What is said in front is of those behind it, up to where the next of that stands.
  if (what >= 0 && what < who && !leavesOut(all[who])) {
    const [first, ...others] = splitAt(all.slice(who), isOfNobody)
    return [...eachIn(first.flat(), isSection, asOne), ...others.map((its) => its.flat())]
  }
  // What is said behind everybody is of each of them and parts nothing: "the verse, and the claps in the
  // chorus, are too slow".
  let upTo = all.length
  while (upTo > 0 && isOfNobody(all[upTo - 1])) upTo -= 1
  if (upTo < all.length && all.slice(0, upTo).every(isNames)) {
    return eachIn(all.slice(0, upTo).flat(), isSection, asOne)
  }
  const isBehind = isOfNobody(all.find((its) => !isNames(its)) ?? [])
  // What is left of an "and/or" is nothing by itself.
  const lists = (things: readonly (readonly Item[])[]): Item[][] =>
    listsOf(
      things.filter((its) => isNamed(its) || !isNames(its)),
      isSection,
      asOne,
    )
  const read = (words: readonly Item[]): Item[][] =>
    lists(
      // A sign right behind the code parts nothing.
      splitAt(
        thingsIn(words.map(withoutSign)),
        (its) => its.some(isAfterBreak) && !(isBehind && isOfNobody(its)),
      ).flatMap((things) => {
        const said = things.findIndex((its) => !isNames(its)) + 1
        const [near, more] = [things.slice(0, said).flat(), things.slice(said)]
        const count = goingOn(near, more, isSection)
        const rest = more.slice(count)
        return [
          [...near, ...more.slice(0, count).flat()],
          ...(rest.every(isNames) ? lists(rest) : [rest.flat()]),
        ]
      }),
    )
  const first = items.findIndex(({ name }) => name !== undefined)
  const end = items.findIndex((item, n) => n > first && !isNames([item]))
  const named = end < 0 ? [] : read(items.slice(0, end))
  // Whoever stands alone in front is somebody by themselves: "the verse and the claps in the chorus". So
  // is a place that a complaint names besides: "the claps in the bridge, the chorus, the bass in the
  // bridge". In a "fine" it can be of the next one: "they are fine in the verse, the bass in the chorus
  // still drag".
  const areWhole = named.every((its, n) => {
    const [isPlace, ...kinds] = kindsIn(its, isSection)
    return kinds.length > 0 || (n === 0 && isNames(its)) || (!asOne && isPlace)
  })
  if (named.length < 2 || !areWhole) return read(items)
  // What is said behind several lists is said of each, as if it stood behind the first: "the claps in the
  // chorus and the bass in the verse are fine now".
  const [[list, ...others], [words, ...more]] = [named, read(items.slice(end))]
  return [[...list, ...words], ...others, ...more]
}

/**
 * The places that `whom` has in a thing of their own, which none of `others` is named in:
 * the chorus, in "the claps are fine in the verse and the bridge but the bass is gone in
 * the chorus". There are none where more is said of them that has another place.
 */
export function placesOf(
  items: readonly Item[],
  whom: string | undefined,
  others: readonly string[],
  isSection: (name: string) => boolean,
): readonly string[] {
  // A colon parts two here as a full stop does: "it is fine in the verse and the bridge: the bass is
  // gone in the chorus".
  const parted = items.map((item) => ({ ...item, gap: item.gap.replace(':', '.') }))
  const isPlace = ({ name }: Item): boolean => name !== undefined && isSection(name)
  // A place with no "in" of its own goes on with the one before it, "in the chorus and the bridge", where
  // nothing is said of it: "the chorus has no bass".
  const things = splitAt(thingsIn(parted), (its) => {
    const first = its.find((item) => isWord(item, IN) || item.name !== undefined)
    return !first || !isPlace(first) || !isNames(its)
  }).map((its) => its.flat())
  const isTheirs = (its: readonly Item[]): boolean => namesOf(its).some((name) => name === whom)
  const at = things.findIndex(
    (its) => isTheirs(its) && !namesOf(its).some((name) => others.includes(name)),
  )
  if (at < 0) return []
  // A place that stands alone in front of one of theirs is theirs too, where no full stop parts the two:
  // "in the chorus and in the bridge the bass is gone".
  const isAlone = (its: readonly Item[]): boolean =>
    its.some((item) => isWord(item, IN)) &&
    its.every((item) => isPlace(item) || isWord(item, [...SMALL, 'but']))
  const goesOn = (its: readonly Item[]): boolean =>
    kindsIn(its, isSection)[0] && !ENDS.test(its[0].gap)
  let from = at
  while (from > 0 && goesOn(things[from]) && isAlone(things[from - 1])) from -= 1
  const said = things.slice(from).flat()
  const [its = [], ...more] = eachIn(
    said.slice(said.findIndex(({ name }) => name !== undefined)),
    isSection,
  )
  const places = (isTheirs(its) ? rowsIn(its) : []).map((names) => names.filter(isSection))
  const there = places.find((names) => names.length > 0) ?? []
  // Nothing tells which place is meant in "the bass comes through in the verse but gets lost in the
  // chorus", or whether the bridge is one in "gone in the chorus and the bridge every time". What stands
  // behind another part is not of them.
  const [behind] = splitAt(more, (its) =>
    namesOf(its).some((name) => !isSection(name) && name !== whom),
  )
  const each = [its, ...behind].flatMap(namesOf).filter(isSection)
  return each.every((name) => there.includes(name)) ? there : []
}
