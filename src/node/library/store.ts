// What is kept of a library on disk, in a folder of its own: the index of what
// was read, the folders a person named, and what people and models said. Every
// file is written whole beside the old one and then takes its name, so a program
// that ends in the middle leaves the last whole one.
//
// Several programs can have one library open. The index and the folders are
// written by the one that holds the lock of the scan. A correction is made by
// any of them: it takes a lock for the moment of writing, and reads the file
// again under it, so that nobody's word is lost.

import { randomUUID } from 'node:crypto'
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { type LibraryIndex } from '../../library/entry'
import { HEARING_VERSION } from '../../library/hear/index'
import { INSTRUMENT_VERSION } from '../../library/instrument-file'
import { type NamedSound } from '../../library/instrument-host'
import { SoundLibrary } from '../../library/library'
import { type Correction } from '../../library/types'
import { cannotBe, codeOf, Lock, type Holder } from './lock'
import { canHoldSounds } from './passed'
import { type FileStamp } from './read-file'

const INDEX = 'index.json'
const FOLDERS = 'folders.json'
const CORRECTIONS = 'corrections.json'

/**
 * The version of all that reads files here. Each of the two in it only goes up,
 * so what has a lower number than this, or none, was read by an older one.
 */
export const READERS = HEARING_VERSION + INSTRUMENT_VERSION

/** What a file of a fetched library asks to be said. */
export interface Credit extends FileStamp {
  /** The words, or null for a file that asks for none. */
  readonly say: string | null
  /** The `READERS` that read it. None where that was before it was kept here. */
  readonly readers?: number
}

/** A folder that a person named. */
export interface KeptFolder {
  /** What the places in it are known by, wherever it is: a drive can get another letter. */
  readonly id: string
  readonly path: string
  /** When it was last looked through to its end, in milliseconds since 1970. Null when that is to be done. */
  readonly lookedMs: number | null
  readonly credits: readonly Credit[]
  /** The `READERS` that has told a person of what an older one read in it. That is told once. */
  readonly told?: number
}

/** A file that an instrument was made of. */
export interface GivenFile extends FileStamp {
  /** The folder that it lies in, when that is not the instrument's own. */
  readonly folder?: string
}

/** An instrument's own file, and what it was made of when it was read. */
export interface InstrumentFile {
  readonly folder: string
  readonly path: string
  /** The files that it was made of, sounds and texts. When one of them changes it is read again. */
  readonly given: readonly GivenFile[]
  /**
   * What it names and could not have. A path is one from its own folder. All
   * else that it says of a sound is kept too, since that can lie in any folder.
   * When one of them can be had it is read again.
   */
  readonly lacked: readonly (string | NamedSound)[]
  /**
   * What it names and was given another file for than it says, by its place or by
   * its length. One that could be meant as well can turn up, and then it is read
   * again.
   */
  readonly unsure?: readonly NamedSound[]
  /** The first thing it names that lies outside the folder, cut. */
  readonly outside?: string
  /** The `READERS` that read it. None where that was before there was such a number. */
  readonly readers?: number
}

/** What of a folder waits to be read: a scan is going on, or was broken off. */
export interface Waiting {
  readonly folder: string
  readonly done: number
  readonly total: number
  /** The directories in which sounds wait. */
  readonly directories: readonly string[]
  /** The files of instruments that wait. */
  readonly instruments: readonly string[]
}

/** What is kept of a library but for the corrections. */
export interface KeptIndex {
  readonly index: LibraryIndex
  readonly instrumentFiles: readonly InstrumentFile[]
  readonly waiting: readonly Waiting[]
}

/** A library as it was read from disk. */
export interface Kept extends Omit<KeptIndex, 'index'> {
  readonly library: SoundLibrary
  readonly folders: readonly KeptFolder[]
  /** The number of the last id that was given to a folder. Absent where an older live-mix wrote the folders. */
  readonly given?: number
}

/** What was said of one entry. */
export type Said = ReturnType<SoundLibrary['corrections']>['corrections'][number]

/** The files of a library, in the folder that it has for itself. */
export class Store {
  /** Each file as it was when it was last read or written here. */
  private readonly seen = new Map<string, string>()
  /** Those that could not be understood, and have to be set aside before they are written over. */
  private readonly strange = new Set<string>()

  private constructor(readonly folder: string) {}

  /** Opens the files of a library under the folder that live-mix keeps its own in. */
  static async open(home: string): Promise<Store> {
    const folder = join(home, 'library')
    try {
      await mkdir(folder, { recursive: true })
    } catch (error) {
      throw new Error(
        `The library keeps its files in "${folder}", and that cannot be made: the system says ${codeOf(error)}. See that this program may write there, or name another folder in LIVE_MIX_HOME.`,
      )
    }
    return new Store(folder)
  }

  /** Takes the lock of whoever writes the index, or says who has it. */
  async take(): Promise<Lock | Holder> {
    const got = await Lock.take(join(this.folder, 'scan.lock'))
    if (got instanceof Lock) await this.tidy(INDEX, FOLDERS)
    return got
  }

  /** Whether another program has written the index or the folders since. */
  async isIndexNew(): Promise<boolean> {
    return (await this.isNew(INDEX)) || (await this.isNew(FOLDERS))
  }

  /** Reads all of it. What cannot be understood counts as not there, but for what a newer live-mix wrote. */
  async load(): Promise<Kept> {
    // A new folder is written before what is in it, so that none is missing here.
    const index = await this.read(INDEX)
    const kept = isOurs(index) ? index : {}
    const named = await this.read(FOLDERS)
    const all: unknown = isOurs(named) ? named.folders : []
    const whole = listOf(all, isFolder)
    if (!Array.isArray(all) || whole.length < all.length) this.strange.add(FOLDERS)
    // Without an index nobody knows what was found in them: they are to be looked through anew.
    const folders = isOurs(index) ? whole : whole.map((each) => ({ ...each, lookedMs: null }))
    // What an older version could not read may be read now, so it counts as not looked at. But what
    // is too long to be one sound is so still, and instruments of other folders have their notes in it.
    const its =
      isOurs(index) && isOfOlder(index)
        ? { ...index, unreadable: listOf(index.unreadable, isTooMuch) }
        : index
    const library = SoundLibrary.from(its, await this.read(CORRECTIONS))
    const known = new Set(folders.map(({ id }) => id))
    // Nobody can say where the others are, and a later folder could get the same id.
    for (const folder of foldersIn(library.index())) if (!known.has(folder)) library.forget(folder)
    return {
      library,
      folders,
      ...(isOurs(named) && has(named, { given: 'number' }) && { given: Number(named.given) }),
      instrumentFiles: listOf(kept.instrumentFiles, isInstrumentFile),
      waiting: listOf(kept.waiting, isWaiting),
    }
  }

  async saveIndex({ index, instrumentFiles, waiting }: KeptIndex): Promise<void> {
    await this.write(INDEX, { ...index, instrumentFiles, waiting, readers: READERS })
  }

  async saveFolders(folders: readonly KeptFolder[], given?: number): Promise<void> {
    await this.write(FOLDERS, { version: 1, given, folders })
  }

  /** What was said since the corrections were last read here, when another program has written them. */
  async newlySaid(): Promise<readonly Said[]> {
    if (!(await this.isNew(CORRECTIONS))) return []
    return SoundLibrary.from(undefined, await this.read(CORRECTIONS)).corrections().corrections
  }

  /**
   * Adds a correction to those that are kept, whoever else does so in the same
   * moment. Answers with what the library that asks does not know yet: this one,
   * and all of them when another program has written since.
   */
  async correct(id: string, correction: Correction): Promise<readonly Said[]> {
    const lock = await Lock.wait(join(this.folder, 'corrections.lock'))
    try {
      await this.tidy(CORRECTIONS)
      const isNew = await this.isNew(CORRECTIONS)
      const kept = SoundLibrary.from(undefined, await this.read(CORRECTIONS))
      if (kept.leftOut > 0) this.strange.add(CORRECTIONS)
      kept.correct(id, correction)
      await this.write(CORRECTIONS, kept.corrections())
      return isNew ? kept.corrections().corrections : [{ id, said: [correction] }]
    } finally {
      await lock.release()
    }
  }

  // --- Files --------------------------------------------------------------------------------------

  private async isNew(name: string): Promise<boolean> {
    return (await stampOf(join(this.folder, name))) !== this.seen.get(name)
  }

  /** What a file holds: undefined when there is none, and null when it is no JSON. */
  private async read(name: string): Promise<unknown> {
    const path = join(this.folder, name)
    this.strange.delete(name)
    // When it is written again after this, the next look sees that it is not the one that was read.
    this.seen.set(name, await stampOf(path))
    let text: string
    try {
      text = await readFile(path, 'utf8')
    } catch (error) {
      if (codeOf(error) === 'ENOENT') return undefined
      // It is not the same as none: what is in it would be written over.
      throw cannotBe('read', path, error)
    }
    const kept = parsed(text)
    if (has(kept, { version: 'number' }) && Number(kept.version) > 1) {
      // It is in order, and two programs that each set the other's aside would go on for ever.
      throw new Error(
        `"${path}" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.`,
      )
    }
    if (!isOurs(kept)) this.strange.add(name)
    return kept
  }

  /** Writes a file whole. Only whoever holds its lock may. */
  private async write(name: string, kept: unknown): Promise<void> {
    const path = join(this.folder, name)
    try {
      if (this.strange.has(name)) await writeWhole(await nameAside(path), await readFile(path))
      this.strange.delete(name)
      await writeWhole(path, JSON.stringify(kept))
    } catch (error) {
      throw cannotBe('written', path, error)
    }
    this.seen.set(name, await stampOf(path))
  }

  /** Takes away what a program that ended in the middle of writing has left. */
  private async tidy(...names: string[]): Promise<void> {
    // Where that fails it takes up room, and does no other harm.
    for (const left of await readdir(this.folder).catch(() => [])) {
      if (names.some((name) => left.startsWith(name) && left.endsWith('.new'))) {
        await rm(join(this.folder, left), { force: true }).catch(() => undefined)
      }
    }
  }
}

/** A file that is written again is another file, with a number and a time of its own. */
async function stampOf(path: string): Promise<string> {
  try {
    const { ino, size, mtimeMs } = await stat(path)
    return `${ino} ${size} ${mtimeMs}`
  } catch {
    return ''
  }
}

/**
 * Writes a file beside the one of its name, and then in its place: whoever
 * reads it meanwhile finds the old one or the new one, and both are whole.
 */
export async function writeWhole(path: string, content: string | Uint8Array): Promise<void> {
  // A name that nobody else has: whoever lost the lock without knowing may be writing too.
  const fresh = `${path}.${randomUUID()}.new`
  try {
    const file = await open(fresh, 'wx')
    try {
      await file.writeFile(content)
      // Without this a computer that loses its power can have the name and not what is in it.
      await file.sync()
    } finally {
      await file.close()
    }
    await rename(fresh, path)
  } catch (error) {
    await rm(fresh, { force: true })
    throw error
  }
}

/** A name beside a file for what cannot be understood: `index.unread-1.json`. */
async function nameAside(path: string): Promise<string> {
  for (let i = 1; ; i += 1) {
    const aside = path.replace(/\.json$/, `.unread-${i}.json`)
    if ((await stampOf(aside)) === '') return aside
  }
}

function parsed(text: string): unknown {
  try {
    return JSON.parse(text) as unknown
  } catch {
    return null
  }
}

// --- What is read back --------------------------------------------------------------------------

type Fields = Readonly<Record<string, unknown>>

/** Whether a value has fields of these types. What else it has makes no difference. */
const has = (value: unknown, types: Readonly<Record<string, string>>): value is Fields =>
  typeof value === 'object' &&
  value !== null &&
  Object.entries(types).every(([name, type]) => typeof (value as Fields)[name] === type)

/** A later version may mean something else by the same words. */
const isOurs = (kept: unknown): kept is Fields =>
  has(kept, { version: 'number' }) && kept.version === 1

/** Whether an older version read what is kept here: an index, or one file of an instrument or of a credit. */
export const isOfOlder = (kept: object): boolean =>
  !has(kept, { readers: 'number' }) || Number(kept.readers) < READERS

/** The items of a list that are what they should be. */
const listOf = <T>(list: unknown, is: (item: unknown) => item is T): T[] =>
  Array.isArray(list) ? list.filter(is) : []

const isText = (value: unknown): value is string => typeof value === 'string'
const isMaybe = (value: unknown, type: string): boolean =>
  value === undefined || typeof value === type
const isAll = (list: unknown, is: (item: unknown) => boolean): boolean =>
  Array.isArray(list) && list.every(is)

const isStamp = (value: unknown): value is FileStamp =>
  has(value, { path: 'string', size: 'number', changedMs: 'number' })
const isCredit = (value: unknown): value is Credit =>
  isStamp(value) && (has(value, { say: 'string' }) || (value as Partial<Credit>).say === null)
const isFolder = (value: unknown): value is KeptFolder =>
  has(value, { id: 'string', path: 'string' }) &&
  (value.lookedMs === null || typeof value.lookedMs === 'number') &&
  isAll(value.credits, isCredit)
const isGiven = (value: unknown): value is GivenFile =>
  isStamp(value) && isMaybe((value as GivenFile).folder, 'string')
const isNamed = (value: unknown): value is NamedSound =>
  has(value, { name: 'string' }) &&
  ['id', 'beside', 'within', 'pack', 'whole'].every((each) => isMaybe(value[each], 'string')) &&
  ['bytes', 'frames', 'sampleRate'].every((each) => isMaybe(value[each], 'number'))
const isInstrumentFile = (value: unknown): value is InstrumentFile =>
  has(value, { folder: 'string', path: 'string' }) &&
  isAll(value.given, isGiven) &&
  isAll(value.lacked, (each) => isText(each) || isNamed(each)) &&
  isAll(value.unsure ?? [], isNamed) &&
  (value.outside === undefined || isText(value.outside))
const isWaiting = (value: unknown): value is Waiting =>
  has(value, { folder: 'string', done: 'number', total: 'number' }) &&
  isAll(value.directories, isText) &&
  isAll(value.instruments, isText)

/** Whether a file that gives no sound is known as too long or too large to be one. */
const isTooMuch = (value: unknown): value is Fields =>
  has(value, { reason: 'string' }) && canHoldSounds(String(value.reason))

/** The ids of all folders that something of an index lies in. */
function foldersIn({ sounds, instruments, unreadable }: LibraryIndex): Set<string> {
  const places = [...sounds, ...instruments].flatMap(({ places }) => places)
  return new Set([...places, ...unreadable.map(({ place }) => place)].map(({ folder }) => folder))
}
