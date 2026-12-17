// Which instruments have to be read again. A file that says how sounds fit
// together says the same until it is changed, but what it makes of them does not:
// one of them is another sound now, one that was missing is there, or a folder
// was named that holds the pack it belongs to. So a scan looks at what each was
// made of and at what it lacked, also for the instruments of other folders. And
// where one was found elsewhere than it says, it looks whether that is the one
// still: the pack can be named after another that has a file of the same name.

import { type LibraryIndex } from '../../library/entry'
import { type NamedSound } from '../../library/instrument-host'
import { directoryOf } from '../../library/sets'
import { type SoundPlace } from '../../library/types'
import {
  type Finder,
  type FoundFile,
  isHidden,
  type NamedFolder,
  nameOf,
  type Naming,
} from './find-sound'
import { openInside } from './inside'
import { isReadHere } from './kinds'
import { isOfDecoder, isWorthAnother } from './passed'
import { type FileStamp } from './read-file'
import { type OpenFolder, reasonOf } from './scan-instruments'
import { type GivenFile, type InstrumentFile } from './store'

/** Another folder of the library than the one that is looked through. */
export interface OtherFolder extends NamedFolder {
  /** What is known of the instruments' files in it, by their paths. */
  readonly instrumentFiles: Map<string, InstrumentFile>
  /** Whether it is there, and has been looked through to its end. */
  readonly isKnown: boolean
}

/** What is known of a folder when its files are listed, and nothing has been read. */
export interface ListedFolder extends OpenFolder {
  readonly finder: Finder
  /** By their paths. What is hidden is in no listing, and an instrument can name it all the same. */
  readonly files: ReadonlyMap<string, FileStamp>
  /** The names of all of them, as `nameOf` gives them. */
  readonly names: ReadonlySet<string>
  /** The names of those that wait to be heard. */
  readonly waiting: ReadonlySet<string>
  readonly others: readonly OtherFolder[]
  /**
   * The instruments with a sound that was heard by an older ear, which can make
   * them others, or that the library has not any more. As `keyOf` has them.
   */
  readonly old: ReadonlySet<string>
}

/** An instrument of another folder that may be another one once this folder has been looked through. */
export interface Concerned {
  readonly folder: string
  readonly path: string
  /** Whether something that it was made of has changed. It is read again then, whatever is found. */
  readonly isChanged: boolean
}

/** A file by its folder and its path. */
export const keyOf = (folder: string, path: string): string => `${folder}\n${path}`

/** The files of the instruments that play a sound which is none of these, as `keyOf` has them. */
export const thatPlayOthers = (
  sounds: ReadonlySet<string>,
  { instruments }: LibraryIndex,
): ReadonlySet<string> =>
  new Set(
    instruments
      .filter(({ zones }) => zones.some(({ sound }) => !sounds.has(sound)))
      .flatMap(({ places }) => places.map(({ folder, path }) => keyOf(folder, path))),
  )

/** Whether a file can lie in a folder at all, by the names that are in its listing. */
export const mayLieIn =
  (names: ReadonlySet<string>) =>
  (path: string): boolean =>
    names.has(nameOf(path)) || isHidden(path)

/**
 * Whether an instrument of a folder would be made of the same again: the files
 * that it was made of are as they were, those of them that are unsure are the ones
 * still, and nothing that it lacked can be had now.
 */
export async function isAsItWas(at: ListedFolder, file: InstrumentFile): Promise<boolean> {
  const { folder, root, finder, names, old } = at
  const { path, given, lacked, unsure = [] } = file
  for (const each of given) if (await hasChanged(at, each)) return false
  if (given.some((each) => isAway(at, each))) return true
  if (old.has(keyOf(folder, path)) || isNew(at, [...lacked, ...unsure])) return false
  const mayLie = mayLieIn(names)
  const naming: Naming = { folder: { id: folder, root }, path, mayLie }
  for (const each of lacked) {
    if (isKnownById(at, each)) return false
    if (typeof each === 'string') {
      // Most are nowhere in the folder, and then the disk need not be asked.
      const found = mayLie(each) ? await openInside(root, each, directoryOf(path)) : undefined
      if (!found || 'refused' in found) continue
      if (canBeHad(at, { folder: at.folder, ...found })) return false
      continue
    }
    if (isHad(at, await finder.find(each, naming))) return false
  }
  return !(await hasOthers(finder, file, naming))
}

/**
 * The instruments of other folders that a look through this one can make others
 * of, by its listing: one that lacks a sound of a name that is here, or is unsure
 * of one of a name that is new here, or that was made of a file that has changed
 * here. And the files of this folder that the rest of them are made of, which are
 * there, if in no listing.
 */
export async function concernedBy(
  at: ListedFolder,
): Promise<{ readonly concerned: Concerned[]; readonly given: string[] }> {
  const concerned: Concerned[] = []
  const unchanged: string[] = []
  for (const other of at.others) {
    const { id: folder, instrumentFiles, isKnown } = other
    if (!isKnown) continue
    for (const file of instrumentFiles.values()) {
      const { path, given } = file
      const its = given.filter((each) => each.folder === at.folder)
      const isWhole = !given.some((each) => isAway(at, each))
      let isChanged = isWhole && its.length > 0 && at.old.has(keyOf(folder, path))
      for (const each of its) {
        if (await hasChanged(at, { ...each, folder: undefined })) isChanged = true
        else unchanged.push(each.path)
      }
      if (isChanged || (isWhole && (await mayBeAnother(at, other, file)))) {
        concerned.push({ folder, path, isChanged })
      }
    }
  }
  return { concerned, given: unchanged }
}

/** Whether an instrument of another folder lacks, or is unsure of, something that this one can have by its listing. */
async function mayBeAnother(
  at: ListedFolder,
  folder: NamedFolder,
  file: InstrumentFile,
): Promise<boolean> {
  const { path, lacked, unsure = [] } = file
  const isHere = ({ name }: NamedSound) => at.names.has(nameOf(name))
  const isLacked = (each: string | NamedSound) =>
    typeof each !== 'string' && (isHere(each) || isHidden(each.whole ?? ''))
  if (lacked.some(isLacked) || isNew(at, lacked)) return true
  const here = unsure.filter(isHere)
  return isNew(at, here) || hasOthers(at.finder, { ...file, unsure: here }, namingIn(folder, path))
}

/**
 * Whether an instrument of a folder that is as it was is another one by what
 * lies in the others now: it lacks something that is there, or one that it is
 * unsure of is not the one any more.
 */
export async function isAnother(
  at: Pick<ListedFolder, 'library' | 'reader' | 'finder'>,
  folder: NamedFolder,
  file: InstrumentFile,
): Promise<boolean> {
  const naming = namingIn(folder, file.path)
  for (const each of file.lacked) {
    if (isKnownById(at, each)) return true
    if (typeof each !== 'string' && isHad(at, await at.finder.find(each, naming))) return true
  }
  return hasOthers(at.finder, file, naming)
}

/** An instrument of another folder. What lies beside it is looked for when that is looked through. */
const namingIn = (folder: NamedFolder, path: string): Naming => {
  return { folder, path, mayLie: () => false }
}

/**
 * Whether one of these has a name that is new here. No place that the library
 * knows has it yet. One that is named by its id can be any that is new.
 */
const isNew = ({ waiting }: ListedFolder, named: readonly (string | NamedSound)[]): boolean =>
  named.some(
    (each) =>
      typeof each !== 'string' &&
      (each.id === undefined ? waiting.has(nameOf(each.name)) : waiting.size > 0),
  )

/** Whether the library has a sound now that an instrument lacked and names by its id. */
const isKnownById = (
  { library }: Pick<OpenFolder, 'library'>,
  named: string | NamedSound,
): boolean =>
  typeof named !== 'string' && named.id !== undefined && library.get(named.id)?.type === 'sound'

/** Whether a sound that an instrument is unsure of would be another one now, or none. */
async function hasOthers(
  finder: Finder,
  { given, unsure = [] }: InstrumentFile,
  at: Naming,
): Promise<boolean> {
  for (const each of unsure) if (!(await finder.isAmong(given, each, at))) return true
  return false
}

/**
 * Whether a file that an instrument was made of lies in a folder that is not
 * there now. Read again before that is back, the instrument would lose it.
 */
const isAway = ({ others }: ListedFolder, { folder }: GivenFile): boolean =>
  others.some(({ id, isKnown }) => id === folder && !isKnown)

/** Whether a file that an instrument was made of is another one now, or is gone. */
async function hasChanged(
  { root, files, others }: ListedFolder,
  { folder, path, size, changedMs }: GivenFile,
): Promise<boolean> {
  const other = others.find(({ id }) => id === folder)
  // Nobody knows while its folder is not there. One that was forgotten gives nothing any more.
  if (folder !== undefined && !other?.isKnown) return other === undefined
  const now = (other ? undefined : files.get(path)) ?? (await openInside(other?.root ?? root, path))
  return 'refused' in now || now.size !== size || now.changedMs !== changedMs
}

const isHad = (
  at: Pick<OpenFolder, 'library' | 'reader'>,
  found: Awaited<ReturnType<Finder['find']>>,
): boolean => !('refused' in found) && canBeHad(at, placeOf(found))

const placeOf = ({ folder, file }: FoundFile): SoundPlace => ({ folder: folder.id, ...file })

/** Whether a file that was lacked can be had now. It may be there and need a program that is not. */
function canBeHad({ library, reader }: Pick<OpenFolder, 'library' | 'reader'>, place: SoundPlace) {
  const { decoder } = reader
  const reason = reasonOf(library, place)
  if (reason !== undefined) return !isOfDecoder(reason) || isWorthAnother(reason, place, decoder)
  return library.known(place) !== undefined || isReadHere(place.path, decoder)
}
