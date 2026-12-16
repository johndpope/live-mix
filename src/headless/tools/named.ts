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

/**
 * The entry with this id or this name, also with the folders it is in before it.
 * Undefined for a text that is neither. Of several with one name, one that is
 * `out` is taken only where all of them are.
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
  const [, path, name] = WRITTEN.exec(LEFT_IN.test(text) ? text : text.replace(ENDING, '')) ?? []
  if (name === undefined) return undefined
  const called = (within?: Within) =>
    library.search({ text: name, named: name, limit: Infinity, within })
  let { hits } = await called(path ? { path } : undefined)
  // Folders are written as they lie in the one that was named, or with the way to that before them.
  const place = path && hits.length === 0 ? inNamed(library, namesIn(path)) : undefined
  if (place) hits = (await called(place)).hits
  if (hits.length === 0) return undefined
  const [{ entry }, ...others] = [...hits].sort(
    (a, b) => Number(isOut(a.entry)) - Number(isOut(b.entry)),
  )
  if (others.length === 0) return { entry }
  const told = others
    .slice(0, OTHERS)
    .map((other) => `${other.entry.id} in ${quoted(folderOf(library, other.entry))}`)
  const more = others.length > OTHERS ? [`${others.length - OTHERS} more`] : []
  return {
    entry,
    said: `${counted(hits.length, 'sound')} are called ${quoted(name)}, and the one in ${quoted(folderOf(library, entry))} was taken. The others: ${[...told, ...more].join(', ')}`,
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

/** Where an entry lies. An instrument that names make has no file, and lies where its recordings do. */
export function placesOf(library: ToolLibrary, entry: LibraryEntry): readonly SoundPlace[] {
  const isMade = entry.type === 'instrument' && entry.places.length === 0
  return (isMade ? library.get(entry.zones[0].sound) : undefined)?.places ?? entry.places
}

/** The folder an entry lies in, as its place says it: the folders over it, or the named one where there are none. */
export function folderOf(library: ToolLibrary, entry: LibraryEntry): string {
  const places = placesOf(library, entry)
  const place = places.find(({ away }) => !away) ?? places.at(0)
  if (!place) return ''
  const over = place.path.slice(0, Math.max(0, place.path.lastIndexOf('/')))
  if (over !== '') return over
  return library.folders().find(({ id }) => id === place.folder)?.name ?? ''
}
