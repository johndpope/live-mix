// The sound of a library that a call means. It is named by its id, which every
// answer gives, by what it is called, as a person says it, or by where it lies.
// A name that is only like one is no name: whoever looks for a sound has
// `find_sounds`.

import { isId } from '../../library/entry'
import { type SoundQuery } from '../../library/search'
import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { plainName } from '../names'
import { counted, quoted } from '../say'
import { type ToolLibrary } from './library'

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

/** A name as it is written, but for its case and what stands between its words. */
const spelled = (name: string): string =>
  name
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s_-]+/g, ' ')
    .trim()

/**
 * How surely a name is the one that was asked for: 2 where it is the same sign
 * for sign, 1 where only its case and what stands between its words are other.
 * A search reads no signs, and finds a C#3 for a C3 as well: that is 0.
 */
export function likeness(name: string, asked: string): number {
  if (name.normalize('NFC') === asked.normalize('NFC')) return 2
  return spelled(name) === spelled(asked) ? 1 : 0
}

/**
 * What of a library is called this, the nearest first: also with the folders it
 * is in before it. Where something is written just as it was asked for, what is
 * written in another way is not meant.
 */
export async function entriesNamed(
  library: ToolLibrary,
  asked: string,
): Promise<readonly LibraryEntry[]> {
  const [, path, name] = WRITTEN.exec(withNoEnding(asked.trim())) ?? []
  if (name === undefined) return []
  const called = (within?: Within) =>
    library.search({ text: name, named: name, limit: Infinity, within })
  let { hits } = await called(path ? { path } : undefined)
  // Folders are written as they lie in the one that was named, or with the way to that before them.
  const place = path && hits.length === 0 ? inNamed(library, namesIn(path)) : undefined
  if (place) hits = (await called(place)).hits
  const most = Math.max(...hits.map(({ entry }) => likeness(entry.name, name)))
  return hits.flatMap(({ entry }) => (likeness(entry.name, name) === most ? [entry] : []))
}

/**
 * The entry with this id or this name. Undefined for a text that is neither. Of
 * several with one name, one that was rejected is taken only where all of them were.
 */
export async function entryNamed(
  library: ToolLibrary,
  asked: string,
  isOut: (entry: LibraryEntry) => boolean = () => false,
): Promise<NamedEntry | undefined> {
  const text = asked.trim()
  if (isId(text)) {
    const entry = library.get(text)
    return entry ? { entry } : { wrong: `the library has nothing with the id ${text}`, near: [] }
  }
  const entries = await entriesNamed(library, text)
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

/** A folder that was named, and the way from there. It is meant by its whole path, and by the end of that. */
export function inNamed(library: ToolLibrary, names: readonly string[]): Within | undefined {
  const folders = library.folders().map(({ id, path }) => ({ id, path: compared(namesIn(path)) }))
  for (let count = names.length; count > 0; count -= 1) {
    const start = compared(names.slice(0, count))
    const folder = folders.find(({ path }) => path.endsWith(start))
    if (folder) return { folder: folder.id, path: names.slice(count).join('/') }
  }
  return undefined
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
