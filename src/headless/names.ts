// Names in a document: which ones can be used, and which of those that exist
// a mistyped one was meant to be.

/**
 * Keys no document may use, at any depth. On a plain object they reach what
 * every object shares, and a merge of a change that carries one can change
 * every object of the program.
 */
export const REFUSED_KEYS: readonly string[] = ['__proto__', 'constructor', 'prototype']

/** The longest name of a part, a section, a layer or a sound of a bank. */
export const MAX_NAME = 48

// A sign over or under a letter is part of it: a vowel of Hindi or Tamil is one, and so is a loose accent.
const NAME = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} _.'&+-]*[\p{L}\p{M}\p{N}_'+])?$/u

/** Whether `text` can name a part, a section, a layer and so on. */
export function isName(text: string): boolean {
  return text.length <= MAX_NAME && NAME.test(text) && !REFUSED_KEYS.includes(text)
}

/** What `isName` asks for, for a message. */
export const NAME_RULE =
  "a name starts with a letter or a digit, ends with one of them or with _ ' or +, and holds letters, digits, spaces and - _ . ' & +, 48 characters at most"

/** Letters and digits alone, in lower case, without accents: how two spellings are compared. */
export function plainName(text: string): string {
  return text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

/** Of `names`, the one that is `asked` but for its capitals, spaces and signs. */
export function sameName<Name extends string>(
  asked: string,
  names: readonly Name[],
): Name | undefined {
  const plain = plainName(asked)
  return names.find((name) => plainName(name) === plain)
}

/** The least number of letters put in, taken out, changed or swapped with the next to make `a` into `b`. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  // The rows of the last two letters of `a`, and the one of this, which takes the place of the oldest.
  let before: number[] = []
  let last: number[] = []
  let row: number[] = []
  for (let j = 0; j <= b.length; j += 1) {
    before.push(0)
    last.push(j)
    row.push(0)
  }
  let previous = -1
  for (let i = 1; i <= a.length; i += 1) {
    const letter = a.charCodeAt(i - 1)
    let passed = -1
    row[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const other = b.charCodeAt(j - 1)
      let least = last[j - 1]
      if (letter !== other) {
        if (letter === passed && other === previous) least = Math.min(least, before[j - 2])
        least = Math.min(least, last[j], row[j - 1]) + 1
      }
      row[j] = least
      passed = other
    }
    previous = letter
    const oldest = before
    before = last
    last = row
    row = oldest
  }
  return last[b.length]
}

/** How much of a spelling is compared: hardly a file has a longer name, and of a word of thousands this tells as much. */
const MOST_COMPARED = 100
const comparedName = (text: string): string => plainName(text.slice(0, MOST_COMPARED))

/** Whether two names have four letters in a row in common, as those with a word in common do. */
function haveARow(a: string, b: string): boolean {
  for (let at = 0; at + 4 <= a.length; at += 1) if (b.includes(a.slice(at, at + 4))) return true
  return false
}

/**
 * How far apart two names are where the one can have been meant as the other,
 * from 0 for the same to 1, and nothing where it cannot. Both are as they are
 * compared.
 */
function apartWhereNear(a: string, b: string): number | undefined {
  if (a === '' || b === '') return undefined
  // A number at the end tells one take of many from the next, and is no slip where none was asked for.
  const word = /\d/.test(a) ? b : b.replace(/\d+$/, '') || b
  const apart = (wrong: number): number =>
    (wrong + b.length - word.length) / Math.max(a.length, b.length)
  // A letter is the first of many words by chance, and two are somewhere in many.
  const [short, long] = a.length < word.length ? [a, word] : [word, a]
  const least = long.startsWith(short) ? 2 : 3
  if (short.length < least && long.length > short.length + 1) return undefined
  const more = Math.abs(a.length - word.length)
  // A word of it is as good as a near spelling, and its beginning is better.
  if (word.startsWith(a) || a.startsWith(word)) return Math.min(apart(more), 0.3)
  if (word.includes(a) || a.includes(word)) return Math.min(apart(more), 0.4)
  const longest = Math.max(a.length, word.length)
  if (more / longest > 0.6) return undefined
  const wrong = editDistance(a, word)
  // A few letters here and there are in many words by chance too: "loops" has four of "Old Woods".
  const near =
    wrong / longest < 0.4 || (wrong / longest <= 0.6 && (wrong === 1 || haveARow(a, word)))
  return near ? apart(wrong) : undefined
}

/** How much of the longer of two names is written otherwise, from 0 for the same to 1 for all of it. Both are as they are compared. */
const shareApart = (a: string, b: string): number =>
  editDistance(a, b) / Math.max(a.length, b.length, 1)

/**
 * How far apart two names are, from 0 for the same to 1. Those that are not near
 * are told apart by it as well: "Volume 5" is not near to any of "Vol. 1" to
 * "Vol. 6", and nearest to "Vol. 5".
 */
export function apartFrom(asked: string, name: string): number {
  const [plain, spelled] = [comparedName(asked), comparedName(name)]
  return apartWhereNear(plain, spelled) ?? shareApart(plain, spelled)
}

/**
 * Of `names`, the ones spelled most like `asked`, the nearest first. Names
 * with no more in common with it than a few letters are left out, unless
 * `always` asks for some answer all the same: a model is better served by
 * what there is than by nothing.
 */
export function nearestNames(
  asked: string,
  names: Iterable<string>,
  count = 3,
  always = false,
): string[] {
  const plain = comparedName(asked)
  const others = [...new Set(names)].map((name) => ({ name, spelled: comparedName(name) }))
  const near = others.flatMap(({ name, spelled }) => {
    const apart = apartWhereNear(plain, spelled)
    return apart === undefined ? [] : [{ name, apart }]
  })
  const ranked =
    near.length > 0 || !always
      ? near
      : others.map(({ name, spelled }) => ({ name, apart: shareApart(plain, spelled) }))
  // Of two that are as far apart the one that was given first comes first.
  return ranked
    .sort((a, b) => a.apart - b.apart)
    .slice(0, count)
    .map(({ name }) => name)
}

/** Of some things those with the names that `nearestNames` finds, the nearest first, and each of those that share one. */
export function nearestNamed<Thing extends { readonly name: string }>(
  asked: string,
  things: readonly Thing[],
  count = 3,
  always = false,
): readonly Thing[] {
  const names = things.map(({ name }) => name)
  return nearestNames(asked, names, count, always).flatMap((name) =>
    things.filter((each) => each.name === name),
  )
}

/** `a, b and c`, for a message. */
export function listed(names: readonly string[], joiner = 'and'): string {
  if (names.length < 2) return names.join('')
  return `${names.slice(0, -1).join(', ')} ${joiner} ${names[names.length - 1]}`
}
