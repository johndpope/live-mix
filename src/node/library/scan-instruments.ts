// The files in a folder that say how sounds fit together. Such a file names
// others by their paths, and somebody else wrote it: it can name whatever they
// like. So each path goes through the one gate into a folder that a person
// named, and what lies outside of those is not opened.
//
// All the sounds of one are asked for at once, and are read side by side. They
// are taken in by the order in which they were asked for, so that two that are
// the same have the same name in every scan.

import { type HeardFile } from '../../library/hear-file'
import { HEARING_VERSION } from '../../library/hear/index'
import { readInstrumentFile } from '../../library/instrument-file'
import {
  INSTRUMENT_FILES,
  type InstrumentHost,
  type MadeInstrument,
  type NamedSound,
  type NamedStretch,
} from '../../library/instrument-host'
import { UNREADABLE, type SoundLibrary } from '../../library/library'
import { directoryOf } from '../../library/sets'
import { type LibrarySound, type SoundPlace, type SoundStretch } from '../../library/types'
import { type Finder, type FoundFile, isBesideAlone, type Naming } from './find-sound'
import { type Refused } from './inside'
import { instrumentKind } from './kinds'
import { asRemembered, canHoldSounds, isOfDecoder } from './passed'
import { notOpened, type Passed, type Reader, type Taken, type Unread } from './read-file'
import { shown } from './scan-report'
import { type GivenFile, type InstrumentFile, READERS } from './store'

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

/** A folder while the instruments in it are read, and who has their sounds heard. */
export interface InstrumentsFolder extends OpenFolder, Pick<Naming, 'mayLie'> {
  readonly finder: Finder
  /** Reads a file, or a stretch of one, from under a whole path. Undefined for one that was passed over before. */
  readonly hear: (place: SoundPlace, root: string) => Promise<Taken<HeardFile> | Passed | undefined>
  /** Takes in what was read. */
  readonly take: (place: SoundPlace, read: Taken<HeardFile> | Passed, name?: string) => void
}

/** An instrument's file that was read, and what it makes of the sounds that are there. */
export interface ReadInstrument {
  readonly place: SoundPlace
  readonly made: MadeInstrument
  readonly file: InstrumentFile
  /** The sounds that it names by their ids, those that are lacking as well. */
  readonly ids: ReadonlySet<string>
}

/**
 * How much is kept of what is lacking and of what is unsure, in signs. Each is
 * looked for again with every scan, and somebody could name half a million. A
 * program writes down more of each sound than its path, and names a few hundred
 * at the most.
 */
const MOST_KEPT = { paths: 10_000, sounds: 100_000, unsure: 100_000 }

/** Reads an instrument's file, with the sounds that it names. Those of a listing have been read before it. */
export async function readInstrument(
  at: InstrumentsFolder,
  path: string,
): Promise<ReadInstrument | Passed> {
  const { reader, folder, root, signal } = at
  const kind = instrumentKind(path) ?? 'sfz'
  const read = await reader.instrument(root, path, INSTRUMENT_FILES[kind], { signal })
  if ('passed' in read) {
    if (!read.file) return read
    // What is wrong lies in the file, as where its reader refuses it. It named nothing by then.
    const file: InstrumentFile = { folder, path, given: [], lacked: [], readers: READERS }
    const made = { refused: asRemembered(read) }
    return { place: { folder, ...read.file, path }, made, file, ids: new Set() }
  }
  const names = new Names(at, path)
  const host: InstrumentHost = {
    include: (path) => names.include(path),
    sound: (named, stretch) => names.sound(named, stretch),
  }
  const name = path.slice(path.lastIndexOf('/') + 1, -1 - kind.length)
  const made = await readInstrumentFile(read.made, kind, host, name, directoryOf(path)).finally(
    () => names.settled(),
  )
  const file: InstrumentFile = { folder, path, ...names.found, readers: READERS }
  return { place: { folder, ...read.file, path }, made, file, ids: names.ids }
}

/** The sound that lies at a place, as it is by what the library knows. */
function soundAt(library: SoundLibrary, place: SoundPlace): LibrarySound | undefined {
  const id = library.known(place)
  // To ask for what is no id has the library go through all that it has.
  const entry = id === undefined || id === UNREADABLE ? undefined : library.get(id)
  return entry?.type === 'sound' ? entry : undefined
}

/** Why a file that has not changed since gives no sound. Undefined for one that does, or that nobody has read. */
export function reasonOf(library: SoundLibrary, place: SoundPlace): string | undefined {
  const unread = library.unreadAt(place)
  return unread?.place.away ? undefined : unread?.reason
}

/**
 * A stretch counted from the start of its file, where what it was counted from
 * can be a stretch itself, with what is done to that.
 */
function stretchIn(whole: SoundStretch | undefined, asked: SoundStretch): SoundStretch {
  const { from: start = 0, to: last = Infinity } = whole ?? {}
  const [from, to] = [start + asked.from, Math.min(last, start + asked.to)]
  // Its end fades only where that is the end of this as well.
  const fade = asked.fade ?? (to === last ? whole?.fade : undefined)
  const turned = asked.turned ?? whole?.turned
  return { from, to, ...(fade !== undefined && { fade }), ...(turned !== undefined && { turned }) }
}

/** A file that was looked for, and why it gives no sound where that is known. */
type Looked = (FoundFile & { readonly reason?: string }) | { readonly refused: Refused }

/** What an instrument's file names, looked for and read as whoever reads that file asks for it. */
class Names implements InstrumentHost {
  readonly ids = new Set<string>()
  private readonly given = new Map<string, GivenFile>()
  private readonly lacked = new Map<string, string | NamedSound>()
  private readonly unsure = new Map<string, NamedSound>()
  private readonly room = { ...MOST_KEPT }
  private outside: string | undefined
  /** What was looked for. Many stretches of one file are asked for one by one. */
  private readonly looked = new Map<string, Promise<Looked>>()
  private readonly asked: Promise<unknown>[] = []
  private readonly from: string

  constructor(
    private readonly at: InstrumentsFolder,
    private readonly path: string,
  ) {
    this.from = directoryOf(path)
  }

  /** What came of it: the files that were there, and what was not. */
  get found(): Omit<InstrumentFile, 'folder' | 'path' | 'readers'> {
    const { given, lacked, unsure, outside } = this
    return {
      ...{ given: [...given.values()], lacked: [...lacked.values()] },
      ...(unsure.size > 0 && { unsure: [...unsure.values()] }),
      ...(outside && { outside }),
    }
  }

  /** Ends when nothing is read for it any more. Whoever asked may not have waited for all of it. */
  async settled(): Promise<void> {
    await Promise.all(this.asked)
  }

  async include(named: string): Promise<string | undefined> {
    const { reader, folder, root, signal } = this.at
    const found = await reader.text(root, named, { from: this.from, signal })
    if ('passed' in found) return this.lack(named, found.passed)
    this.give({ folder: { id: folder, root }, file: found.file })
    return found.made
  }

  sound(named: NamedSound, stretch?: NamedStretch): Promise<LibrarySound | undefined> {
    const sound = this.read(named, stretch, this.asked.at(-1))
    this.asked.push(sound.catch(() => undefined))
    return sound
  }

  /** Finds a sound, and has it heard when that is to be done. `before` ends when the one before it is in. */
  private async read(
    named: NamedSound,
    stretch: NamedStretch | undefined,
    before: Promise<unknown> | undefined,
  ): Promise<LibrarySound | undefined> {
    const { library, signal, hear, take } = this.at
    signal.throwIfAborted()
    if (named.id !== undefined) return this.byId(named, named.id, stretch, before)
    const found = await this.find(named)
    if ('refused' in found) {
      await before
      return this.lack(named, notOpened(found.refused).passed)
    }
    const { folder, file, reason } = found
    const whole: SoundPlace = { folder: folder.id, ...file }
    const place = stretch ? { ...whole, stretch: stretchIn(undefined, stretch) } : whole
    // One that is in a listing has been heard by the ear of today. Others are in none.
    const known = soundAt(library, place)
    const isToBeHeard = !known || known.heard.version < HEARING_VERSION
    const isClosed = reason !== undefined && !(stretch && canHoldSounds(reason))
    const read = isToBeHeard && !isClosed ? await hear(place, folder.root) : undefined
    await before
    if (read) take(place, read, stretch?.name)

    const sound = soundAt(library, place)
    if (!sound) {
      // It is there and gives none. Where that lies in the file, it is so until that changes.
      const isOfFile = read && 'passed' in read && read.file
      const why = isOfFile ? asRemembered(read) : reasonOf(library, whole)
      if (why === undefined || isOfDecoder(why)) return this.lack(named, 'unreadable')
    }
    this.give(found)
    if (found.isUnsure) this.keep(this.unsure, 'unsure', named)
    return sound
  }

  /**
   * A sound that is named by its id. It is what it is wherever it lies, so the
   * instrument has it also while its folder is away, and nothing is opened but
   * for a stretch of it that nobody has heard yet.
   */
  private async byId(
    named: NamedSound,
    id: string,
    stretch: NamedStretch | undefined,
    before: Promise<unknown> | undefined,
  ): Promise<LibrarySound | undefined> {
    const { library, finder, hear, take } = this.at
    this.ids.add(id)
    const entry = library.get(id)
    const sound = entry?.type === 'sound' ? entry : undefined
    if (sound && !stretch) return sound
    const places = (sound?.places ?? []).map((place): SoundPlace => ({
      ...place,
      stretch: stretch && stretchIn(place.stretch, stretch),
    }))
    for (const place of places) {
      const known = soundAt(library, place)
      if (known && known.heard.version >= HEARING_VERSION) return known
    }
    for (const [i, place] of places.entries()) {
      const folder = finder.folderOf(place)
      const read = folder && (await hear(place, folder.root))
      // Its file can have come back with another time, and what is heard is kept under that.
      const now = { ...place, ...read?.file, path: place.path }
      const isAnew = now.size !== place.size || now.changedMs !== place.changedMs
      const whole = { ...now, stretch: sound?.places[i].stretch }
      const all = folder && isAnew ? await hear(whole, folder.root) : undefined
      await before
      // Another recording can lie there by now, and a stretch of that is none of this one.
      if (all) take(whole, all)
      if (all && library.known(whole) !== id) continue
      if (read) take(place, read, stretch?.name)
      const heard = soundAt(library, now)
      if (heard) return heard
    }
    await before
    return this.lack(named, sound ? 'unreadable' : 'gone')
  }

  private find(named: NamedSound): Promise<Looked> {
    const key = JSON.stringify(named)
    const found = this.looked.get(key) ?? this.lookFor(named)
    this.looked.set(key, found)
    return found
  }

  private async lookFor(named: NamedSound): Promise<Looked> {
    const { library, finder, folder, root, mayLie } = this.at
    const at = { folder: { id: folder, root }, path: this.path, mayLie }
    const found = await finder.find(named, at)
    if ('refused' in found) return found
    return { ...found, reason: reasonOf(library, { folder: found.folder.id, ...found.file }) }
  }

  private give({ folder: { id }, file }: FoundFile): void {
    const { path, size, changedMs } = file
    const folder = id === this.at.folder ? undefined : id
    this.given.set(`${id}\n${path}`, { path, size, changedMs, ...(folder && { folder }) })
  }

  private lack(named: string | NamedSound, passed: Unread): undefined {
    const isPath = typeof named === 'string' || isBesideAlone(named)
    const its = typeof named !== 'string' && isPath ? (named.beside ?? named.name) : named
    if (typeof its === 'string' && passed === 'outside') this.outside ??= shown(its)
    this.keep(this.lacked, isPath ? 'paths' : 'sounds', its)
  }

  /** Keeps what was named for the scans to come, as long as there is room. */
  private keep<T>(all: Map<string, T>, kind: keyof typeof MOST_KEPT, named: T): void {
    const key = JSON.stringify(named)
    if (all.has(key)) return
    this.room[kind] -= key.length
    if (this.room[kind] >= 0) all.set(key, named)
  }
}
