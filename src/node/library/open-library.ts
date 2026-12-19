// A library in the memory of this program, in step with what is kept on disk.
// Another program can write there at any time, and a disk can be unplugged. So
// before an answer is given the library catches up: it reads what was written
// since, and sees which of its folders are there.
//
// A folder that is not there takes nothing away. What lies in it is marked as
// away, and is as it was when the folder is back.

import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { type LibraryIndex } from '../../library/entry'
import { SoundLibrary } from '../../library/library'
import { type Correction, type SoundPlace } from '../../library/types'
import { filesOf, isFolder } from './listing'
import { InstrumentsFolder } from './own-instruments'
import { type FileStamp, type Reader } from './read-file'
import { type Scan } from './scan'
import {
  type InstrumentFile,
  type Kept,
  type KeptFolder,
  type KeptIndex,
  type Said,
  type Store,
  type Waiting,
} from './store'
import { Writer } from './writer'

/**
 * A folder is the one that was at another path, when so much of what was last
 * seen there is in it and has not changed. A few files can be gone since.
 */
const SAME_FOLDER = 0.9

/** A folder of a library, and what this program knows of it. */
export class HeldFolder {
  /** What is known of the instruments' files in it, by their paths. */
  readonly instrumentFiles: Map<string, InstrumentFile>
  /** The files that were there when it was last seen, while it is not there itself. */
  private last: ReadonlyMap<string, SoundPlace> | null = null
  /** Whether it is looked through just now, and the scan as soon as its files are listed. */
  isScanned = false
  scan: Scan | null = null

  constructor(
    public kept: KeptFolder,
    instrumentFiles: readonly InstrumentFile[] = [],
    /** What was left to be read when nobody looked through it any more. */
    private rest: Waiting | null = null,
  ) {
    this.instrumentFiles = new Map(instrumentFiles.map((file) => [file.path, file]))
  }

  /** What waits to be read in it. */
  get waiting(): Waiting | null {
    return this.scan ? this.scan.left : this.rest
  }

  /** Whether it was there when it was looked for last. */
  get isThere(): boolean {
    return this.last === null
  }

  /** Whether it is there and has been looked through to its end, so that it is known what is in it. */
  get isKnown(): boolean {
    return this.isThere && this.kept.lookedMs !== null
  }

  /** A scan begins, for which the folder has to be there. Until it ends, what is in it is for the scan to say. */
  begin(library: SoundLibrary): void {
    this.mark(library, true)
    this.isScanned = true
  }

  end(): void {
    this.rest = this.waiting
    this.scan = null
    this.isScanned = false
  }

  /** Marks what lies in it when the folder has gone, or is back. */
  mark(library: SoundLibrary, there: boolean): void {
    if (this.isScanned || there === this.isThere) return
    const { id } = this.kept
    if (this.last) library.looked(id, this.last.keys())
    this.last = there ? null : filesOf(library.index(), id)
    if (!there) library.gone(id)
  }

  /** Whether a file was there when the folder was last seen. Nobody asks while it is there. */
  had(path: string): boolean {
    return this.last?.has(path) ?? false
  }

  /** Whether these are its files, in a folder that is at another path than it was. */
  isMadeOf(files: ReadonlyMap<string, FileStamp>): boolean {
    const last = [...(this.last?.values() ?? [])]
    const same = last.filter(({ path, size, changedMs }) => {
      const now = files.get(path)
      return now?.size === size && isSameTime(now.changedMs, changedMs)
    })
    return same.length > 0 && same.length >= SAME_FOLDER * last.length
  }
}

/**
 * How exactly some disks, and some programs that copy, keep the time of a file:
 * to two seconds, to one, to a hundredth or to a thousandth.
 */
const EXACT_MS = [2_000, 1_000, 10, 1]

/** Whether a file has the time that it had on another disk, as exactly as this one keeps it. */
function isSameTime(nowMs: number, thenMs: number): boolean {
  const exactMs = EXACT_MS.find((each) => nowMs % each === 0) ?? 0.001
  return Math.abs(nowMs - thenMs) < exactMs
}

/** A library that this program has open. */
export class OpenLibrary {
  library: SoundLibrary
  folders: readonly HeldFolder[]
  /** The instruments that are made here, which lie beside the library. */
  readonly own: InstrumentsFolder
  /** The number of the last id that was given to a folder, also to one that was taken out since. */
  private given: number
  private readonly writer: Writer

  private constructor(
    private readonly store: Store,
    /** Once it is aborted nothing is begun any more. What goes on still keeps what it has. */
    private readonly closing: AbortSignal,
    reader: Reader,
    kept: Kept,
  ) {
    this.library = kept.library
    this.folders = foldersOf(kept)
    this.given = lastGiven(kept)
    this.writer = new Writer(store, () => this.catchUp())
    const folder = join(dirname(store.folder), 'instruments')
    this.own = new InstrumentsFolder(folder, reader, closing, () => this.refresh())
  }

  static async open(store: Store, closing: AbortSignal, reader: Reader): Promise<OpenLibrary> {
    const library = new OpenLibrary(store, closing, reader, await store.load())
    await library.refresh()
    return library
  }

  /** What waits to be read in all of its folders, and what may be read again in one when a scan of another ends. */
  get waiting(): readonly Waiting[] {
    const elsewhere = this.folders.flatMap(({ scan }) => scan?.leftElsewhere ?? [])
    return [...waitingIn(this.folders), ...elsewhere]
  }

  /** The folders as they are kept. */
  get named(): readonly KeptFolder[] {
    return this.folders.map(({ kept }) => kept)
  }

  // --- Folders --------------------------------------------------------------------------------------

  /** The folder that is at a path, in whatever way that is written. */
  at(path: string): HeldFolder | undefined {
    const { folders } = this
    return (
      folders.find(({ kept }) => kept.path === path) ??
      folders.find(({ kept }) => isSame(kept.path, path))
    )
  }

  /** Gives a folder a place in the library. */
  name(path: string): HeldFolder {
    // None gets the id of another that was taken out: what was said of that one is kept by it.
    this.given += 1
    // A short one, since every place of a sound carries it.
    const id = `f${this.given}`
    const folder = new HeldFolder({ id, path, lookedMs: null, credits: [] })
    this.folders = [...this.folders, folder]
    return folder
  }

  /** Takes a folder out, with what lies in no other. Where that cannot be kept, it stays. */
  forget(id: string): Promise<void> {
    const others = () => this.folders.filter(({ kept }) => kept.id !== id)
    return this.writer.write(async () => {
      // On disk first. An older live-mix can give the next folder this id, and with it whatever is left there under it.
      const rest = SoundLibrary.from(this.library.index(), undefined)
      rest.forget(id)
      await this.store.saveIndex(asKept(rest, others()))
      await this.store.saveFolders(
        others().map(({ kept }) => kept),
        this.given,
      )
      this.library.forget(id)
      // Another can have been named meanwhile.
      this.folders = others()
    })
  }

  // --- In step with the disk -------------------------------------------------------------------------

  /** Takes in what other programs have written, and sees which folders are there. */
  async refresh(): Promise<void> {
    await this.writer.inTurn(() => this.catchUp())
    if (!this.own.isUnkept) return
    // What was heard for the instruments that are made here need not be heard again tomorrow.
    await this.asWriter(() => {
      this.own.isUnkept = false
      return this.saveIndex()
    }).catch(() => {
      // Another program is writing, or the disk is full. It is tried again the next time.
      this.own.isUnkept = true
    })
  }

  /** Does something while this is the one program that writes. It is refused while another one does. */
  asWriter<T>(work: () => Promise<T>): Promise<T> {
    return this.writer.asWriter(work)
  }

  saveIndex(): Promise<void> {
    return this.writer.write(() => this.store.saveIndex(asKept(this.library, this.folders)))
  }

  saveFolders(): Promise<void> {
    return this.writer.write(() => this.store.saveFolders(this.named, this.given))
  }

  /** Keeps what was said of an entry, whoever is writing the rest. */
  correct(id: string, correction: Correction): Promise<void> {
    return this.writer.inTurn(async () => {
      this.closing.throwIfAborted()
      this.hear(await this.store.correct(id, correction))
    })
  }

  /** Ends when all that was begun so far is on disk. */
  settled(): Promise<void> {
    return this.writer.inTurn(() => Promise.resolve())
  }

  private async catchUp(): Promise<void> {
    this.closing.throwIfAborted()
    if (!this.writer.isWriting && (await this.store.isIndexNew())) {
      const kept = await this.store.load()
      this.library = kept.library
      this.folders = foldersOf(kept)
      this.given = Math.max(this.given, lastGiven(kept))
    } else this.hear(await this.store.newlySaid())
    const { library, folders } = this
    const there = await Promise.all(folders.map(({ kept }) => isFolder(kept.path)))
    for (const [i, folder] of folders.entries()) folder.mark(library, there[i])
    const named = folders
      .filter((_, i) => there[i])
      .map(({ kept: { id, path } }) => ({ id, root: path }))
    await this.own.layIn(library, () => named)
  }

  private hear(all: readonly Said[]): void {
    for (const { id, said } of all) {
      for (const correction of said) this.library.correct(id, correction)
    }
  }
}

function foldersOf({ folders, instrumentFiles, waiting }: Kept): HeldFolder[] {
  return folders.map((kept) => {
    const isIn = ({ folder }: { readonly folder: string }) => folder === kept.id
    return new HeldFolder(kept, instrumentFiles.filter(isIn), waiting.find(isIn))
  })
}

/** The number of the last id that was given. By what an older live-mix wrote it is the highest there is. */
const lastGiven = ({ folders, given = 0 }: Kept): number =>
  Math.max(given, ...folders.map(({ id }) => Number(id.slice(1)) || 0))

const waitingIn = (folders: readonly HeldFolder[]): Waiting[] =>
  folders.flatMap(({ waiting }) => waiting ?? [])

/** What is kept of a library with these folders, but for the folders and the corrections. */
const asKept = (library: SoundLibrary, folders: readonly HeldFolder[]): KeptIndex => ({
  index: asLastSeen(library.index(), folders),
  instrumentFiles: folders.flatMap(({ instrumentFiles }) => [...instrumentFiles.values()]),
  waiting: waitingIn(folders),
})

/** Where a path really leads, or the path itself when nothing is there. */
export function realOf(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return path
  }
}

/** Whether two paths lead to one folder. */
export const isSame = (one: string, other: string): boolean => realOf(one) === realOf(other)

/**
 * An index as it was when each folder was there last. By it what had gone from a
 * folder before the folder itself went is told apart when that is back.
 */
function asLastSeen(index: LibraryIndex, folders: readonly HeldFolder[]): LibraryIndex {
  const byId = new Map(folders.map((folder) => [folder.kept.id, folder]))
  const seen = (place: SoundPlace): SoundPlace =>
    byId.get(place.folder)?.had(place.path) ? { ...place, away: undefined } : place
  return {
    ...index,
    sounds: index.sounds.map((each) => ({ ...each, places: each.places.map(seen) })),
    instruments: index.instruments.map((each) => ({ ...each, places: each.places.map(seen) })),
    unreadable: index.unreadable.map((each) => ({ ...each, place: seen(each.place) })),
  }
}
