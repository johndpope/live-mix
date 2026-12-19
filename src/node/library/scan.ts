// A folder looked through. Its files are listed first, and then it is known by
// name what is there. Those that the library has and that have not changed are
// not opened. The rest is read a few at a time, sounds first and then the files
// that make instruments of them, and what was read is kept from time to time:
// a scan can take an hour, and whoever ends it in the middle keeps that much.
//
// Files are done out of order and taken in by the order of the listing. A sound
// is called by the first of its places, so two copies of one would otherwise be
// called by whichever was read quicker.

import { type HeardFile } from '../../library/hear-file'
import { HEARING_VERSION } from '../../library/hear/index'
import { UNREADABLE } from '../../library/library'
import { type SoundQuery } from '../../library/search'
import { directoryOf } from '../../library/sets'
import { type LibrarySound, type SoundFamily, type SoundPlace } from '../../library/types'
import { isCredit } from './credits'
import { Finder, isHidden, type NamedFolder, nameOf } from './find-sound'
import { isReadHere, kindOf } from './kinds'
import { filesOf, isFolder } from './listing'
import { asRemembered, isWorthAnother, takeIn, whyOf, withoutRecordings } from './passed'
import {
  MOST_INSTRUMENT_BYTES,
  MOST_SOUND_BYTES,
  type FileStamp,
  type Passed,
  type Taken,
} from './read-file'
import { Room } from './room'
import {
  type Concerned,
  concernedBy,
  isAnother,
  isAsItWas,
  keyOf,
  type ListedFolder,
  mayLieIn,
  type OtherFolder,
  thatPlay,
} from './scan-again'
import { byName, nearest } from './scan-answers'
import { heardElsewhere } from './scan-elsewhere'
import {
  type InstrumentsFolder,
  type OpenFolder,
  readInstrument,
  type ReadInstrument,
} from './scan-instruments'
import { countsIn, type ScanReport, type Tally } from './scan-report'
import { type GivenFile, type InstrumentFile, isOfOlder, type Waiting } from './store'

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

/** The least time between one writing of the index and the next. */
const KEEP_MS = 10_000

/** Whether the library knows what is in a file, by what it says of its place. */
const isRead = (known: string | undefined): boolean => known !== undefined && known !== UNREADABLE

/** A sound's file that waits to be read, or to be taken in after those before it. */
interface WaitingFile {
  readonly place: SoundPlace
  /** What a search knows it by. */
  entry?: LibrarySound
  reading?: Promise<void>
  read?: Taken<HeardFile> | Passed
  /** Whether it was not opened, since another folder has it too. */
  readonly isKnown: boolean
  isIn: boolean
}

/** What a scan is given to start with. */
export interface ScanStart extends OpenFolder {
  readonly files: ReadonlyMap<string, FileStamp>
  readonly tally: Tally
  /** What is known of the instruments' files of this folder, by their paths. It is kept up to date. */
  readonly instrumentFiles: Map<string, InstrumentFile>
  /**
   * The other folders of the library. An instrument can name sounds in any of
   * them. It is asked each time, since one can be forgotten meanwhile.
   */
  readonly others?: () => readonly OtherFolder[]
  /** How many files are worked on at a time. */
  readonly lanes: number
  /** Writes the index. */
  readonly keep: () => Promise<void>
  readonly onProgress?: (progress: ScanProgress) => void
}

/** A scan of one folder whose files have been listed. */
export class Scan {
  private readonly waiting: WaitingFile[] = []
  /** The files of instruments that wait. */
  private readonly instruments = new Set<string>()
  /** Those of them that have not changed, and that an older version has made instruments of. */
  private readonly madeByOlder = new Set<string>()
  /** Those of them that have not changed either, and that are made of a file that has, or that came or went. */
  private readonly madeOfOthers = new Set<string>()
  /** How many sounds wait in each directory. */
  private readonly directories = new Map<string, number>()
  /** The instruments of other folders that may be other ones when this has ended. */
  private readonly concerned = new Set<Concerned>()
  /** The files that are there and that the library has. */
  private readonly seen = new Set<string>()
  /** Those of other kinds. An instrument's file can name one of them even so. */
  private readonly others: string[] = []
  /** The files of instruments that make none, with the reason, and those that name something outside. */
  private readonly odd: {
    readonly file: InstrumentFile
    readonly refused?: string
    /** It is in the library, with what of it lies in the folder. */
    readonly isIn?: true
  }[] = []
  /** The names of all files that are listed, as names are compared. */
  private readonly names: ReadonlySet<string>
  /** For what instruments ask to have heard. Whoever wants a sound meanwhile does not wait for all of it. */
  private readonly room: Room
  private known = 0
  private read = 0
  private again = 0
  private changed = 0
  private anew = 0
  private done = 0
  private total = 0
  /** The first file that nobody has begun to read, and the first that is not taken in. */
  private next = 0
  private nextIn = 0
  /** When the index is to be written again. */
  private keepAtMs = 0

  private constructor(private readonly given: ScanStart) {
    this.names = new Set([...given.files.keys()].map(nameOf))
    this.room = new Room(given.lanes)
  }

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

  /** What can still become another instrument in other folders. They are told of in the same form. */
  get leftElsewhere(): readonly Waiting[] {
    return [...this.concerned].map(({ folder, path }) => {
      return { folder, done: 0, total: 0, directories: [], instruments: [path] }
    })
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
      // It knows by now what is here.
      const finder = this.finder()
      for (const path of [...this.instruments]) {
        await this.readInstrument(path, finder)
        await this.keepNowAndThen()
      }
      library.looked(folder, this.seen)
      for (const each of [...this.concerned]) {
        await this.readElsewhere(each, finder)
        await this.keepNowAndThen()
      }
      this.tellOfTheRest()
    } finally {
      // Some can have been done before one that comes before them.
      this.takeInAll()
      await keep()
    }
    const { known, read, again, changed, anew } = this
    return {
      ...{ folder: root, ...countsIn(library, folder), known, read },
      ...(again > 0 && { again }),
      ...(changed > 0 && { changed }),
      ...(anew > 0 && { anew }),
      passed: tally.report(),
    }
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
    const { decoder } = reader
    const index = library.index()
    const elsewhere = heardElsewhere(index, root, this.given.others?.() ?? [])
    /** Those that were heard by the ear of today. */
    const heard = new Set(
      index.sounds.filter(({ heard }) => heard.version >= HEARING_VERSION).map(({ id }) => id),
    )
    /** Those that were heard by one before it, and are heard again. */
    const older = new Set(index.sounds.map(({ id }) => id).filter((id) => !heard.has(id)))
    const reasons = new Map(
      index.unreadable
        .filter(({ place }) => place.folder === folder && !place.stretch)
        .map(({ place, reason }) => [place.path, reason]),
    )
    const instruments: SoundPlace[] = []
    for (const [path, file] of files) {
      const place = { folder, ...file }
      const kind = kindOf(path)
      const known = library.known(place)
      if (kind === 'instrument') {
        if (file.size > MOST_INSTRUMENT_BYTES) tally.add('large', path)
        else instruments.push(place)
      } else if (known !== undefined) {
        this.seen.add(path)
        const reason = known === UNREADABLE ? (reasons.get(path) ?? '') : undefined
        const isToBeHeard =
          reason === undefined ? !heard.has(known) : isWorthAnother(reason, place, decoder)
        if (isToBeHeard) this.wait(place)
        else if (reason === undefined) this.known += 1
        else this.tell(path, reason)
      } else if (isCredit(path) || kind === 'silent') continue
      else if (kind === 'other') this.others.push(path)
      else if (kind !== 'sound' && kind !== 'packed') tally.add(kind, path)
      else if (file.size > MOST_SOUND_BYTES) this.passOver(place, { passed: 'large', file })
      else if (!isReadHere(path, decoder)) tally.add('ffmpeg', path)
      else this.wait(place, elsewhere(file))
    }
    // What an instrument lacked can be back as it was, and is found only when it
    // is not away. What is hidden is in no listing, and is taken to be there still.
    const hidden = [...filesOf(index, folder).keys()].filter(isHidden)
    library.looked(folder, [...files.keys(), ...hidden])
    // This version hears or reads them in another way, though no file of theirs is another one.
    const byOlder = new Set([
      ...thatPlay((id) => older.has(id), index),
      ...[...instrumentFiles.values()].filter(isOfOlder).map(({ path }) => keyOf(folder, path)),
    ])
    const old = new Set([...byOlder, ...thatPlay((id) => !heard.has(id), index)])
    await this.compareInstruments(instruments, reasons, { old, byOlder })
    // What was written again and is not read yet is away: nobody knows what it is now.
    library.looked(folder, this.seen)
    this.total = this.waiting.filter(({ isKnown }) => !isKnown).length + this.instruments.size
  }

  /** Finds out which instruments have to be read again, here and in the other folders. */
  private async compareInstruments(
    instruments: readonly SoundPlace[],
    reasons: ReadonlyMap<string, string>,
    { old, byOlder }: Readonly<Record<'old' | 'byOlder', ReadonlySet<string>>>,
  ): Promise<void> {
    const { library, folder, files, instrumentFiles, others = () => [] } = this.given
    // One that is gone is read again when it is back. All that is kept of it would
    // add up with every folder that gets another name.
    for (const path of instrumentFiles.keys()) if (!files.has(path)) instrumentFiles.delete(path)
    const listed: ListedFolder = {
      ...this.given,
      ...{ files, names: this.names, others: others(), old, finder: this.finder() },
      waiting: new Set(this.waiting.map(({ place }) => nameOf(place.path))),
    }
    for (const place of instruments) {
      const { path } = place
      const known = library.known(place)
      const file = instrumentFiles.get(path)
      if (known === undefined || !file || !(await isAsItWas(listed, file))) {
        this.instruments.add(path)
        if (known === undefined || !file) continue
        if (!byOlder.has(keyOf(folder, path))) this.madeOfOthers.add(path)
        else if (isRead(known)) this.madeByOlder.add(path)
        continue
      }
      this.hasSeen(file)
      if (known === UNREADABLE) this.odd.push({ file, refused: reasons.get(path) })
      else {
        this.known += 1
        if (file.outside !== undefined) this.odd.push({ file, isIn: true })
      }
    }
    const { concerned, given } = await concernedBy(listed)
    for (const each of concerned) this.concerned.add(each)
    for (const path of given) this.seen.add(path)
  }

  /** Has a file read, or with what is known of it only taken in when its turn has come. */
  private wait(place: SoundPlace, read?: Taken<HeardFile>): void {
    const reading = read && Promise.resolve()
    this.waiting.push({ place, read, reading, isKnown: read !== undefined, isIn: false })
    const directory = directoryOf(place.path)
    this.directories.set(directory, (this.directories.get(directory) ?? 0) + 1)
  }

  /** An instrument's file is there, and what it was made of here. */
  private hasSeen({ path, given }: InstrumentFile): void {
    this.seen.add(path)
    for (const each of given) if (each.folder === undefined) this.seen.add(each.path)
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
    this.put(file.place, file.read, file.isKnown)
    const directory = directoryOf(file.place.path)
    const rest = (this.directories.get(directory) ?? 0) - 1
    if (rest > 0) this.directories.set(directory, rest)
    else this.directories.delete(directory)
  }

  private put(place: SoundPlace, read: Taken<HeardFile> | Passed, isKnown = false): void {
    if ('passed' in read) return this.passOver(place, read)
    const { library } = this.given
    // One that the library has as it was is read once more only where an older ear has heard it.
    const isAgain = isRead(library.known(place))
    const isChanged = library.isChanged(place)
    takeIn(library, place, read)
    this.seen.add(place.path)
    if (isKnown) this.known += 1
    else this.countRead({ isAgain, isChanged })
  }

  private countRead(file: {
    readonly isAgain: boolean
    readonly isChanged: boolean
    readonly isAnew?: boolean
  }): void {
    this.read += 1
    if (file.isAgain) this.again += 1
    if (file.isChanged) this.changed += 1
    if (file.isAnew) this.anew += 1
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

  // --- Reading instruments ----------------------------------------------------------------------------

  private async readInstrument(path: string, finder: Finder): Promise<void> {
    const { folder, root, files, instrumentFiles } = this.given
    const read = await this.make({ id: folder, root }, path, finder)
    if ('passed' in read || read.file.lacked.length > 0) await this.mustBeThere()
    this.instruments.delete(path)
    this.step()
    if ('passed' in read) {
      const listed = files.get(path)
      if (listed) this.passOver({ folder, ...listed }, read)
      return
    }
    const { file } = read
    const isAgain = this.madeByOlder.has(path)
    // It can be as it was, and play a recording that is another one now.
    const isAnew = this.madeOfOthers.has(path)
    const isChanged = !isAgain && !isAnew && instrumentFiles.has(path)
    const refused = this.putInstrument(read)
    if (refused !== undefined) this.odd.push({ file, refused })
    else {
      this.countRead({ isAgain, isChanged, isAnew })
      if (file.outside !== undefined) this.odd.push({ file, isIn: true })
    }
    instrumentFiles.set(path, file)
    this.hasSeen(file)
  }

  /** Reads an instrument of another folder again, when it can be more than it was by what is here. */
  private async readElsewhere(concerned: Concerned, finder: Finder): Promise<void> {
    const { folder, path, isChanged } = concerned
    const other = this.otherFolder(folder)
    const file = other?.instrumentFiles.get(path)
    if (other?.isKnown && file) {
      const isToBeRead = isChanged || (await isAnother({ ...this.given, finder }, other, file))
      const read = isToBeRead && (await this.make(other, path, finder))
      // One that cannot be read is for a look through its own folder to tell of.
      if (read && 'made' in read && this.otherFolder(folder)) {
        this.putInstrument(read)
        other.instrumentFiles.set(path, read.file)
      }
    }
    this.concerned.delete(concerned)
  }

  /**
   * Reads an instrument's file. When a folder was forgotten meanwhile that it has
   * a sound from, it is read once more, and has what there is without that.
   */
  private async make(
    folder: NamedFolder,
    path: string,
    finder: Finder,
  ): Promise<ReadInstrument | Passed> {
    const at = this.instrumentsIn(folder, finder)
    const isForgotten = ({ folder: its = this.given.folder }: GivenFile) =>
      its !== this.given.folder && !this.otherFolder(its)
    let read = await readInstrument(at, path)
    while ('made' in read && read.file.given.some(isForgotten)) {
      read = await readInstrument(at, path)
    }
    return read
  }

  /** Takes in what a file makes, or the reason why it makes none, and answers with that. */
  private putInstrument({ place, made }: ReadInstrument): string | undefined {
    const { library } = this.given
    if (!('refused' in made) && !('without' in made)) {
      library.putInstrument(made, place)
      return undefined
    }
    const refused = 'refused' in made ? made.refused : withoutRecordings(made.without)
    library.unreadable(place, refused)
    return refused
  }

  /** A folder while its instruments are read, this one or another. */
  private instrumentsIn({ id: folder, root }: NamedFolder, finder: Finder): InstrumentsFolder {
    const { library, reader, signal } = this.given
    return {
      ...{ library, reader, folder, root, signal, finder },
      ...(folder === this.given.folder && { mayLie: mayLieIn(this.names) }),
      hear: (place, from) => this.hearNamed(place, from),
      take: (place, read, name) => this.takeNamed(place, read, name),
    }
  }

  /** Reads a file that an instrument names, or a stretch of one. One that was passed over is not opened again. */
  private async hearNamed(
    { folder, path, stretch }: SoundPlace,
    root: string,
  ): Promise<Taken<HeardFile> | Passed | undefined> {
    const { reader, signal, tally } = this.given
    const why = folder === this.given.folder ? tally.why(path) : undefined
    // One that is hidden was not opened, and a part of one that is too long is another sound.
    const isOpen =
      why === undefined || why === 'hidden' || (stretch && (why === 'long' || why === 'large'))
    if (!isOpen) return undefined
    return this.room.for(1, () => reader.hear(root, path, { stretch, signal }))
  }

  private takeNamed(place: SoundPlace, read: Taken<HeardFile> | Passed, name?: string): void {
    const { library, folder } = this.given
    if (place.folder === folder && !place.stretch) return this.put(place, read)
    // Nothing is put into a folder that was forgotten meanwhile. And a stretch is
    // no file: the instrument says that it lacks it, and nobody is told of it twice.
    if (place.folder !== folder && !this.otherFolder(place.folder)) return
    if (!place.stretch || 'made' in read) takeIn(library, place, read, name)
  }

  private otherFolder(folder: string): OtherFolder | undefined {
    return this.given.others?.().find(({ id }) => id === folder)
  }

  /** Looks for sounds in all folders that can be looked in, by what the library knows of them now. */
  private finder(): Finder {
    const { library, reader, folder: id, root, others = () => [] } = this.given
    const folders = () => [{ id, root }, ...others().filter(({ isKnown }) => isKnown)]
    return new Finder(library, reader, folders)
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
    this.tell(path, asRemembered(read))
  }

  private tell(path: string, reason: string): void {
    const { why, said } = whyOf(reason)
    this.given.tally.add(why, path, said === undefined ? {} : { said })
  }

  /** Says what can be said once all that is in the folder has been read. */
  private tellOfTheRest(): void {
    const { tally, instrumentFiles } = this.given
    // Many instruments are written in several files. One that makes nothing by itself is a part of another.
    const parts = new Set(
      [...instrumentFiles.values()].flatMap(({ path, given }) =>
        given.flatMap((each) => (each.path === path || each.folder !== undefined ? [] : each.path)),
      ),
    )
    for (const { file, refused, isIn } of this.odd) {
      const { path, outside } = file
      if (parts.has(path)) continue
      if (outside !== undefined) {
        const said = 'It names a file outside the folder, or by its whole path.'
        tally.add(isIn ? 'partly' : 'outside', path, { said, names: outside })
      } else this.tell(path, refused ?? '')
    }
    for (const path of this.others) if (!this.seen.has(path)) tally.add('other', path)
  }
}
