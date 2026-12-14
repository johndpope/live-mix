// A folder looked through. Its files are listed first, and then it is known by
// name what is there. Those that the library has and that have not changed are
// not opened. The rest is read a few at a time, sounds first and then the files
// that make instruments of them, and what was read is kept from time to time:
// a scan can take an hour, and whoever ends it in the middle keeps that much.
//
// Files are done out of order and taken in by the order of the listing. A sound
// is called by the first of its places, so two copies of one would otherwise be
// called by whichever was read quicker.

import { stat } from 'node:fs/promises'

import { type HeardFile } from '../../library/hear-file'
import { HEARING_VERSION } from '../../library/hear/index'
import { UNREADABLE, type SoundLibrary } from '../../library/library'
import { type SoundQuery } from '../../library/search'
import { directoryOf } from '../../library/sets'
import { type LibrarySound, type SoundFamily, type SoundPlace } from '../../library/types'
import { isCredit } from './credits'
import { walk } from './inside'
import {
  MOST_SOUND_BYTES,
  MOST_TEXT_BYTES,
  type FileStamp,
  type Passed,
  type Taken,
} from './read-file'
import { byName, nearest } from './scan-answers'
import {
  instrumentKind,
  isAsItWas,
  nameOf,
  readInstrument,
  type OpenFolder,
} from './scan-instruments'
import { countsIn, type ScanReport, type Tally } from './scan-report'
import { type InstrumentFile, type Waiting } from './store'

/** How far a scan is. */
export interface ScanProgress {
  /** The whole path of the folder. */
  readonly folder: string
  /**
   * Its files are listed before any is read, and until then nobody knows how
   * many there are. `waiting` is said of files that this program is not reading:
   * another one is at it, or a scan was broken off. Where nothing is known of a
   * folder any more, all of it waits, and that is 0 of 0.
   */
  readonly doing: 'listing' | 'reading' | 'waiting'
  readonly done: number
  readonly total: number
}

/** The endings of the files that are read here, and of those that ffmpeg is needed for. */
const SOUNDS = new Set(['wav', 'wave', 'bwf', 'aif', 'aiff', 'aifc', 'flac'])
const FOR_FFMPEG = new Set(['mp3', 'aac', 'ogg', 'oga', 'opus', 'm4a', 'caf'])

const endingOf = (path: string) => path.slice(path.lastIndexOf('.') + 1).toLowerCase()

/** Whether a file is of a kind that only ffmpeg reads, by its name. */
export const isForFfmpeg = (path: string): boolean => FOR_FFMPEG.has(endingOf(path))

/** What is remembered of a file that is too long, to know it by the next time. */
const TOO_LONG = 'It is longer than ten minutes.'
const reasonOf = ({ passed, said }: Passed) => (passed === 'long' ? TOO_LONG : (said ?? ''))

/**
 * Puts what was read of a file into a library: a sound, or the reason why it is
 * none. Where that lies in the file, it is not read again until it changes.
 */
export function takeIn(
  library: SoundLibrary,
  { folder, path }: SoundPlace,
  read: Taken<HeardFile> | Passed,
): void {
  if (!read.file) return
  const place = { folder, ...read.file, path }
  if ('passed' in read) library.unreadable(place, reasonOf(read))
  else library.put({ ...read.made, place })
}

/** The least time between one writing of the index and the next. */
const KEEP_MS = 10_000

/** A sound's file that waits to be read, or to be taken in after those before it. */
interface WaitingFile {
  readonly place: SoundPlace
  /** What a search knows it by. */
  entry?: LibrarySound
  reading?: Promise<void>
  read?: Taken<HeardFile> | Passed
  isIn: boolean
}

/** What a scan is given to start with. */
export interface ScanStart extends OpenFolder {
  readonly files: ReadonlyMap<string, FileStamp>
  readonly tally: Tally
  /** What is known of the instruments' files of this folder, by their paths. It is kept up to date. */
  readonly instrumentFiles: Map<string, InstrumentFile>
  /** How many files are worked on at a time. */
  readonly lanes: number
  /** Writes the index. */
  readonly keep: () => Promise<void>
  readonly onProgress?: (progress: ScanProgress) => void
}

/** What is said where the folder has a name, and behind it no file or folder that can be looked at. */
const NOTHING_HERE =
  'Nothing can be read here. It may be a link that leads to nothing, or closed to this program.'

/** Lists the files of a folder by their paths, and counts what is passed over. */
export async function list(
  root: string,
  tally: Tally,
  signal: AbortSignal,
  onFound: (files: number) => void,
): Promise<Map<string, FileStamp>> {
  const files = new Map<string, FileStamp>()
  for await (const found of walk(root, { signal })) {
    if ('passed' in found) {
      const { passed, path } = found
      tally.add(passed, path, passed === 'unreadable' ? { said: NOTHING_HERE } : {})
      continue
    }
    const { path, size, changedMs } = found
    files.set(path, { path, size, changedMs })
    onFound(files.size)
  }
  return files
}

/** Whether a folder is there. */
export const isFolder = (path: string): Promise<boolean> =>
  stat(path).then(
    (found) => found.isDirectory(),
    () => false,
  )

/** A scan of one folder whose files have been listed. */
export class Scan {
  private readonly waiting: WaitingFile[] = []
  /** The files of instruments that wait. */
  private readonly instruments = new Set<string>()
  /** How many sounds wait in each directory. */
  private readonly directories = new Map<string, number>()
  /** The files that are there and that the library has. */
  private readonly seen = new Set<string>()
  /** Those of other kinds. An instrument's file can name one of them even so. */
  private readonly others: string[] = []
  /** The files of instruments that make none, with the reason, and those that name something outside. */
  private readonly odd: { readonly file: InstrumentFile; readonly refused?: string }[] = []
  private known = 0
  private read = 0
  private done = 0
  private total = 0
  /** The first file that nobody has begun to read, and the first that is not taken in. */
  private next = 0
  private nextIn = 0
  /** When the index is to be written again. */
  private keepAtMs = 0

  private constructor(private readonly given: ScanStart) {}

  /** Finds out which of the files have to be read. */
  static async prepare(given: ScanStart): Promise<Scan> {
    const scan = new Scan(given)
    await scan.compare()
    return scan
  }

  get progress(): ScanProgress {
    const { done, total } = this
    return { folder: this.given.root, doing: 'reading', done, total }
  }

  /** What waits still. Null when nothing does. */
  get left(): Waiting | null {
    const { done, total, directories, instruments } = this
    if (directories.size === 0 && instruments.size === 0) return null
    const { folder } = this.given
    const names = { directories: [...directories.keys()], instruments: [...instruments] }
    return { folder, done, total, ...names }
  }

  /** Reads what waits, and says what was found. What was read is kept, however it ends. */
  async run(): Promise<Omit<ScanReport, 'seconds'>> {
    const { root, library, folder, lanes, tally, keep } = this.given
    try {
      // From now on another program can say that these wait, and the next one can if this one ends.
      if (this.left) await this.keepNowAndThen()
      const ended = await Promise.allSettled(Array.from({ length: lanes }, () => this.lane()))
      for (const each of ended) if (each.status === 'rejected') throw each.reason
      // A search may have asked for some that are not done yet.
      await Promise.all(this.waiting.map((file) => this.hear(file)))
      this.takeInAll()
      for (const path of [...this.instruments]) {
        await this.readInstrument(path)
        await this.keepNowAndThen()
      }
      library.looked(folder, this.seen)
      this.tellOfTheRest()
    } finally {
      // Some can have been done before one that comes before them.
      this.takeInAll()
      await keep()
    }
    const { known, read } = this
    return { folder: root, ...countsIn(library, folder), known, read, passed: tally.report() }
  }

  /** Reads those files first that come nearest to what is looked for, by their names alone. */
  async readNearest(query: SoundQuery, like: SoundFamily | undefined): Promise<void> {
    const left = new Map(
      this.waiting.filter(({ isIn }) => !isIn).map((file) => [file.place.path, file] as const),
    )
    const sounds = [...left.values()].map((file) => (file.entry ??= byName(file.place.path)))
    const near = nearest(sounds, query, like).flatMap((path) => left.get(path) ?? [])
    // When the scan is called off in the middle, the answer is of what is there.
    await Promise.allSettled(near.map((file) => this.hear(file)))
    for (const file of near) this.takeIn(file)
  }

  // --- What has to be read --------------------------------------------------------------------------

  private async compare(): Promise<void> {
    const { library, reader, folder, root, files, tally, instrumentFiles } = this.given
    const { ffmpeg } = reader
    const index = library.index()
    const heardBefore = new Set(
      index.sounds.filter(({ heard }) => heard.version < HEARING_VERSION).map(({ id }) => id),
    )
    const reasons = new Map(
      index.unreadable
        .filter(({ place }) => place.folder === folder)
        .map(({ place, reason }) => [place.path, reason]),
    )
    const instruments: { place: SoundPlace; known: string | undefined }[] = []
    for (const [path, file] of files) {
      const place = { folder, ...file }
      const known = library.known(place)
      if (instrumentKind(path)) {
        if (file.size > MOST_TEXT_BYTES) tally.add('large', path)
        else instruments.push({ place, known })
        continue
      }
      if (known !== undefined) {
        this.seen.add(path)
        if (known === UNREADABLE) this.tell(path, reasons.get(path) ?? '')
        else if (heardBefore.has(known)) this.wait(place)
        else this.known += 1
      } else if (isCredit(path)) continue
      else if (!SOUNDS.has(endingOf(path)) && !isForFfmpeg(path)) this.others.push(path)
      else if (file.size > MOST_SOUND_BYTES) tally.add('large', path)
      else if (isForFfmpeg(path) && ffmpeg === null) tally.add('ffmpeg', path)
      else this.wait(place)
    }

    const isRead = ({ path, size }: FileStamp) =>
      size <= MOST_SOUND_BYTES && !(isForFfmpeg(path) && ffmpeg === null)
    const names = new Set([...files.values()].filter(isRead).map(({ path }) => nameOf(path)))
    const wasHeardBefore = (each: FileStamp) =>
      heardBefore.has(library.known({ folder, ...each }) ?? '')
    for (const { place, known } of instruments) {
      const { path } = place
      const file = instrumentFiles.get(path)
      const isSame =
        known !== undefined &&
        file !== undefined &&
        // Its family can come from what was heard, and some of its sounds are in no listing.
        !file.given.some(wasHeardBefore) &&
        (await isAsItWas(file, { root, files, isRead, names }))
      if (!isSame) {
        this.instruments.add(path)
        continue
      }
      for (const each of [place, ...file.given]) this.seen.add(each.path)
      if (known === UNREADABLE) this.odd.push({ file, refused: reasons.get(path) })
      else {
        this.known += 1
        if (file.outside !== undefined) this.odd.push({ file })
      }
    }
    // What was written again and is not read yet is away: nobody knows what it is now.
    library.looked(folder, this.seen)
    this.total = this.waiting.length + this.instruments.size
  }

  private wait(place: SoundPlace): void {
    this.waiting.push({ place, isIn: false })
    const directory = directoryOf(place.path)
    this.directories.set(directory, (this.directories.get(directory) ?? 0) + 1)
  }

  // --- Reading ----------------------------------------------------------------------------------------

  private async lane(): Promise<void> {
    try {
      for (let file = this.nextFile(); file; file = this.nextFile()) {
        await this.hear(file)
        while (this.waiting.at(this.nextIn)?.read) this.takeIn(this.waiting[this.nextIn++])
        await this.keepNowAndThen()
      }
    } catch (error) {
      // The others do not go on for an hour when the index cannot be written.
      this.next = this.waiting.length
      throw error
    }
  }

  private nextFile(): WaitingFile | undefined {
    while (this.waiting.at(this.next)?.reading) this.next += 1
    return this.waiting.at(this.next)
  }

  /** Reads a file once, whoever asks for it first. */
  private hear(file: WaitingFile): Promise<void> {
    const { reader, root, signal } = this.given
    file.reading ??= reader.hear(root, file.place.path, { signal }).then(async (read) => {
      if (!read.file) await this.mustBeThere()
      file.read = read
      this.step()
    })
    return file.reading
  }

  /**
   * Asked when a file is not there. Where it is the whole folder that has gone,
   * nothing is known of the file, and it waits still.
   */
  private async mustBeThere(): Promise<void> {
    const { root } = this.given
    if (await isFolder(root)) return
    throw new Error(
      `"${root}" went away while it was looked through. What was read until then is kept. Connect the disk it is on, and look through it again.`,
    )
  }

  private takeInAll(): void {
    for (const file of this.waiting) this.takeIn(file)
  }

  private takeIn(file: WaitingFile): void {
    if (file.isIn || !file.read) return
    file.isIn = true
    this.put(file.place, file.read)
    const directory = directoryOf(file.place.path)
    const rest = (this.directories.get(directory) ?? 0) - 1
    if (rest > 0) this.directories.set(directory, rest)
    else this.directories.delete(directory)
  }

  private put(place: SoundPlace, read: Taken<HeardFile> | Passed): void {
    if ('passed' in read) return this.passOver(place, read)
    takeIn(this.given.library, place, read)
    this.seen.add(place.path)
    this.read += 1
  }

  private async readInstrument(path: string): Promise<void> {
    const { library, reader, folder, root, signal, files, tally, instrumentFiles } = this.given
    const read = await readInstrument(this.given, path, async (place) => {
      // It is opened once, however many instruments name it. One that is hidden was not opened.
      if (![undefined, 'hidden'].includes(tally.why(place.path))) return
      this.put(place, await reader.hear(root, place.path, { signal }))
    })
    if ('passed' in read || read.file.lacked.length > 0) await this.mustBeThere()
    this.instruments.delete(path)
    this.step()
    if ('passed' in read) {
      const listed = files.get(path)
      if (listed) this.passOver({ folder, ...listed }, read)
      return
    }
    const { place, made, file } = read
    if ('refused' in made || 'without' in made) {
      const refused = 'refused' in made ? made.refused : made.without
      library.unreadable(place, refused)
      this.odd.push({ file, refused })
    } else {
      library.putInstrument(made, place)
      this.read += 1
      if (file.outside !== undefined) this.odd.push({ file })
    }
    instrumentFiles.set(path, file)
    for (const each of [place, ...file.given]) this.seen.add(each.path)
  }

  private step(): void {
    this.done += 1
    this.given.onProgress?.(this.progress)
  }

  /** Writes the index from time to time, and for no more than a tenth of the time. */
  private async keepNowAndThen(): Promise<void> {
    const from = performance.now()
    if (from < this.keepAtMs) return
    this.keepAtMs = Infinity
    await this.given.keep()
    const to = performance.now()
    this.keepAtMs = to + Math.max(KEEP_MS, 9 * (to - from))
  }

  // --- What is passed over ------------------------------------------------------------------------------

  private passOver(place: SoundPlace, read: Passed): void {
    const { path } = place
    const { passed, said } = read
    if (!read.file) {
      this.given.tally.add(passed, path, said === undefined ? {} : { said })
      return
    }
    takeIn(this.given.library, place, read)
    this.seen.add(path)
    this.tell(path, reasonOf(read))
  }

  private tell(path: string, reason: string): void {
    if (reason === TOO_LONG) this.given.tally.add('long', path)
    else this.given.tally.add('unreadable', path, { said: reason })
  }

  /** Says what can be said once all that is in the folder has been read. */
  private tellOfTheRest(): void {
    const { tally, instrumentFiles } = this.given
    // Many instruments are written in several files. One that makes nothing by itself is a part of another.
    const parts = new Set(
      [...instrumentFiles.values()].flatMap(({ path, given }) =>
        given.flatMap((each) => (each.path === path || !this.seen.has(path) ? [] : each.path)),
      ),
    )
    for (const { file, refused } of this.odd) {
      const { path, outside } = file
      if (parts.has(path)) continue
      if (outside !== undefined) {
        const said = 'It names a file outside the folder, or by its whole path.'
        tally.add('outside', path, { said, names: outside })
      } else this.tell(path, refused ?? '')
    }
    for (const path of this.others) if (!this.seen.has(path)) tally.add('other', path)
  }
}
