// How surely a name or a path is that of something in a library. An answer
// writes it as it lies, and most come back like that. A person writes it in
// another case, and with something else between its words. And a sign can be all
// that tells two of them apart: the sharp of a note, or the minus of an octave.

/** A name as it is compared. */
export type Writing = (name: string) => string

/** Sign for sign. A letter with its accent is one letter, in whichever way a disk writes it. */
export const composed: Writing = (name) => name.normalize('NFC')

/** But for its case, and for what is left out here. A name of nothing else is told from others by that. */
const inSmall =
  (leaving: Writing): Writing =>
  (name) =>
    leaving(composed(name).toLowerCase()) || composed(name)

/** But for what stands between its words, which every dash is taken for. */
const spelled = inSmall((name) => name.replace(/[\s_-]+/g, ' ').trim())

/**
 * The same, where a dash counts that stands between no two words: at an end,
 * and as the minus before a number, or before the sign for one in the name of
 * a series.
 */
const worded = inSmall((name) =>
  name
    .replace(/[\s_]+/g, ' ')
    .trim()
    .replace(/(.)-+(?![-\d#]|$)/g, '$1 ')
    .replace(/ +/g, ' '),
)

/** The same with nothing between its words, and no accents. A space that keeps two numbers apart stays. */
const signed: Writing = (name) =>
  worded(name)
    .replace(/(\d) (?=\d)/g, '$1_')
    .replace(/ /g, '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')

/** As a piece takes a name, the surest first. After these it takes one that has other signs. */
export const AS_SAID: readonly Writing[] = [composed, spelled]
/** Where a name with a sign too many or too few is that of nothing. */
export const JUST_SO: readonly Writing[] = [composed, worded, signed]

/** The top of a disk, as it stands before the names of a path that begins there. */
const TOP = '/'

/** The names of a path. What says in another way where it begins is none. */
export const stepsIn = (path: string): readonly string[] => [
  ...(/^[\\/]/.test(path) ? [TOP] : []),
  ...path.split(/[\\/]/).filter((name) => !/^(?:~|\.{0,2})$/.test(name)),
]

const withoutTop = (names: readonly string[]): readonly string[] =>
  names[0] === TOP ? names.slice(1) : names

/** Whether the names on the way to something are those that were asked for. */
type Fit = (way: readonly string[], asked: readonly string[]) => boolean

/** What was asked for is the end of the way, and all of it where that begins at the top of a disk. */
const isEnd: Fit = (way, asked) =>
  asked.every((name, index) => name === way[way.length - asked.length + index])
/** The same for what begins there and lies further down. */
const isLower: Fit = (way, asked) => isEnd(way, withoutTop(asked))
/** The last name is the same, and each folder is on the way by some words of what it is called. */
const isAmong: Fit = (way, asked) =>
  way.at(-1) === asked.at(-1) &&
  withoutTop(asked)
    .slice(0, -1)
    .every((words) => way.slice(0, -1).some((folder) => ` ${folder} `.includes(` ${words} `)))

/** By the whole path, or by the end of that, as an answer writes it. */
const TO_ITS_END: readonly Fit[] = [isEnd, isLower]
/** Also with folders left out before the last name. */
export const WITH_GAPS: readonly Fit[] = [...TO_ITS_END, isAmong]

/**
 * How like a way is to the names that were asked for, each by itself. The last
 * one counts for ten in each writing in which it fits, and all of the folders
 * before it for less than one. So where one name is written otherwise than it
 * lies the others still say which way is meant.
 */
export function likeOneByOne(
  asked: readonly string[],
  writings: readonly Writing[],
): (way: readonly string[]) => number {
  const [folders, last] = [asked.slice(0, -1), asked.slice(-1)]
  const most = writings.length * (folders.length + 1)
  /** In how many writings these are among some others, added up. */
  const sumOf = (names: readonly string[], others: readonly string[]): number =>
    names.flatMap((name) =>
      writings.filter((written) => others.some((each) => written(each) === written(name))),
    ).length
  return (way) => 10 * sumOf(last, way.slice(-1)) + sumOf(folders, way.slice(0, -1)) / most
}

/**
 * How surely something is meant by the names that were asked for, from those on
 * the way to it: the more, the earlier the writing in which all of them fit. Of
 * those that fit in the same one the last name tells which is meant, then the
 * fit, and at last the folders. 0 where they fit in none.
 */
export function likenessTo(
  asked: readonly string[],
  writings: readonly Writing[],
  fits: readonly Fit[] = TO_ITS_END,
): (way: readonly string[]) => number {
  const wanted = writings.map((written) => asked.map(written))
  const likeEach = likeOneByOne(asked, writings)
  return (way) => {
    const last = way.at(-1)
    if (last === undefined || asked.length === 0) return 0
    for (const [index, written] of writings.entries()) {
      if (written(last) !== wanted[index].at(-1)) continue
      const names = way.map(written)
      const fit = fits.findIndex((isFit) => isFit(names, wanted[index]))
      // There are fewer than ten writings, and fewer than ten fits.
      if (fit >= 0) return 100 * (writings.length - index) + fits.length - fit + likeEach(way)
    }
    return 0
  }
}

/** Those of some things that are meant the most surely. None where nothing is. */
export function surest<T>(all: readonly T[], sureOf: (each: T) => number): readonly T[] {
  const sure = all.map(sureOf)
  const most = sure.reduce((one, other) => Math.max(one, other), 0)
  return most === 0 ? [] : all.filter((_, index) => sure[index] === most)
}
