// The instruments that are made here, in a folder of the library's own: each
// version is a file that a person can read and change. They are kept there and
// nowhere else. What a library knows of them is read from the files again when
// one of them is new, so what another program made, and what a person changed by
// hand, is there with the next question.
//
// A version is never written over. It is written where nobody looks, under a
// lock that all programs with this library share, and gets its name once it is
// whole. A program that ends before that leaves nothing that anybody reads.

import { randomUUID } from 'node:crypto'
import { link, mkdir, open, readdir, readFile, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'

import { type FoundOwn, type KeptVersion, type OwnInstruments } from '../../headless/tools/library'
import { textOf } from '../../library/decode/facts'
import { type HeardFile } from '../../library/hear-file'
import { comparedName, versionIn, versionName } from '../../library/instruments/own-file'
import { type SoundLibrary } from '../../library/library'
import { clear, isOfSystem, look, writingInto } from '../output/files'
import { Finder, type NamedFolder } from './find-sound'
import { cannotBe, codeOf, Lock } from './lock'
import { takeIn } from './passed'
import { type FileStamp, type Passed, type Reader, type Taken } from './read-file'
import { safeName } from './safe-name'
import { readInstrument, type ReadInstrument } from './scan-instruments'

/** What the places of these files are known by. No folder that a person names gets this. */
export const OWN = 'own'
/** What keeps two programs from writing at once. */
const LOCK = '.writing'
/** How a file ends that is not whole yet. */
const FRESH = '.new'
const ENDING = '.sfz'

/** One of the files. */
interface VersionFile extends FileStamp {
  /** What it is called without its ending, and as a name and a number. One that a person laid there may have none. */
  readonly called: string
  readonly name: string
  readonly version: number
}

/** What there was when they were last read. */
interface Laid {
  readonly library: SoundLibrary
  readonly stamps: string
  readonly versions: readonly (VersionFile & { readonly id?: string; readonly why?: string })[]
  /** The sounds that they play. */
  readonly played: ReadonlySet<string>
  /** The sounds that they name, those that were lacking as well, each with what the library knew of where it lies. */
  readonly whereabouts: ReadonlyMap<string, string>
}

export class InstrumentsFolder implements OwnInstruments {
  private laid: Laid | null = null
  /** What was heard of stretches, for as long as the index that is on disk may not have it. */
  private readonly heard = new Map<string, Taken<HeardFile> | Passed>()
  /** Whether something was heard that is not kept yet. */
  isUnkept = false

  constructor(
    /** Its whole path. It need not be there. */
    readonly folder: string,
    private readonly reader: Reader,
    private readonly signal: AbortSignal,
    /** Has the library that is open take in what is new here. */
    private readonly refresh: () => Promise<void>,
  ) {}

  /**
   * Takes the instruments into a library that has none of them, or not as they
   * are now. Where nothing has changed, only the names in the folder are looked at.
   */
  async layIn(library: SoundLibrary, folders: () => readonly NamedFolder[]): Promise<void> {
    const files = await this.files()
    const stamps = JSON.stringify(files)
    const { laid } = this
    const isAsItWas =
      laid?.library === library &&
      laid.stamps === stamps &&
      // A folder can be forgotten, and named again.
      [...laid.played].every((id) => library.get(id)) &&
      [...laid.whereabouts].every(([id, was]) => whereaboutsOf(library, id) === was)
    if (isAsItWas) return

    const finder = new Finder(library, this.reader, folders)
    const whereabouts = new Map<string, string>()
    const read: { file: VersionFile; got: ReadInstrument | Passed }[] = []
    for (const file of files) {
      const got = await this.read(library, finder, file.path)
      read.push({ file, got })
      for (const id of 'made' in got ? got.ids : []) whereabouts.set(id, whereaboutsOf(library, id))
    }
    const made = read.flatMap(({ got }) =>
      'made' in got && 'zones' in got.made ? got.made.zones : [],
    )
    // All at once, so that nobody who asks in between finds half of them.
    library.forget(OWN)
    this.laid = {
      ...{ library, stamps, whereabouts, played: new Set(made.map(({ sound }) => sound)) },
      versions: read.map(({ file, got }) => {
        if ('made' in got && 'zones' in got.made) {
          library.putInstrument(got.made, got.place)
          return { ...file, id: got.made.id }
        }
        return { ...file, why: whyNone(got) }
      }),
    }
  }

  named(asked: string): FoundOwn | undefined {
    const { name, version } = versionIn(asked)
    const { library, versions = [] } = this.laid ?? {}
    const plain = comparedName(name)
    // One that no file can have leads to what its file is called.
    const meant = plain === '' ? [] : [plain, comparedName(keptAs(name))]
    const its = versions.filter((each) => meant.includes(comparedName(each.name)))
    if (its.length === 0) return undefined
    const newest = its.reduce((last, each) => (each.version > last.version ? each : last))
    const found = version === undefined ? newest : its.find((each) => each.version === version)
    if (!found) {
      const wrong = `there is no version ${version} of "${newest.name}": the newest is ${newest.called}`
      return { wrong }
    }
    const entry = found.id === undefined ? undefined : library?.get(found.id)
    return entry?.type === 'instrument'
      ? { name: found.name, version: found.version, entry }
      : { name: found.name, version: found.version, wrong: `"${found.called}": ${found.why}` }
  }

  byId(id: string): ReturnType<OwnInstruments['byId']> {
    const { library, versions = [] } = this.laid ?? {}
    const found = versions.find((each) => each.id === id)
    const entry = library?.get(id)
    return found && entry?.type === 'instrument'
      ? { name: found.name, version: found.version, entry }
      : undefined
  }

  async text({ name, version }: Pick<VersionFile, 'name' | 'version'>): Promise<string> {
    const found = this.laid?.versions.find((each) => each.name === name && each.version === version)
    const path = join(this.folder, found?.path ?? versionName(name, version) + ENDING)
    try {
      // By the letters that it is read by when it is played, since a person can have saved it in others.
      return textOf(await readFile(path))
    } catch (error) {
      throw cannotBe('read', path, error)
    }
  }

  async keep(
    asked: string,
    text: (called: string) => string,
    after = Infinity,
  ): Promise<KeptVersion> {
    const { folder } = this
    const safe = keptAs(asked)
    await writingInto(folder, () => made(folder))
    const lock = await Lock.wait(join(folder, LOCK))
    let kept: KeptVersion
    try {
      await this.tidy()
      const its = (await this.files()).filter(
        (each) => comparedName(each.name) === comparedName(safe),
      )
      const newest = its.reduce((most, { version }) => Math.max(most, version), 0)
      const last = its.find(({ version }) => version === newest)
      // One that is there is spelled as it was, however it is asked for.
      const name = last?.name ?? safe
      const isSame =
        last !== undefined &&
        textOf(await readFile(join(folder, last.path))) === text(versionName(name, newest))
      if (newest > after) kept = { name, version: newest, isNew: false, isOvertaken: true }
      else if (isSame) kept = { name, version: newest, isNew: false }
      else {
        const its = await writingInto(folder, () => this.write(name, newest + 1, text))
        kept = { ...its, ...(last && { before: newest }) }
      }
    } finally {
      await lock.release()
    }
    await this.refresh()
    return kept
  }

  /** Writes a version under the first number that is free from this one on: a person can have put a file there just now. */
  private async write(
    name: string,
    from: number,
    text: (called: string) => string,
  ): Promise<KeptVersion> {
    for (let version = from; ; version += 1) {
      const called = versionName(name, version)
      const fresh = join(this.folder, `.${randomUUID()}${FRESH}`)
      try {
        await writeWhole(fresh, text(called))
        if (await named(fresh, join(this.folder, called + ENDING))) {
          return { name, version, isNew: true }
        }
      } finally {
        await clear(fresh)
      }
    }
  }

  /** Takes away what a program that ended in the middle of writing has left. */
  private async tidy(): Promise<void> {
    for (const left of await readdir(this.folder)) {
      if (left.startsWith('.') && left.endsWith(FRESH)) await clear(join(this.folder, left))
    }
  }

  /** The files that are there, from the oldest version to the newest. */
  private async files(): Promise<VersionFile[]> {
    // One that cannot be looked into is as good as none to whoever asks for a sound.
    const names = await readdir(this.folder).catch((): string[] => [])
    const files = await Promise.all(
      names
        .filter((path) => !path.startsWith('.') && path.toLowerCase().endsWith(ENDING))
        .map(async (path): Promise<VersionFile[]> => {
          const found = await stat(join(this.folder, path)).catch(() => undefined)
          if (!found?.isFile()) return []
          const called = path.slice(0, -ENDING.length).normalize('NFC')
          const { name, version = 0 } = versionIn(called)
          return [{ path, size: found.size, changedMs: found.mtimeMs, called, name, version }]
        }),
    )
    return files
      .flat()
      .sort((a, b) => a.version - b.version || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
  }

  private read(
    library: SoundLibrary,
    finder: Finder,
    path: string,
  ): Promise<ReadInstrument | Passed> {
    const { reader, signal, folder: root } = this
    return readInstrument(
      {
        ...{ library, reader, folder: OWN, root, signal, finder },
        hear: async (place, root) => {
          const key = JSON.stringify([place, root])
          const got =
            this.heard.get(key) ??
            (await reader.hear(root, place.path, { stretch: place.stretch, signal }))
          // What could not be opened may be there the next time.
          if (got.file) this.heard.set(key, got)
          return got
        },
        take: (place, read, name) => {
          takeIn(library, place, read, name)
          this.isUnkept = true
        },
      },
      path,
    )
  }
}

/** What a file is called for a name: whatever that is, it lies in this folder. */
const keptAs = (name: string): string => safeName(name, /\.sfz$/i, 'instrument')

/**
 * What a library knows of where a sound lies. When this is another, one that was
 * lacking may be there, and a part of one is played from where that lies now.
 */
const whereaboutsOf = (library: SoundLibrary, id: string): string => {
  const entry = library.get(id)
  return entry ? JSON.stringify(entry.places) : ''
}

/** Why a file makes no instrument, in a sentence. */
function whyNone(got: ReadInstrument | Passed): string {
  if (!('made' in got)) return got.said ?? 'Its file cannot be read.'
  const { made } = got
  if ('refused' in made) return made.refused
  return 'without' in made ? `There are no recordings in it: ${made.without}.` : ''
}

/** Makes a folder with all that it lies in, where it is not there yet. */
async function made(folder: string): Promise<void> {
  try {
    await mkdir(folder, { recursive: true })
  } catch (error) {
    if (codeOf(error) !== 'ENOENT') throw error
    // A disk that takes no writing answers this as well. Asked for the one folder alone, it says why.
    await mkdir(folder)
  }
}

async function writeWhole(path: string, content: string): Promise<void> {
  const file = await open(path, 'wx')
  try {
    await file.writeFile(content)
    // Without this a computer that loses its power can have the name and not what is in it.
    await file.sync()
  } finally {
    await file.close()
  }
}

/** Gives a file that is whole its name, and answers whether that was free. */
async function named(file: string, name: string): Promise<boolean> {
  try {
    await link(file, name)
    return true
  } catch (error) {
    if (codeOf(error) === 'EEXIST') return false
    // Not every disk can have one file under two names. Under the lock nobody else gives this one.
    if (!isOfSystem(error) || (await look(name))) throw error
    await rename(file, name)
    return true
  }
}
