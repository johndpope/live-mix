// Looks for the sounds that the file of an instrument names. A program writes
// down where a sound lay when the instrument was saved: its whole path, its path
// in a pack, its name and its size. By now the pack may be installed elsewhere,
// or a person has tidied up. So each of these is tried in turn, among the files
// that lie in the folders the person named and nowhere else.
//
// The library has seen what lies there, so the disk is asked only where it has.
// A rack can name a hundred sounds that this computer never had.

import { type NamedSound } from '../../library/instrument-host'
import { type SoundLibrary } from '../../library/library'
import { directoryOf } from '../../library/sets'
import { type SoundHeader, type SoundPlace } from '../../library/types'
import { folded, leadsInto, openInside, type Refused } from './inside'
import { kindOf } from './kinds'
import { canHoldSounds } from './passed'
import { type FileStamp, type Reader } from './read-file'
import { type GivenFile } from './store'

/** A folder that a person named. */
export interface NamedFolder {
  /** What its places are known by. */
  readonly id: string
  /** Its whole path. */
  readonly root: string
}

/** The file of an instrument that names sounds. */
export interface Naming {
  readonly folder: NamedFolder
  readonly path: string
  /** Whether a file that is called like one of these can lie in its folder at all, where that is known. */
  readonly mayLie?: (path: string) => boolean
}

/** A file that was found, as it is now. */
export interface FoundFile {
  readonly folder: NamedFolder
  readonly file: FileStamp
  /**
   * Whether it lies elsewhere than was written, or is of another length. With
   * more files to choose from it could be another one.
   */
  readonly isUnsure?: boolean
}

/** A file that the library has seen. */
interface Seen {
  readonly place: SoundPlace
  /** The sound that it is. One that is too long to be a sound is none, and can hold many. */
  readonly id?: string
  /** What its start says. It is read when it is asked for, where nobody has. */
  header?: Promise<Pick<SoundHeader, 'frames' | 'sampleRate'> | undefined>
}

/** One of them whose folder is there. */
interface There {
  readonly folder: NamedFolder
  readonly seen: Seen
  /** The parts of its whole path, as they are compared. */
  readonly parts: readonly string[]
}

/** The name of a file without the folders it lies in, as names are compared. */
export const nameOf = (path: string): string => folded(path.split(/[\\/]/).at(-1) ?? '')

/** Whether a file is hidden, or lies in a folder that is. No listing has those. */
export const isHidden = (path: string): boolean => /(^|[\\/])\.[^.\\/]/.test(path)

/** The parts of a path as they are compared. */
const partsOf = (path: string): string[] =>
  path
    .split(/[\\/]/)
    .filter((part) => part !== '')
    .map(folded)

/** How many parts two paths have in common at their ends. */
function sharedEnd(one: readonly string[], other: readonly string[]): number {
  let count = 0
  while (
    count < Math.min(one.length, other.length) &&
    one.at(-1 - count) === other.at(-1 - count)
  ) {
    count += 1
  }
  return count
}

/** Whether nothing is said of a sound but its path from the instrument's own folder. */
export const isBesideAlone = (named: NamedSound): boolean =>
  [named.id, named.whole, named.within, named.bytes, named.frames].every(
    (each) => each === undefined,
  )

/** Finds the files of sounds in the folders of a library, as the library knows those when it is made. */
export class Finder {
  private known: ReadonlyMap<string, readonly Seen[]> | undefined
  private readonly ways = new Map<string, ReturnType<typeof leadsInto>>()

  constructor(
    private readonly library: SoundLibrary,
    private readonly reader: Reader,
    /**
     * The folders that can be looked in: those that are there and have been looked
     * through. It is asked each time, since one can be forgotten meanwhile.
     */
    private readonly folders: () => readonly NamedFolder[],
  ) {}

  /** The folder that a place is in, where that is there and can be looked in. */
  folderOf({ folder, away }: SoundPlace): NamedFolder | undefined {
    return away ? undefined : this.folders().find(({ id }) => id === folder)
  }

  /** The file of a sound that an instrument names, or a word for why there is none. */
  async find(named: NamedSound, at: Naming): Promise<FoundFile | { readonly refused: Refused }> {
    this.known ??= seenIn(this.library)
    const { name, whole } = named
    const inFull =
      whole === undefined ? undefined : await this.atWholePath(whole, this.calledLike(name))
    if (inFull) return inFull

    const beside = named.beside ?? (isBesideAlone(named) ? named.name : undefined)
    let refused: Refused = 'not there'
    if (beside !== undefined && (isBesideAlone(named) || (at.mayLie?.(beside) ?? true))) {
      const found = await openInside(at.folder.root, beside, directoryOf(at.path))
      if (!('refused' in found)) return { folder: at.folder, file: stampOf(found) }
      refused = found.refused
    }
    // Asked for only here: every instrument of a library can have a sound called C3.
    const all = this.calledLike(name)
    const moved = (await this.withinOne(named, at, all)) ?? (await this.byName(named, all))
    return moved ?? { refused }
  }

  /** Whether one of some files is still what a sound is found to be, by all that is there now. */
  async isAmong(given: readonly GivenFile[], named: NamedSound, at: Naming): Promise<boolean> {
    const isGiven = (folder: string, path: string) =>
      given.some((each) => (each.folder ?? at.folder.id) === folder && each.path === path)
    // With no other of its name there is nothing to choose from.
    const all = this.seenAs(named.name)
    if (all.every(({ place }) => isGiven(place.folder, place.path))) return true
    const found = await this.find(named, at)
    return !('refused' in found) && isGiven(found.folder.id, found.file.path)
  }

  /** The files of a name that the library has seen. */
  private seenAs(name: string): readonly Seen[] {
    this.known ??= seenIn(this.library)
    return this.known.get(nameOf(name)) ?? []
  }

  /** Those of them that are in a folder that is there. */
  private calledLike(name: string): There[] {
    const all = this.seenAs(name)
    if (all.length === 0) return []
    const folders = new Map(this.folders().map((folder) => [folder.id, folder]))
    return all.flatMap((seen) => {
      const folder = folders.get(seen.place.folder)
      if (!folder) return []
      return [{ folder, seen, parts: [...partsOf(folder.root), ...partsOf(seen.place.path)] }]
    })
  }

  private async atWholePath(whole: string, all: readonly There[]): Promise<FoundFile | undefined> {
    for (const folder of this.folders()) {
      const path = await this.wayInto(folder, whole)
      if (path === undefined) continue
      const isSeen = all.some(
        (each) => each.folder.id === folder.id && folded(each.seen.place.path) === folded(path),
      )
      // Nobody saw one that is hidden, or whose name does not say that it is a sound.
      const canBeThere = isSeen || isHidden(path) || kindOf(path) === 'other'
      const found = canBeThere ? await openInside(folder.root, path) : undefined
      if (found && !('refused' in found)) return { folder, file: stampOf(found) }
    }
    return undefined
  }

  /** Where in a folder a whole path leads, if it leads into that. */
  private async wayInto(folder: NamedFolder, whole: string): Promise<string | undefined> {
    const way =
      this.ways.get(folder.id) ??
      // One that went away holds nothing.
      leadsInto(folder.root).catch(() => () => undefined)
    this.ways.set(folder.id, way)
    return (await way)(whole)
  }

  /**
   * A sound by its path from the top of a library or a pack. The folders above
   * the instrument are tried first, then the tops of the other folders, and then
   * every folder that is called like the pack.
   */
  private async withinOne(
    named: NamedSound,
    at: Naming,
    all: readonly There[],
  ): Promise<FoundFile | undefined> {
    const within = partsOf(named.within ?? '')
    if (within.length === 0) return undefined
    const pack = named.pack === undefined ? undefined : folded(named.pack)
    const its = partsOf(directoryOf(at.path))
    const ends = all.filter(({ parts }) => sharedEnd(parts, within) === within.length)
    /** How deep the folder that the path starts from lies in the one that was named. */
    const depthOf = ({ folder, parts }: There) =>
      parts.length - within.length - partsOf(folder.root).length
    const isOfPack = ({ parts }: There) => parts.at(-1 - within.length) === pack
    const isInPlace = (each: There) => pack === undefined || isOfPack(each)
    const fits = (each: There) => this.fits(named, each)
    // Another pack can have a file at the same path. It has to be the same sound
    // then, and the pack itself not have it, wherever the instrument lies.
    const isInItsPack = (await keep(ends.filter(isOfPack), fits)).length > 0
    const couldBe = async (each: There) => isInPlace(each) || (!isInItsPack && (await fits(each)))

    const above = ends.filter((each) => {
      const depth = depthOf(each)
      if (each.folder.id !== at.folder.id || depth < 0 || depth > its.length) return false
      return its.slice(0, depth).every((part, i) => part === partsOf(each.seen.place.path)[i])
    })
    for (let depth = its.length; depth >= 0; depth -= 1) {
      const found = await this.oneOf(
        named,
        await keep(above, async (each) => depthOf(each) === depth && (await couldBe(each))),
        isInPlace,
      )
      if (found) return found
    }
    const tops = await keep(
      ends,
      async (each) =>
        each.folder.id !== at.folder.id && depthOf(each) === 0 && (await couldBe(each)),
    )
    const found = await this.oneOf(named, tops, isInPlace)
    if (found || pack === undefined) return found
    return this.oneOf(named, ends.filter(isOfPack), isInPlace)
  }

  /** A sound that lies somewhere else now. Its name alone is no proof, so something else has to fit. */
  private async byName(named: NamedSound, all: readonly There[]): Promise<FoundFile | undefined> {
    return this.oneOf(named, await keep(all, (each) => this.fits(named, each)))
  }

  /**
   * The one that is meant of several files with one name: the one that fits best,
   * and then the one whose path has the longest end in common with what was
   * written. None where that leaves two different sounds, since a wrong note is
   * worse than one that is missing. `isInPlace` says of which of them it is
   * enough that they lie where they do.
   */
  private async oneOf(
    named: NamedSound,
    several: readonly There[],
    isInPlace: (each: There) => boolean = () => false,
  ): Promise<FoundFile | undefined> {
    const { whole = '', pack = '', within = '', beside = '' } = named
    const written = [whole, `${pack}/${within}`, beside].map(partsOf)
    let left = [...several]
    while (left.length > 0) {
      const graded = await Promise.all(
        left.map(async (each) => ({
          each,
          fit: await this.fitOf(named, each.seen, each.folder),
          end: most(written.map((path) => sharedEnd(each.parts, path))),
        })),
      )
      const fit = most(graded.map((each) => each.fit))
      const fitting = graded.filter((each) => each.fit === fit)
      const end = most(fitting.map((each) => each.end))
      const [first, ...rest] = fitting.filter((each) => each.end === end).map(({ each }) => each)
      if (!rest.every(({ seen }) => isOneSound(seen, first.seen))) return undefined
      const found = await openInside(first.folder.root, first.seen.place.path)
      const { folder, seen } = first
      if (!('refused' in found) && (isInPlace(first) || isAsSeen(seen, found))) {
        const isUnsure = fit === 0 || !isInPlace(first)
        return { folder, file: stampOf(found), ...(isUnsure && { isUnsure }) }
      }
      // It has gone since it was seen, or what fitted is of a sound that another was saved over.
      left = left.filter((each) => each !== first)
    }
    return undefined
  }

  /** Whether a file has the size or the length that is said of a sound. */
  private async fits(named: NamedSound, { seen, folder }: There): Promise<boolean> {
    return (await this.fitOf(named, seen, folder)) > 0
  }

  /** How well a file fits what is said of a sound: 2 by its size, 1 by its length, and 0 by neither. */
  private async fitOf(
    { bytes, frames, sampleRate }: NamedSound,
    seen: Seen,
    { root }: NamedFolder,
  ): Promise<number> {
    if (bytes !== undefined && bytes === seen.place.size) return 2
    if (frames === undefined || sampleRate === undefined) return 0
    const header = await (seen.header ??= this.reader.header(root, seen.place.path))
    return header?.frames === frames && header.sampleRate === sampleRate ? 1 : 0
  }
}

/** The items of a list that something is true of, which takes time to find out. */
async function keep<T>(all: readonly T[], isIt: (item: T) => Promise<boolean>): Promise<T[]> {
  const are = await Promise.all(all.map(isIt))
  return all.filter((_, i) => are[i])
}

/** The largest of some numbers that are not under 0. There can be as many as a library has files. */
const most = (numbers: readonly number[]): number =>
  numbers.reduce((largest, each) => Math.max(largest, each), 0)

const stampOf = ({ path, size, changedMs }: FileStamp): FileStamp => ({ path, size, changedMs })

/** Whether a file has not been written again since it was seen. */
const isAsSeen = ({ place }: Seen, { size, changedMs }: FileStamp): boolean =>
  place.size === size && place.changedMs === changedMs

/** Whether two files hold the same. Of those that are too long to be a sound only the size is known. */
const isOneSound = (one: Seen, other: Seen): boolean =>
  one.id === other.id && (one.id !== undefined || one.place.size === other.place.size)

/** The files that are there and that a sound can be taken from, by their names. */
function seenIn(library: SoundLibrary): ReadonlyMap<string, readonly Seen[]> {
  const byName = new Map<string, Seen[]>()
  const add = (seen: Seen) => {
    const { away, stretch, path } = seen.place
    if (away || stretch) return
    const name = nameOf(path)
    const all = byName.get(name)
    if (all) all.push(seen)
    else byName.set(name, [seen])
  }
  const { sounds, unreadable } = library.index()
  for (const { id, header, places } of sounds) {
    for (const place of places) add({ place, id, header: Promise.resolve(header) })
  }
  for (const { place, reason } of unreadable) {
    if (canHoldSounds(reason)) add({ place })
  }
  return byName
}
