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

const NAME = /^[\p{L}\p{N}](?:[\p{L}\p{N} _.'&+-]*[\p{L}\p{N}_'+])?$/u

/** Whether `text` can name a part, a section, a layer and so on. */
export function isName(text: string): boolean {
  return text.length <= MAX_NAME && NAME.test(text) && !REFUSED_KEYS.includes(text)
}

/** What `isName` asks for, for a message. */
export const NAME_RULE =
  "a name starts with a letter or a digit and holds letters, digits, spaces and - _ . ' & +, 48 characters at most"

/** Letters and digits alone, in lower case, without accents: how two spellings are compared. */
export function plainName(text: string): string {
  return text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

/** The least number of letters put in, taken out, changed or swapped with the next to make `a` into `b`. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0
  let before: number[] = []
  let last = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1
      let least = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + same)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        least = Math.min(least, before[j - 2] + 1)
      }
      row.push(least)
    }
    before = last
    last = row
  }
  return last[b.length]
}

/** How unlike two spellings are, 0 for the same and 1 for nothing in common. */
function unlike(asked: string, name: string): number {
  const a = plainName(asked)
  const b = plainName(name)
  if (a === b) return 0
  if (a === '' || b === '') return 1
  // One or two letters are in many words by chance.
  if (b.length < 3 && a.length > b.length + 1 && !a.startsWith(b)) return 1
  const apart = editDistance(a, b) / Math.max(a.length, b.length)
  // A word of it, or its beginning, is as good as a near spelling.
  const held = b.startsWith(a) || a.startsWith(b) ? 0.3 : b.includes(a) || a.includes(b) ? 0.4 : 1
  return Math.min(apart, held)
}

/**
 * Of `names`, the ones spelled most like `asked`, the nearest first. Names
 * with nothing in common with it are left out, unless `always` asks for some
 * answer all the same: a model is better served by what there is than by
 * nothing.
 */
export function nearestNames(
  asked: string,
  names: Iterable<string>,
  count = 3,
  always = false,
): string[] {
  const ranked = [...new Set(names)]
    .map((name, index) => ({ name, index, apart: unlike(asked, name) }))
    .sort((a, b) => a.apart - b.apart || a.index - b.index)
  const near = ranked.filter((entry) => entry.apart <= 0.6)
  return (near.length > 0 || !always ? near : ranked).slice(0, count).map((entry) => entry.name)
}

/** `a, b and c`, for a message. */
export function listed(names: readonly string[], joiner = 'and'): string {
  if (names.length < 2) return names.join('')
  return `${names.slice(0, -1).join(', ')} ${joiner} ${names[names.length - 1]}`
}
