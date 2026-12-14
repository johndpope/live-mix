// The files in a folder that say how sounds fit together. Such a file names
// others by their paths, and somebody else wrote it: it can name whatever they
// like. So each path goes through the one gate into the folder, and what lies
// outside is not opened and is said.

import { HEARING_VERSION } from '../../library/hear/index'
import { UNREADABLE, type SoundLibrary } from '../../library/library'
import { type MadeInstrument, type NamedSound } from '../../library/instrument-host'
import { directoryOf, readInstrumentFile } from '../../library/sets'
import { type LibrarySound, type SoundPlace } from '../../library/types'
import { openInside } from './inside'
import { notOpened, type FileStamp, type Passed, type Reader, type Unread } from './read-file'
import { shown } from './scan-report'
import { type InstrumentFile } from './store'

/** A folder while its files are read into a library. */
export interface OpenFolder {
  readonly library: SoundLibrary
  readonly reader: Reader
  /** What its places are known by. */
  readonly folder: string
  /** Its whole path. */
  readonly root: string
  readonly signal: AbortSignal
}

/** An instrument's file that was read, and what it makes of the sounds that are there. */
export interface ReadInstrument {
  readonly place: SoundPlace
  readonly made: MadeInstrument
  readonly file: InstrumentFile
}

/**
 * How much is kept of the names of what is lacking, in signs. Each is looked
 * for again with every scan, and somebody could name half a million.
 */
const MOST_LACKED = 10_000

/** The kind of an instrument's file by how its name ends, or undefined for any other file. */
export function instrumentKind(path: string): 'sfz' | 'dspreset' | undefined {
  const [, kind] = /\.(sfz|dspreset)$/i.exec(path) ?? []
  return kind?.toLowerCase() as 'sfz' | 'dspreset' | undefined
}

/**
 * Reads an instrument's file. Its sounds have been read before it. `hear` takes
 * in one that was not looked for, such as one with another ending to its name.
 */
export async function readInstrument(
  { library, reader, folder, root, signal }: OpenFolder,
  path: string,
  hear: (place: SoundPlace) => Promise<void>,
): Promise<ReadInstrument | Passed> {
  const text = await reader.text(root, path, { signal })
  if ('passed' in text) return text
  const from = directoryOf(path)
  const given = new Map<string, FileStamp>()
  const lacked: string[] = []
  let room = MOST_LACKED
  let outside: string | undefined
  const without = (named: string, passed: Unread): undefined => {
    room -= named.length
    if (room >= 0) lacked.push(named)
    if (passed === 'outside') outside ??= shown(named)
  }

  const include = async (named: string): Promise<string | undefined> => {
    const found = await reader.text(root, named, { from, signal })
    if ('passed' in found) return without(named, found.passed)
    given.set(found.file.path, found.file)
    return found.made
  }
  const sound = async ({ name, beside }: NamedSound): Promise<LibrarySound | undefined> => {
    const named = beside ?? name
    signal.throwIfAborted()
    const found = await openInside(root, named, from)
    if ('refused' in found) return without(named, notOpened(found.refused).passed)
    const { path, size, changedMs } = found
    const place = { folder, path, size, changedMs }
    const before = library.get(library.known(place) ?? '')
    // One that is in the listing has been heard anew by now. One that is hidden is in none.
    const isOld = before?.type === 'sound' && before.heard.version < HEARING_VERSION
    if (library.known(place) === undefined || isOld) await hear(place)
    const id = library.known(place)
    // It can be there and not be read: a kind that needs ffmpeg, or one that may not be opened.
    if (id === undefined) return without(named, 'unreadable')
    given.set(path, { path, size, changedMs })
    const entry = id === UNREADABLE ? undefined : library.get(id)
    return entry?.type === 'sound' ? entry : undefined
  }
  const kind = instrumentKind(path) ?? 'sfz'
  const name = path.slice(path.lastIndexOf('/') + 1, -1 - kind.length)
  const made = await readInstrumentFile(text.made, kind, { include, sound }, name)
  return {
    place: { folder, ...text.file, path },
    made,
    file: {
      ...{ folder, path, given: [...given.values()], lacked },
      ...(outside && { outside }),
    },
  }
}

/** The files that are in a folder now. */
export interface Listing {
  readonly root: string
  /** By their paths. What is hidden is in no listing, and an instrument can name it all the same. */
  readonly files: ReadonlyMap<string, FileStamp>
  /** Whether a file of such a name and such a size is read here. */
  readonly isRead: (file: FileStamp) => boolean
  /** The names of those that are, as `nameOf` gives them. */
  readonly names: ReadonlySet<string>
}

/** The name of a file without the folders it lies in. An instrument can write it in another case. */
export const nameOf = (path: string): string =>
  (path.split(/[\\/]/).at(-1) ?? '').normalize('NFD').toLowerCase().toUpperCase()

const isHidden = (path: string): boolean => /(^|[\\/])\.[^.\\/]/.test(path)

/**
 * Whether an instrument would be made of the same again: the files that it was
 * made of are as they were, and nothing that it lacked can be had now.
 */
export async function isAsItWas(
  { path, given, lacked }: InstrumentFile,
  { root, files, isRead, names }: Listing,
): Promise<boolean> {
  for (const { path, size, changedMs } of given) {
    const now = files.get(path) ?? (await openInside(root, path))
    if ('refused' in now || now.size !== size || now.changedMs !== changedMs) return false
  }
  for (const named of lacked) {
    // Most are nowhere in the folder, and then the disk need not be asked.
    if (!names.has(nameOf(named)) && !isHidden(named)) continue
    const now = await openInside(root, named, directoryOf(path))
    if (!('refused' in now) && isRead(now)) return false
  }
  return true
}
