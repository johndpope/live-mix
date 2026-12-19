// The sound of a library that a call means. It is named by its id, which every
// answer gives, by what it is called, as a person says it, or by where it lies.
// A name that is only like one is no name: whoever looks for a sound has
// `find_sounds`.

import { isId } from '../../library/entry'
import { versionName } from '../../library/instruments/own-file'
import { upFrom, type Within } from '../../library/search-within'
import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { plainName } from '../names'
import { counted, quoted } from '../say'
import { type LibraryRoot, namedFolders, type OwnVersion, type ToolLibrary } from './library'
import {
  AS_SAID,
  composed,
  JUST_SO,
  likenessTo,
  likeOneByOne,
  stepsIn,
  surest,
  WITH_GAPS,
  type Writing,
} from './likeness'

/** What a name led to, with what there is to say of the choice, or why it led nowhere. */
export type NamedEntry =
  | { readonly entry: LibraryEntry; readonly said?: string }
  | { readonly wrong: string; readonly near: readonly string[] }

/** How the name of a file ends that has a sound in it, or an instrument. */
const ENDING =
  /\.(?:wave?|bwf|aif[cf]?|flac|caf|mp3|m4a|aac|og[ga]|opus|wma|sfz|dspreset|exs|ad[gv])$/i
/** A name, with the folders it is in where they are written before it. */
const WRITTEN = /^(?:(.*)[\\/])?([^\\/]+)$/s
/** A place that can be nothing else: in a home folder, from the top of a disk, or from where one is. */
const PLACE = /^(?:~|\.{0,2}[\\/]|[a-z]:[\\/])/i
/** How many others of one name are told of. */
const OTHERS = 3

/** The name of a file without what says which kind of file it is. */
export const withNoEnding = (text: string): string => text.replace(ENDING, '')

/** A folder that was named to a library. */
type Root = Pick<LibraryRoot, 'id' | 'path'>

/** The names on the way to a place from the top of its disk: the folders, and the file. */
const wayTo = (roots: readonly Root[], { folder, path }: SoundPlace): readonly string[] =>
  stepsIn(`${roots.find(({ id }) => id === folder)?.path ?? folder}/${path}`)

/**
 * What of a library is called this, the nearest first: also with the folders it
 * is in before it. Where something is written just as it was asked for, what is
 * written in another way is not meant. What has other signs than the name, or
 * than a folder before it, is meant where nothing has the same, and not at all
 * where the name is to be read just so. What has a file that is called this
 * comes after what is called so itself: one sound can lie in a library under
 * several names, and be given another. With a `type` it is one of those alone.
 */
export async function entriesNamed(
  library: ToolLibrary,
  asked: string,
  writings: readonly Writing[] = AS_SAID,
  type?: LibraryEntry['type'],
): Promise<readonly LibraryEntry[]> {
  const text = asked.trim()
  const [, path, name] = WRITTEN.exec(withNoEnding(text)) ?? []
  if (name === undefined) return []
  const roots = path ? namedFolders(library) : []
  // Folders are written as they lie in the one that was named, or with the way to that before them.
  const places = path ? [{ path }, ...inNamed(roots, namesIn(path))] : [undefined]
  async function lyingThere(named?: string): Promise<readonly LibraryEntry[]> {
    const query = { text: named, named, type, limit: Infinity }
    const found = await Promise.all(places.map((within) => library.search({ ...query, within })))
    return [...new Set(found.flatMap(({ hits }) => hits.map(({ entry }) => entry)))]
  }

  const called = await lyingThere(name)
  if (path && isFileName(text)) {
    // A file is meant whatever its sound is called. What is only a part of it is not.
    const isAt = likenessTo(stepsIn(text), [composed])
    const isIt = (entry: LibraryEntry): number =>
      Math.max(0, ...entry.places.map((each) => (each.stretch ? 0 : isAt(wayTo(roots, each)))))
    const known = surest(called, isIt)
    const files = known.length > 0 ? known : surest(await lyingThere(), isIt)
    if (files.length > 0) return files
  }
  const steps = stepsIn(withNoEnding(text))
  const surestBy = (sureOf: (way: readonly string[]) => number): readonly LibraryEntry[] =>
    surest(called, (entry) => {
      const lies = path ? placesOf(library, entry).map((each) => wayTo(roots, each)) : [[]]
      return Math.max(...lies.map((way) => sureOf([...way.slice(0, -1), entry.name])))
    })
  const found = surestBy(likenessTo(steps, writings, WITH_GAPS))
  if (found.length > 0 || writings === JUST_SO) return found
  const files = withFile(library, text, called)
  if (files.length > 0) return files
  const like = surestBy(likeOneByOne(steps, writings))
  return like.length > 0 ? like : called
}

/** Whether something is not to be offered. */
type IsOut = (entry: LibraryEntry) => boolean

/**
 * The entry with this id or this name. Undefined for a text that is neither. Of
 * several with one name, one that was rejected is taken only where all of them were.
 */
export async function entryNamed(
  library: ToolLibrary,
  asked: string,
  isOut: IsOut = () => false,
  writings: readonly Writing[] = AS_SAID,
): Promise<NamedEntry | undefined> {
  const text = asked.trim()
  if (isId(text)) return withId(library, text)
  const own = library.instruments?.named(text)
  const entries = await entriesNamed(library, text, writings)
  if (own && 'entry' in own && isMeant(own, { text, entries, isOut, writings })) {
    return { entry: own.entry }
  }
  if (entries.length > 0) {
    // Whoever writes where a file lies means that one, whatever its sound is called.
    const isWhere = isFileName(text) && /[\\/]/.test(text)
    return (isWhere ? oneOf : takenOf)(library, text, entries, isOut)
  }
  return own && 'wrong' in own ? { wrong: own.wrong, near: [] } : undefined
}

/**
 * Whether a name means the instrument that was made here under it, and nothing
 * else that is called so: whoever made it gave it that name. One that was
 * rejected comes after what was not, and one with another sign after what has
 * the same.
 */
function isMeant(
  { name, version, entry }: Extract<OwnVersion, { readonly entry: unknown }>,
  its: {
    readonly text: string
    readonly entries: readonly LibraryEntry[]
    readonly isOut: IsOut
    readonly writings: readonly Writing[]
  },
): boolean {
  const { text, entries, isOut, writings } = its
  const isCalled = likenessTo([text], writings)
  const isSo = [name, versionName(name, version)].some((each) => isCalled([each]) > 0)
  if (!isSo && writings === JUST_SO) return false
  return !entries.some(
    (each) => (isOut(entry) && !isOut(each)) || (!isSo && isCalled([each.name]) > 0),
  )
}

/** The recording with this id or this name. */
export async function recordingNamed(
  library: ToolLibrary,
  asked: string,
  isOut: IsOut = () => false,
): Promise<NamedEntry | undefined> {
  const text = asked.trim()
  if (isId(text)) {
    const its = withId(library, text)
    return 'entry' in its && its.entry.type !== 'sound' ? undefined : its
  }
  const entries = await entriesNamed(library, text, AS_SAID, 'sound')
  return entries.length === 0 ? undefined : takenOf(library, text, entries, isOut)
}

function withId(library: ToolLibrary, id: string): NamedEntry {
  const entry = library.get(id)
  if (!entry) return { wrong: `the library has nothing with the id ${id}`, near: [] }
  // One that files named by note make has another id as soon as its recordings change.
  return entry.id === id
    ? { entry }
    : {
        entry,
        said: `${id} is ${entry.id} ${quoted(entry.name)} now, since its recordings or their notes have changed`,
      }
}

/** What is called by a text that can have folders before it. */
const lastIn = (text: string): string => withNoEnding(text).split(/[\\/]/).at(-1) ?? ''

/** The one that is taken of all that a name leads to. Where it is only that of a file, that is said. */
function takenOf(
  library: ToolLibrary,
  text: string,
  entries: readonly LibraryEntry[],
  isOut: IsOut,
): NamedEntry {
  const name = lastIn(text)
  const isCalled = entries.some((each) => plainName(each.name) === plainName(name))
  if (isCalled || entries.length > 1) {
    return oneOf(library, text, entries, isOut, isCalled ? 'are' : 'have a file')
  }
  const [entry] = entries
  return {
    entry,
    said: `${quoted(name)} is a file of what the library calls ${quoted(entry.name)}`,
  }
}

/** The same, with what there is to say of the others. */
function oneOf(
  library: ToolLibrary,
  asked: string,
  entries: readonly LibraryEntry[],
  isOut: IsOut,
  are: 'are' | 'have a file' = 'are',
): NamedEntry {
  const entry = entries.find((each) => !isOut(each)) ?? entries[0]
  const others = entries.filter((each) => each !== entry)
  if (others.length === 0) return { entry }
  const left = others.filter((each) => !isOut(each))
  const those = left.slice(0, OTHERS)
  const folderIn = foldersOf(library)
  /** Where one lies: its folder, and its file as well where another of those that are told lies beside it. */
  const lies = (one: LibraryEntry): string => {
    const folder = folderIn(one)
    const isBesideAnother = [entry, ...those].some(
      (other) => other !== one && folderIn(other) === folder,
    )
    return `${quoted(folder)}${isBesideAnother ? ` as ${quoted(fileOf(library, one))}` : ''}`
  }
  const told = those.map((other) => `${other.id} in ${lies(other)}`)
  const more = left.length > OTHERS ? [`${left.length - OTHERS} more`] : []
  const out = others.length - left.length
  return {
    entry,
    said: [
      `${counted(others.length + 1, 'sound')} ${are} called ${quoted(lastIn(asked))}, and the one in ${lies(entry)} was taken`,
      ...(told.length > 0 ? [`The others: ${[...told, ...more].join(', ')}`] : []),
      ...(out > 0 ? [`${out} more ${out === 1 ? 'was' : 'were'} rejected`] : []),
    ].join('. '),
  }
}

/** Those that have a file which is called so, whatever the library calls them. */
function withFile(
  library: ToolLibrary,
  text: string,
  called: readonly LibraryEntry[],
): readonly LibraryEntry[] {
  const roots = namedFolders(library)
  const isCalled = likenessTo(stepsIn(withNoEnding(text)), AS_SAID, WITH_GAPS)
  return surest(called, ({ places }) =>
    Math.max(
      0,
      ...places.map((each) => (each.stretch ? 0 : isCalled(wayTo(roots, each).map(withNoEnding)))),
    ),
  )
}

/** Whether a text is the name of a file, by how it ends. */
export const isFileName = (text: string): boolean => ENDING.test(text)

/** Whether a text can only be the place of a file, by how it begins. */
export const isPlace = (text: string): boolean => PLACE.test(text.trim())

/** The names that a path is made of. */
export const namesIn = (path: string): string[] =>
  path.split(/[\\/]/).filter((name) => plainName(name) !== '')

/** The names of a path as they are compared, with a slash before each. */
export const compared = (names: readonly string[]): string =>
  names.map((name) => `/${plainName(name)}`).join('')

/** The folders that were named and begin a path, the likeliest first, and the way from there. */
interface Begun {
  readonly path: string
  readonly roots: readonly { readonly id: string; readonly sure: number }[]
}

/**
 * Those for each start of a path, the longest first. A folder is meant by its whole path, and by
 * the end of that. What is asked for from the top of a disk is one path alone.
 */
function begunBy(roots: readonly Root[], names: readonly string[], isFromTop = false): Begun[] {
  const top = isFromTop ? stepsIn('/') : []
  const folders = roots.map(({ id, path }) => ({ id, its: namesIn(path) }))
  return names.flatMap((_, index) => {
    const start = names.slice(0, names.length - index)
    const sureOf = likenessTo([...top, ...start], AS_SAID)
    const some = folders
      .filter(({ its }) => compared(its).endsWith(compared(start)))
      .map(({ id, its }) => ({ id, sure: sureOf([...top, ...its]) }))
      .sort((a, b) => b.sure - a.sure)
    return some.length === 0 ? [] : [{ path: names.slice(start.length).join('/'), roots: some }]
  })
}

/** Each folder that was named and begins a path, with the way from there. */
export const inNamed = (roots: readonly Root[], names: readonly string[]): readonly Within[] =>
  begunBy(roots, names).flatMap(({ path, roots: its }) =>
    its.map(({ id }) => ({ folder: id, path })),
  )

/**
 * Where a name can lead, the likeliest first: from the folders that were named and begin it, and
 * at last to any folder that is called so. Two that were named and are called the same are meant
 * together, unless only one of them is written as it was asked for.
 */
export const placesMeant = (roots: readonly Root[], asked: string): readonly Within[] => {
  const names = namesIn(asked)
  const begun = begunBy(roots, names, /^\s*[\\/]/.test(asked))
  return [
    ...begun.map(({ path, roots: its }) => {
      const [first, ...others] = its.filter(({ sure }) => sure === its[0].sure).map(({ id }) => id)
      return { folder: others.length === 0 ? first : [first, ...others], path }
    }),
    { path: names.length === 0 ? asked : names.join('/') },
  ]
}

export { upFrom, type Within }

/** Where something is. A library keeps the places that a file has left, and those count where it is in no other. */
export function liesIn(places: readonly SoundPlace[]): readonly SoundPlace[] {
  const there = places.filter(({ away }) => !away)
  return there.length > 0 ? there : places
}

const isBeside = (a: SoundPlace, b: SoundPlace): boolean =>
  a.folder === b.folder && upFrom(a.path) === upFrom(b.path)

/**
 * Where an entry lies. An instrument that names make has no file, and lies in
 * the folder that all of its recordings are in: one of them can be elsewhere too.
 */
export function placesOf(library: ToolLibrary, entry: LibraryEntry): readonly SoundPlace[] {
  if (entry.type !== 'instrument' || entry.places.length > 0) return entry.places
  const [first, ...others] = entry.zones.map(({ sound }) => library.get(sound)?.places ?? [])
  if (first.length < 2) return first
  return first.filter((place) =>
    others.every((places) => places.some((each) => isBeside(each, place))),
  )
}

/** What the file of an entry is called, or the entry where it has none. */
const fileOf = (library: ToolLibrary, entry: LibraryEntry): string =>
  liesIn(placesOf(library, entry)).at(0)?.path.split('/').at(-1) ?? entry.name

/** What names the file of an entry and no other: the folder it lies in, and the file. */
export const placeOf = (library: ToolLibrary, entry: LibraryEntry): string =>
  `${folderOf(library, entry)}/${fileOf(library, entry)}`

/**
 * Tells the folder that each entry lies in, as its place says it: the folders over it, or the
 * named one where there are none. It is for as long as one answer is made: to ask which folders
 * were named is to look at each of them on its disk, so that is asked once for all entries.
 */
export function foldersOf(library: ToolLibrary): (entry: LibraryEntry) => string {
  let named: ReadonlyMap<string, string> | undefined
  return (entry) => {
    const [place] = liesIn(placesOf(library, entry))
    if (!place) return ''
    const over = upFrom(place.path)
    if (over !== '') return over
    named ??= new Map(namedFolders(library).map(({ id, name }) => [id, name]))
    return named.get(place.folder) ?? ''
  }
}

/** The same for one entry. Whoever asks of many takes `foldersOf`. */
export const folderOf = (library: ToolLibrary, entry: LibraryEntry): string =>
  foldersOf(library)(entry)
