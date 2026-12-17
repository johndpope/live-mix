// The sound of a library that a call means. It is named by its id, which every
// answer gives, by what it is called, as a person says it, or by where it lies.
// A name that is only like one is no name: whoever looks for a sound has
// `find_sounds`.

import { isId } from '../../library/entry'
import { type SoundQuery } from '../../library/search'
import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { plainName } from '../names'
import { counted, quoted } from '../say'
import { type LibraryFolder, type ToolLibrary } from './library'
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

/** A place in a library as a search takes it. */
export type Within = NonNullable<SoundQuery['within']>

/** What a name led to, with what there is to say of the choice, or why it led nowhere. */
export type NamedEntry =
  | { readonly entry: LibraryEntry; readonly said?: string }
  | { readonly wrong: string; readonly near: readonly string[] }

/** How the name of a file ends that has a sound in it, or an instrument. */
const ENDING =
  /\.(?:wave?|bwf|aif[cf]?|flac|caf|mp3|m4a|aac|og[ga]|opus|wma|sfz|dspreset|exs|ad[gv])$/i
/** The one ending that the library leaves in what it calls a sound (`readName`). */
const LEFT_IN = /\.oga$/i
/** A name, with the folders it is in where they are written before it. */
const WRITTEN = /^(?:(.*)[\\/])?([^\\/]+)$/s
/** A place that can be nothing else: in a home folder, from the top of a disk, or from where one is. */
const PLACE = /^(?:~|\.{0,2}[\\/]|[a-z]:[\\/])/i
/** How many others of one name are told of. */
const OTHERS = 3

const withNoEnding = (text: string): string =>
  LEFT_IN.test(text) ? text : text.replace(ENDING, '')

/** A folder that was named to a library. */
type Root = Pick<LibraryFolder, 'id' | 'path'>

/** The names on the way to a place from the top of its disk: the folders, and the file. */
const wayTo = (roots: readonly Root[], { folder, path }: SoundPlace): readonly string[] =>
  stepsIn(`${roots.find(({ id }) => id === folder)?.path ?? folder}/${path}`)

/**
 * What of a library is called this, the nearest first: also with the folders it
 * is in before it. Where something is written just as it was asked for, what is
 * written in another way is not meant. What has other signs than the name, or
 * than a folder before it, is meant where nothing has the same, and not at all
 * where the name is to be read just so.
 */
export async function entriesNamed(
  library: ToolLibrary,
  asked: string,
  writings: readonly Writing[] = AS_SAID,
): Promise<readonly LibraryEntry[]> {
  const text = asked.trim()
  const [, path, name] = WRITTEN.exec(withNoEnding(text)) ?? []
  if (name === undefined) return []
  // Each is looked for on its disk whenever it is asked which there are.
  const roots = path ? library.folders() : []
  // Folders are written as they lie in the one that was named, or with the way to that before them.
  const places = path ? [{ path }, ...inNamed(roots, namesIn(path))] : [undefined]
  async function lyingThere(named?: string): Promise<readonly LibraryEntry[]> {
    const query = { text: named, named, limit: Infinity }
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
  const like = surestBy(likeOneByOne(steps, writings))
  return like.length > 0 ? like : called
}

/**
 * The entry with this id or this name. Undefined for a text that is neither. Of
 * several with one name, one that was rejected is taken only where all of them were.
 */
export async function entryNamed(
  library: ToolLibrary,
  asked: string,
  isOut: (entry: LibraryEntry) => boolean = () => false,
  writings: readonly Writing[] = AS_SAID,
): Promise<NamedEntry | undefined> {
  const text = asked.trim()
  if (isId(text)) {
    const entry = library.get(text)
    return entry ? { entry } : { wrong: `the library has nothing with the id ${text}`, near: [] }
  }
  const entries = await entriesNamed(library, text, writings)
  if (entries.length === 0) return undefined
  const entry = entries.find((each) => !isOut(each)) ?? entries[0]
  const others = entries.filter((each) => each !== entry)
  if (others.length === 0) return { entry }
  const left = others.filter((each) => !isOut(each))
  const told = left
    .slice(0, OTHERS)
    .map((other) => `${other.id} in ${quoted(folderOf(library, other))}`)
  const more = left.length > OTHERS ? [`${left.length - OTHERS} more`] : []
  const out = others.length - left.length
  const [name] = withNoEnding(text).split(/[\\/]/).slice(-1)
  return {
    entry,
    said: [
      `${counted(others.length + 1, 'sound')} are called ${quoted(name)}, and the one in ${quoted(folderOf(library, entry))} was taken`,
      ...(told.length > 0 ? [`The others: ${[...told, ...more].join(', ')}`] : []),
      ...(out > 0 ? [`${out} more ${out === 1 ? 'was' : 'were'} rejected`] : []),
    ].join('. '),
  }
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

/**
 * Each folder that was named and begins a path, with the way from there. It is
 * meant by its whole path, and by the end of that: the longest first, and of
 * those the one that is written so.
 */
export function inNamed(roots: readonly Root[], names: readonly string[]): readonly Within[] {
  const folders = roots.map(({ id, path }) => ({ id, its: namesIn(path) }))
  return names.flatMap((_, index) => {
    const start = names.slice(0, names.length - index)
    const path = names.slice(start.length).join('/')
    const sureOf = likenessTo(start, AS_SAID)
    return folders
      .filter(({ its }) => compared(its).endsWith(compared(start)))
      .sort((a, b) => sureOf(b.its) - sureOf(a.its))
      .map(({ id }) => ({ folder: id, path }))
  })
}

/** The path of the folder over something, or nothing where that is the top. */
export const upFrom = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')))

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

/** The folder an entry lies in, as its place says it: the folders over it, or the named one where there are none. */
export function folderOf(library: ToolLibrary, entry: LibraryEntry): string {
  const [place] = liesIn(placesOf(library, entry))
  if (!place) return ''
  const over = upFrom(place.path)
  if (over !== '') return over
  return library.folders().find(({ id }) => id === place.folder)?.name ?? ''
}
