// A person's sounds, as whoever works with them holds them: a folder is named
// once, and from then on what is in it can be found, corrected and played.
//
// Folders are looked through one after another, and by one program at a time.
// All else can be done meanwhile, here and in every other program that has the
// library open.

import { setMaxListeners } from 'node:events'
import { statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, relative, sep } from 'node:path'

import { type PlanarAudio } from '../../core/render/encode'
import { type Workers } from '../../headless/jobs'
import { type OwnInstruments } from '../../headless/tools/library'
import { isId } from '../../library/entry'
import { type SearchResult, type SoundQuery } from '../../library/search'
import { type Correction, type LibraryEntry, type SoundPlace } from '../../library/types'
import { cleaned } from '../../library/words'
import { Pool } from '../pool'
import { creditOf, readCredits } from './credits'
import { decoderOf } from './decoder'
import { refusal } from './inside'
import { list } from './listing'
import { isSame, OpenLibrary, realOf, type HeldFolder } from './open-library'
import { home as homeOf, wholePath } from './places'
import { olderIn, type OlderHearing } from './older'
import { takeIn } from './passed'
import { missingOf, samplesOf, type Looking, type Missing } from './play'
import { Reader } from './read-file'
import { Scan, type ScanProgress } from './scan'
import { type OtherFolder } from './scan-again'
import { searchFinal } from './scan-answers'
import { countsIn, Tally, type ScanReport } from './scan-report'
import { Store } from './store'

/** How to open a library. */
export interface LibraryOptions {
  /** The folder that live-mix keeps its own files in: `LIVE_MIX_HOME` or `~/.live-mix` unless given. */
  readonly home?: string
  /** Who hears and opens the files: threads of its own unless given. */
  readonly workers?: Workers
  /**
   * The whole path of ffmpeg, which unpacks what is not read here. It is looked
   * for unless given, and where a Mac has none its own program is taken. With
   * null no other program is started.
   */
  readonly ffmpeg?: string | null
}

/** What goes on beside a scan. */
export interface ScanRun {
  /** Told with each file that is found, and then with each that is done. */
  readonly onProgress?: (progress: ScanProgress) => void
  /** Calls it off. What was read until then is kept. */
  readonly signal?: AbortSignal
}

/** A folder of the library as it is now, with how much there is in it. */
export interface FolderState extends Pick<
  ScanReport,
  'sounds' | 'loops' | 'families' | 'instruments' | 'away'
> {
  /** What the places of its sounds have it by, wherever it is. */
  readonly id: string
  readonly path: string
  readonly name: string
  readonly there: boolean
  /**
   * When it was last looked through to its end, in milliseconds since 1970. Null
   * when it never was, or when what was found then is not kept any more.
   */
  readonly lookedMs: number | null
  /** Whether this program is looking through it. */
  readonly scanning: boolean
  /** How many of its files wait to be read: a scan goes on, or was broken off. */
  readonly waiting: number
  /** What the next look through it reads again, since an older version has read it. Left out while a scan is at it, and where there is nothing. */
  readonly older?: OlderHearing
}

/** What a search found, and how far the scan is while something has not been read yet. */
export interface FoundOnDisk extends SearchResult {
  readonly scan?: ScanProgress
}

/** A scan, from when it was asked for until it has ended. */
class Asked {
  readonly stop = new AbortController()
  /** Calls it off, whoever does. */
  readonly signal: AbortSignal
  /** Known once its turn has come, and for a folder that is new once its files are listed. */
  folder?: HeldFolder
  /** Ends when it is known what has to be read, or that nothing will be. */
  readonly listed: Promise<void>
  isListed = (): void => undefined
  /** Ends when it has, however that was. */
  ended: Promise<unknown> = Promise.resolve()

  constructor(
    readonly root: string,
    readonly onProgress: ScanRun['onProgress'],
    others: readonly AbortSignal[],
  ) {
    this.signal = AbortSignal.any([this.stop.signal, ...others])
    // Every job listens to it, and there are as many of them as threads and more.
    setMaxListeners(0, this.signal)
    this.listed = new Promise((tell) => {
      this.isListed = tell
    })
  }
}

/** What a folder is called. The top of a disk has no name but its path. */
const nameOf = (path: string): string => basename(path) || path

/** A folder by where it is and how far it was read. It is `there` as it was when it was looked for last. */
type FolderRoot = Pick<
  FolderState,
  'id' | 'path' | 'name' | 'there' | 'lookedMs' | 'scanning' | 'waiting'
>

function rootOf({ kept, isThere: there, isScanned, waiting }: HeldFolder): FolderRoot {
  const { id, path, lookedMs } = kept
  const { done = 0, total = 0 } = waiting ?? {}
  return {
    ...{ id, path, name: nameOf(path), there, lookedMs },
    ...{ scanning: isScanned, waiting: total - done },
  }
}

/** A person's sounds on disk. `DiskLibrary.open` gives them. */
export class DiskLibrary {
  /** The scans that were asked for, in that order. It is the turn of the first. */
  private readonly asked = new Set<Asked>()
  /** Ends when all that was asked for so far has: folders to be looked through, or to be forgotten. */
  private earlier: Promise<unknown> = Promise.resolve()
  /** The folders of which it is told already whether an older version has read them, by their ids. */
  private readonly told = new Set<string>()

  private constructor(
    private readonly open: OpenLibrary,
    /** The folder of the library's own files. */
    private readonly own: string,
    private readonly reader: Reader,
    private readonly workers: Workers,
    private readonly pool: Pool,
    private readonly closing: AbortController,
  ) {}

  /** Opens the library of this computer, or begins it. */
  static async open({ home, workers, ffmpeg }: LibraryOptions = {}): Promise<DiskLibrary> {
    const store = await Store.open(home ? wholePath(home) : homeOf())
    const closing = new AbortController()
    // All that is read for somebody listens to it.
    setMaxListeners(0, closing.signal)
    // It starts no thread before there is work for one.
    const pool = new Pool()
    const all = workers ?? pool
    const reader = new Reader(all, () => decoderOf(ffmpeg))
    const open = await OpenLibrary.open(store, closing.signal, reader)
    return new DiskLibrary(open, store.folder, reader, all, pool, closing)
  }

  /** Names a folder and reads what is in it. One that is named already is looked through again. */
  async add(folder: string, { onProgress, signal: its }: ScanRun = {}): Promise<ScanReport> {
    const root = pathOf(folder)
    const no = refusal(root) ?? this.refusalOfOwn(root)
    if (no !== null) throw new Error(no)

    const { closing, open } = this
    const asked = new Asked(root, onProgress, [closing.signal, ...(its ? [its] : [])])
    this.asked.add(asked)
    // Those before it can take an hour. Whoever calls it off is not kept waiting for them.
    const turn = Promise.race([this.earlier, calledOff(asked.signal)])
    const scan = turn.then(() => open.asWriter(() => this.lookThrough(asked)))
    asked.ended = Promise.allSettled([scan])
    this.waitFor(scan)
    try {
      return await scan
    } finally {
      // It may have ended before it began.
      asked.isListed()
      this.asked.delete(asked)
      // A signal that somebody listens to is kept for as long as the library is open.
      asked.stop.abort()
    }
  }

  /**
   * Takes in what other programs have written since. `search`, `missing` and
   * `audio` do it by themselves. `folders`, `roots`, `get`, `rejected`, `allowed`
   * and `credit` answer at once, by what was known the last time: a program that
   * is open for long asks this first.
   */
  refresh(): Promise<void> {
    return this.open.refresh()
  }

  /** The folders that were named, in that order. */
  folders(): readonly FolderState[] {
    return this.open.folders.map((folder) => this.stateOf(folder))
  }

  /** How much of it an older version has read. Of one that is being read just now nobody can tell. */
  private olderOf({ kept, instrumentFiles, isScanned }: HeldFolder): OlderHearing | undefined {
    if (isScanned) return undefined
    return olderIn(this.open.library, { id: kept.id, instrumentFiles }, this.workers.width)
  }

  private stateOf(folder: HeldFolder): FolderState {
    const { library } = this.open
    const { id, path } = folder.kept
    const there = isThere(path)
    folder.mark(library, there)
    const older = this.olderOf(folder)
    return {
      ...rootOf(folder),
      there,
      ...countsIn(library, id),
      ...(older && { older }),
    }
  }

  /**
   * The folders that an older version has read, each of them once for as long as
   * this program runs. `among` has the ids of those that are asked for, where
   * that is not all of them. `folders` goes on telling of them.
   */
  newlyOlder(among?: ReadonlySet<string>): readonly FolderState[] {
    const those: FolderState[] = []
    for (const folder of this.open.folders) {
      const { id, path } = folder.kept
      if (this.told.has(id) || among?.has(id) === false) continue
      // Of one that is not there, or is being read, nobody can tell yet.
      if (folder.isScanned || !isThere(path)) continue
      this.told.add(id)
      // Mostly there is nothing to tell. What is in a folder is not counted for that.
      if (this.olderOf(folder)) those.push(this.stateOf(folder))
    }
    return those
  }

  /** The same folders by where they are and how far they were read, which takes no look at them or at what is in them. */
  roots(): readonly FolderRoot[] {
    return this.open.folders.map(rootOf)
  }

  /** Takes a folder out with all that is in it alone. Its files stay, and so does what was said of them. */
  async forget(folder: string): Promise<void> {
    const { open } = this
    const path = pathOf(folder)
    // Whoever names it again after this means to have it.
    const before = [...this.asked]
    const forgotten = open.asWriter(async () => {
      const found = open.at(path)
      // One that waits for its turn, or is new and not listed yet, is known by its path alone.
      const asked = before.filter((each) =>
        each.folder ? each.folder === found : isSame(each.root, path),
      )
      if (!found && asked.length === 0) throw new Error(this.notInIt(path))
      for (const { root, stop } of asked) {
        stop.abort(new Error(`"${root}" was forgotten before all of it was looked through.`))
      }
      await Promise.all(asked.map(({ ended }) => ended))
      if (found) await open.forget(found.kept.id)
    })
    this.waitFor(forgotten)
    await forgotten
  }

  /**
   * The entries that come nearest to what is asked for, the best first. While a
   * scan goes on, the files that come nearest by their names are read before that.
   */
  async search(query: SoundQuery): Promise<FoundOnDisk> {
    const { open } = this
    await open.refresh()
    await this.going?.listed
    const like = query.like === undefined ? undefined : this.get(query.like)?.family.value
    await this.going?.folder?.scan?.readNearest(query, like)
    const found = searchFinal(open.library, open.waiting, query)
    const { progress } = this
    return progress ? { ...found, scan: progress } : found
  }

  get(id: string): LibraryEntry | undefined {
    return this.open.library.get(id)
  }

  /** What is not to be used again, as somebody said. */
  rejected(): readonly LibraryEntry[] {
    return this.open.library.rejected()
  }

  /** What can be used, as a person said. */
  allowed(): readonly LibraryEntry[] {
    return this.open.library.allowed()
  }

  /** The id of the sound at a place, where its file was read and has not changed since. */
  known(place: SoundPlace): string | undefined {
    return this.open.library.known(place)
  }

  /** Why an entry cannot be played now, in a sentence, with others like it that can. Null when it can. */
  missing(id: string): Promise<Missing | null> {
    return this.looking((at) => missingOf(at, id))
  }

  /**
   * The samples of a sound, read from the first of its places that is there. It
   * is refused in the words of `missing` when there is none.
   */
  audio(id: string): Promise<PlanarAudio> {
    return this.looking((at) => samplesOf(at, id))
  }

  /** What whoever made an entry asks to be said where it is used, or undefined when nothing is asked. */
  credit(id: string): string | undefined {
    return creditOf(this.open.library, this.open.named, id)
  }

  /**
   * Says what an entry is. It holds from then on, wherever the file goes, and
   * also for one that is not read yet. Answers with the entry as it is now.
   */
  async correct(id: string, correction: Correction): Promise<LibraryEntry | undefined> {
    if (!isId(id)) {
      throw new Error(
        `"${cleaned(id, 80)}" is not the id of an entry. Search for it, and take its id from the answer.`,
      )
    }
    await this.open.correct(id, correction)
    return this.get(id)
  }

  /** The instruments that are made here out of recordings of the library, wherever those lie. */
  get instruments(): OwnInstruments {
    return this.open.own
  }

  /** Calls off what goes on, keeps what was read, and lets go of everything. */
  async close(): Promise<void> {
    this.closing.abort(new Error('The library was closed.'))
    await this.earlier
    // A correction can be on its way to the disk.
    await this.open.settled()
    await this.pool.close()
  }

  // --- Looking through a folder ---------------------------------------------------------------------

  /** Has what is asked for from now on wait for this as well, however it ends. */
  private waitFor(work: Promise<unknown>): void {
    // What each came to is not kept, or a program that is open for long would hold them all.
    this.earlier = Promise.allSettled([this.earlier, work]).then(() => undefined)
  }

  private async lookThrough(asked: Asked): Promise<ScanReport> {
    const fromMs = performance.now()
    try {
      const { folder, scan } = await this.prepare(asked)
      asked.isListed()
      const found = await scan.run()
      // A person is told when it was, and nothing is worked out from it.
      folder.kept = { ...folder.kept, lookedMs: Date.now() }
      await this.open.saveFolders()
      return { ...found, seconds: (performance.now() - fromMs) / 1000 }
    } finally {
      asked.folder?.end()
      this.asked.delete(asked)
    }
  }

  /** Lists the files of a folder, gives it its place in the library, and finds out what has to be read. */
  private async prepare(
    asked: Asked,
  ): Promise<{ readonly folder: HeldFolder; readonly scan: Scan }> {
    const { open, reader } = this
    const { signal, onProgress } = asked
    const tally = new Tally()
    const known = open.at(asked.root)
    known?.begin(open.library)
    asked.folder = known
    // Where one folder is named in two ways, it is called by the first.
    const root = known?.kept.path ?? asked.root
    const files = await list(root, tally, signal, (done) =>
      onProgress?.({ folder: root, doing: 'listing', done, total: 0 }),
    )
    const before = known ?? open.folders.find((each) => each.isMadeOf(files))
    const said = before?.kept.credits ?? []
    const credits = await readCredits({ reader, root, signal }, files, said, tally)
    // After this the library has the folder, and whoever called it off did not mean to name it.
    signal.throwIfAborted()

    const folder = before ?? open.name(root)
    asked.folder = folder
    folder.begin(open.library)
    folder.kept = { ...folder.kept, path: root, credits }
    await open.saveFolders()
    const { kept, instrumentFiles } = folder
    folder.scan = await Scan.prepare({
      ...{ library: open.library, reader, folder: kept.id, root, signal },
      ...{ files, tally, instrumentFiles, onProgress },
      others: () => open.folders.filter((each) => each !== folder).map(asOther),
      // Each thread has a file waiting while it is at another.
      lanes: 2 * this.workers.width,
      keep: () => open.saveIndex(),
    })
    return { folder, scan: folder.scan }
  }

  /** Why a folder cannot be taken that something is written in. Nothing ever is among a person's sounds. */
  private refusalOfOwn(root: string): string | null {
    const ours = [
      ['the library keeps its own files', this.own],
      ['the instruments are kept that are made here', this.instruments.folder],
      ['programs keep what is temporary', tmpdir()],
    ]
    for (const [what, path] of ours) {
      const inner = relative(realOf(root), realOf(path))
      if (inner === '..' || inner.startsWith(`..${sep}`) || isAbsolute(inner)) continue
      return `"${root}" holds the folder in which ${what}, "${path}". Name the folder your samples are in.`
    }
    return null
  }

  private notInIt(path: string): string {
    const all = this.open.named.map(({ path }) => `"${path}"`)
    const last = all.pop() ?? 'none'
    const has = all.length > 0 ? `${all.join(', ')} and ${last}` : last
    return `No folder of the library is at "${path}". It has ${has}.`
  }

  /** The scan whose turn it is. */
  private get going(): Asked | undefined {
    const [first] = this.asked
    return first
  }

  /** How far the scan is, here or in another program. One that was broken off is as far as it got. */
  private get progress(): ScanProgress | undefined {
    const { going } = this
    if (going) {
      const listing = { folder: going.root, doing: 'listing', done: 0, total: 0 } as const
      return going.folder?.scan?.progress ?? listing
    }
    for (const { kept, waiting } of this.open.folders) {
      // When the index is lost nobody knows what is in a folder, and all of it waits.
      if (!waiting && kept.lookedMs !== null) continue
      const { done = 0, total = 0 } = waiting ?? {}
      return { folder: kept.path, doing: 'waiting', done, total }
    }
    return undefined
  }

  // --- Looking at a file --------------------------------------------------------------------------------

  /** Does something with the files of sounds, and keeps what turned out to be another than it was. */
  private async looking<T>(work: (at: Looking) => Promise<T>): Promise<T> {
    const { open, reader } = this
    await open.refresh()
    const { library, named, waiting } = open
    const anew: Looking['anew'] = []
    try {
      const { signal } = this.closing
      const looked: Looking['looked'] = new Map()
      return await work({ library, folders: named, waiting, reader, signal, anew, looked })
    } finally {
      if (anew.length > 0) {
        await open
          .asWriter(() => {
            // When another program has written since, this is no longer the library that was looked at.
            for (const { place, read } of anew) takeIn(open.library, place, read)
            return open.saveIndex()
          })
          // Another program is writing, or the disk is full. It is found out anew the next time.
          .catch(() => undefined)
      }
    }
  }
}

/** A folder of the library, as the scan of another one needs to know it. */
function asOther({ kept, instrumentFiles, isKnown }: HeldFolder): OtherFolder {
  return { id: kept.id, root: kept.path, instrumentFiles, isKnown }
}

/** The whole path of a folder that somebody names. */
function pathOf(folder: string): string {
  // To the system no name is the folder that this program was started in.
  if (folder.trim() === '') {
    throw new Error('No folder was named. Name one by its whole path, such as ~/Music/Samples.')
  }
  return wholePath(folder)
}

/** Whether a folder is there. On a share that does not answer it is not, and to ask is an error. */
function isThere(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/** Is rejected with the reason when something is called off, and never ends while it is not. */
const calledOff = (signal: AbortSignal): Promise<never> =>
  new Promise((_, reject) => {
    const stop = () => reject(signal.reason as Error)
    if (signal.aborted) stop()
    else signal.addEventListener('abort', stop, { once: true })
  })
