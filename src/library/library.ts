// The sounds a person has, as a scan of their folders finds them and as people
// and models correct them. The two are kept apart from each other: what was
// read can be read again, and what was said cannot. What is believed of a sound
// is judged from both when somebody asks, and is never kept itself.
//
// A library can hold tens of thousands of sounds while a scan goes on, so to
// take one in touches that sound and its directory and nothing else. The files
// of a directory are held together because they are what an instrument is made
// of.

import {
  isId,
  readCorrection,
  readKept,
  type LibraryCorrections,
  type LibraryIndex,
  type UnreadFile,
} from './entry'
import { Heirs } from './heirs'
import { comparedName, versionName } from './instruments/own-file'
import { judge, judgeInstrument } from './judge'
import { mergeNames, readName } from './names'
import { searchLibrary, type SearchResult, type SoundQuery } from './search'
import { directoryOf, instrumentsIn } from './sets'
import {
  SOUND_FAMILIES,
  type Correction,
  type HeardSound,
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
  type SoundHeader,
  type SoundPlace,
  type SoundStretch,
} from './types'
import { cleaned } from './words'

/** What `known` answers for a file that could not be read and has not changed since. */
export const UNREADABLE = 'unreadable'

const LONGEST_NAME = 120
const LONGEST_REASON = 200

/** A file that was read and listened to. */
export interface FoundSound {
  /** From `soundId`. */
  readonly id: string
  readonly header: SoundHeader
  readonly heard: HeardSound
  readonly place: SoundPlace
  /** What to call it, for a file whose own name says nothing. It is read for what it says, too. */
  readonly name?: string
}

/** How much there is of everything. */
export interface LibraryCounts {
  readonly sounds: number
  readonly families: Readonly<Record<SoundFamily, number>>
  readonly loops: number
  readonly instruments: number
  /** Sounds that are in none of their places now. */
  readonly away: number
  /** Files that are there and could not be read. */
  readonly unreadable: number
}

/** The files of one directory, and the stretches of them that are sounds of their own, each by its place. */
interface Directory {
  readonly spots: Map<string, Spot>
  /** The instruments that their names make, until something in it changes. */
  sets: readonly LibraryInstrument[] | null
  /** Those that they made when that was last looked at. */
  before: readonly LibraryInstrument[] | null
}

/** A place, and what lies there, or the reason why that could not be read. */
interface Spot {
  place: SoundPlace
  readonly directory: Directory
  readonly holds: HeldSound | HeldInstrument | string
}

interface HeldSound {
  readonly type: 'sound'
  readonly id: string
  header: SoundHeader
  heard: HeardSound
  name: string | undefined
  readonly spots: Set<Spot>
  /** Where it lay, when another file lies at its only place now. */
  was: SoundPlace | null
  /** What is believed of it, until something about it changes. */
  entry: LibrarySound | null
}

/** An instrument that has a file of its own. */
interface HeldInstrument {
  readonly type: 'instrument'
  readonly id: string
  made: LibraryInstrument
  readonly spots: Set<Spot>
  entry: LibraryInstrument | null
}

/** The instruments, as they were worked out last. */
interface Instruments {
  readonly listed: readonly LibraryInstrument[]
  /** Those too that are not listed any more: a piece can have been kept with the id of one. */
  readonly byId: ReadonlyMap<string, LibraryInstrument>
}

/** A person's sounds: what is in their folders, what it is, and what is nearest to a wish. */
export class SoundLibrary {
  private readonly heldSounds = new Map<string, HeldSound>()
  private readonly heldInstruments = new Map<string, HeldInstrument>()
  /** The places of files that could not be read. */
  private readonly failed = new Set<Spot>()
  private readonly folders = new Map<string, Map<string, Directory>>()
  private readonly said = new Map<string, readonly Correction[]>()
  /** Which of the instruments that names make took the place of which. */
  private readonly heirs = new Heirs()
  /** While it reads what was kept, nothing takes the place of anything. */
  private isReading = false
  // What was answered last. A search keeps what it worked out of a list for as long as it is the same.
  private allSounds: readonly LibrarySound[] | null = null
  private allInstruments: Instruments | null = null

  constructor(
    /** How many things in what was kept could not be read, and were left out. */
    readonly leftOut = 0,
  ) {}

  /** The library that was kept as `index()` and `corrections()`. Whatever is malformed is left out. */
  static from(index: unknown, corrections: unknown): SoundLibrary {
    const kept = readKept(index, corrections)
    const library = new SoundLibrary(kept.leftOut)
    library.isReading = true
    for (const each of kept.followed ?? []) library.heirs.follow(each)
    for (const { id, said } of kept.corrections) {
      for (const correction of said) library.correct(id, correction)
    }
    for (const { places, replaced, ...read } of kept.sounds) {
      const sound = library.hold(read)
      if (replaced) sound.was = marked(places[0], true)
      else for (const place of places) library.lay(place, sound)
    }
    for (const instrument of kept.instruments) {
      for (const place of instrument.places) library.putInstrument(instrument, place)
    }
    for (const { place, reason } of kept.unreadable) library.unreadable(place, reason)
    library.isReading = false
    return library
  }

  /** What was read of every file, to keep as JSON. */
  index(): LibraryIndex {
    // What took the place of an instrument has to be known by then.
    for (const directory of this.directories()) {
      if (directory.before && directory.before.length > 0) this.setsOf(directory)
    }
    const followed = this.heirs.kept()
    return {
      version: 1,
      sounds: [...this.heldSounds.values()].map((sound) => {
        const { id, header, heard, name, was } = sound
        const places = placesOf(sound)
        return { id, header, heard, name, places, ...(was && { replaced: true }) }
      }),
      instruments: [...this.heldInstruments.values()].map((instrument) => {
        return { ...instrument.made, places: placesOf(instrument) }
      }),
      unreadable: reasonsOf(this.failed),
      ...(followed.length > 0 && { followed }),
    }
  }

  /** What was said of every entry, to keep as JSON. */
  corrections(): LibraryCorrections {
    return { version: 1, corrections: [...this.said].map(([id, said]) => ({ id, said })) }
  }

  // --- What a scan says -------------------------------------------------------------------------

  /**
   * The id of what lies at a place, when the file has not changed since it was
   * read and so need not be read again. `UNREADABLE` for one that could not be.
   */
  known(place: SoundPlace): string | undefined {
    const spot = this.spotAt(place)
    return spot && (typeof spot.holds === 'string' ? UNREADABLE : spot.holds.id)
  }

  /** Whether the file at a place was read once, and is another one since. */
  isChanged(place: SoundPlace): boolean {
    return this.laidAt(place) !== undefined && this.known(place) === undefined
  }

  /** The file at a place that could not be read, with the reason, as long as it has not changed. */
  unreadAt(place: SoundPlace): UnreadFile | undefined {
    const spot = this.spotAt(place)
    return typeof spot?.holds === 'string' ? { place: spot.place, reason: spot.holds } : undefined
  }

  /** Takes in a file that was read. A sound that the library has gets one more place. */
  put({ place, ...read }: FoundSound): void {
    const before = this.heldSounds.get(read.id)?.header.facts
    const sound = this.hold(read)
    this.lay(place, sound)
    // A copy can say what the others do not. A lone file that was written again says it all anew.
    if (sound.spots.size > 1) {
      sound.header = { ...read.header, facts: { ...before, ...read.header.facts } }
    }
  }

  /** Takes in an instrument that a file of its own makes, as `readInstrumentFile` gives it. */
  putInstrument(made: LibraryInstrument, place: SoundPlace): void {
    const { id } = made
    const instrument: HeldInstrument = this.heldInstruments.get(id) ?? {
      type: 'instrument',
      id,
      made,
      spots: new Set(),
      entry: null,
    }
    this.heldInstruments.set(id, instrument)
    instrument.made = made
    this.lay(place, instrument)
  }

  /** Remembers a file that could not be read, with the reason in a sentence. */
  unreadable(place: SoundPlace, reason: string): void {
    this.lay(place, cleaned(reason, 300))
  }

  /** After a walk of a whole folder: the files that were seen are there, and the others are away. */
  looked(folder: string, seenPaths: Iterable<string>): void {
    const seen = new Set(seenPaths)
    this.mark(folder, (path) => !seen.has(path))
  }

  /** The folder is not there: all that lies in it is away, until it is seen again. */
  gone(folder: string): void {
    this.mark(folder, () => true)
  }

  /**
   * Takes out a folder, with the sounds that lie nowhere else, or one entry by
   * its id. What was said of them is kept, for when they come back. An
   * instrument that names make goes with its files.
   */
  forget(folderOrId: string): void {
    const one = this.heldSounds.get(folderOrId) ?? this.heldInstruments.get(folderOrId)
    if (one) {
      this.lookAt(one)
      this.changed(one)
      for (const { place, directory } of one.spots) directory.spots.delete(keyOf(place))
      this.heldSounds.delete(one.id)
      this.heldInstruments.delete(one.id)
      return
    }
    for (const { spots } of this.folders.get(folderOrId)?.values() ?? []) {
      for (const spot of spots.values()) this.leave(spot)
    }
    this.folders.delete(folderOrId)
    for (const sound of this.heldSounds.values()) {
      if (sound.was?.folder !== folderOrId) continue
      this.changed(sound)
      this.heldSounds.delete(sound.id)
    }
  }

  // --- What people and models say ---------------------------------------------------------------

  /**
   * Says what an entry is. It adds to what was said of it before and outlives
   * every scan, and the library need not have the sound yet.
   */
  correct(id: string, correction: Correction): void {
    const now = readCorrection(correction)
    if (!now) return
    const held = this.heldSounds.get(id) ?? this.heldInstruments.get(id)
    if (held) this.lookAt(held)
    const said = this.said.get(id) ?? []
    const before = said.find(({ by }) => by === now.by)
    this.said.set(id, [...said.filter((each) => each !== before), added(before, now)])
    for (const each of now.was ?? []) this.heirs.follow({ id: each, by: id })
    if (held) this.changed(held)
    // It can be an instrument that names make, which is in the list alone.
    else this.allInstruments = null
  }

  // --- What there is ----------------------------------------------------------------------------

  /** What has an id. That of an instrument which names made before leads to the one that took its place. */
  get(id: string): LibraryEntry | undefined {
    const sound = this.heldSounds.get(id)
    if (sound) return this.soundOf(sound)
    // Nothing is worked out for the name of a sound that is of no library.
    if (!isId(id)) return undefined
    const { byId } = this.workedOut()
    return byId.get(id) ?? byId.get(this.heirs.heirOf(id, (each) => byId.has(each)) ?? '')
  }

  /**
   * Every sound that has a file. One that is only a stretch of a file is the note
   * of an instrument, and is found through that. The list is the same one until
   * something changes.
   */
  sounds(): readonly LibrarySound[] {
    this.allSounds ??= [...this.heldSounds.values()]
      .filter((sound) => placesOf(sound).some(({ stretch }) => !stretch))
      .map((sound) => this.soundOf(sound))
    return this.allSounds
  }

  /** The instruments with a file of their own, then those that files named by note make, by name. */
  instruments(): readonly LibraryInstrument[] {
    return this.workedOut().listed
  }

  /** What is not to be used again, as somebody said, each in the order in which something was first said of it. */
  rejected(): readonly LibraryEntry[] {
    const all = [...this.said]
      .filter(([, said]) => turnedDown(said).rejected)
      .flatMap(([id]) => this.get(id) ?? [])
    // Several ids can lead to one, of which something else was said since.
    return [...new Set(all)].filter(({ rejected }) => rejected)
  }

  /** What can be used, as a person said, in the same order. */
  allowed(): readonly LibraryEntry[] {
    const isTheirs = ({ by, rejected }: Correction): boolean => by === 'person' && rejected === null
    return [...this.said]
      .filter(([, said]) => said.some(isTheirs))
      .flatMap(([id]) => this.get(id) ?? [])
  }

  /** The files that are there and could not be read, with the reason of each. */
  unread(): UnreadFile[] {
    return reasonsOf(this.failed).filter(({ place }) => !place.away)
  }

  counts(): LibraryCounts {
    const sounds = this.sounds()
    const families = Object.fromEntries(Object.keys(SOUND_FAMILIES).map((family) => [family, 0]))
    for (const { family } of sounds) families[family.value] += 1
    return {
      sounds: sounds.length,
      families: families as Record<SoundFamily, number>,
      loops: sounds.filter(({ loop }) => loop.value).length,
      instruments: this.instruments().length,
      away: sounds.filter(({ places }) => places.every(({ away }) => away)).length,
      unreadable: this.unread().length,
    }
  }

  /** The entries that come nearest to what is asked for, the best first. */
  search(query: SoundQuery): SearchResult {
    return searchLibrary(this, query)
  }

  // --- How it is held -----------------------------------------------------------------------------

  private workedOut(): Instruments {
    if (!this.allInstruments) {
      const held = [...this.heldInstruments.values()]
      const older = olderOf(held.map(({ made }) => made))
      const spokenOf = held.filter(({ id }) => this.said.has(id))
      const own = held.map((each) => {
        const before = spokenOf.filter(({ made }) => isBefore(made, each.made))
        const entry = before.length > 0 ? this.versionOf(each, before) : this.instrumentOf(each)
        const version = older.get(each.id)
        return version === undefined ? entry : { ...entry, name: versionName(entry.name, version) }
      })
      const played = new Set(
        own
          // What was made here takes nothing from anybody's list.
          .filter((each) => !each.own && each.places.some(({ away }) => !away))
          .flatMap(({ zones }) => zones.map(({ sound }) => sound)),
      )
      const sets = this.heirs
        .leftOf(
          this.directories().map((each) => ({ sets: this.setsOf(each), isAway: isAllAway(each) })),
        )
        .map((set) => this.judged(set, this.saidOfAll([...this.heirs.earlierThan(set.id), set.id])))
        .sort((a, b) => inOrder(a.name, b.name) || inOrder(a.id, b.id))
      // A folder and its copy make the same instrument.
      const byId = new Map<string, LibraryInstrument>()
      for (const each of [...own, ...sets]) if (!byId.has(each.id)) byId.set(each.id, each)
      // A file knows better than the names how its sounds fit together.
      const isListed = ({ id, made, zones }: LibraryInstrument): boolean =>
        !older.has(id) && (made !== 'names' || !zones.every(({ sound }) => played.has(sound)))
      this.allInstruments = { listed: [...byId.values()].filter(isListed), byId }
    }
    return this.allInstruments
  }

  /** The record of a sound, with what was read of it last. */
  private hold({ id, header, heard, name }: Omit<FoundSound, 'place'>): HeldSound {
    const sound: HeldSound = this.heldSounds.get(id) ?? {
      type: 'sound',
      id,
      header,
      heard,
      name: undefined,
      spots: new Set(),
      was: null,
      entry: null,
    }
    this.lookAt(sound)
    this.heldSounds.set(id, sound)
    sound.header = header
    sound.heard = heard
    if (name !== undefined) sound.name = cleaned(name, LONGEST_NAME)
    return sound
  }

  /** What lies at a place, when its file has not changed since it was read. */
  private spotAt(place: SoundPlace): Spot | undefined {
    const spot = this.laidAt(place)
    const isSame = spot?.place.size === place.size && spot.place.changedMs === place.changedMs
    return isSame ? spot : undefined
  }

  /** What lay at a place when it was read last. */
  private laidAt(place: SoundPlace): Spot | undefined {
    return this.folders.get(place.folder)?.get(directoryOf(place.path))?.spots.get(keyOf(place))
  }

  /** Puts something at a place, in the stead of what was there. */
  private lay(place: SoundPlace, holds: Spot['holds']): void {
    const directories = this.folders.get(place.folder) ?? new Map<string, Directory>()
    this.folders.set(place.folder, directories)
    const name = directoryOf(place.path)
    const directory: Directory = directories.get(name) ?? {
      spots: new Map(),
      sets: null,
      before: null,
    }
    directories.set(name, directory)
    this.lookIn(directory)

    const before = directory.spots.get(keyOf(place))
    const spot = { place: marked(place, place.away), directory, holds }
    directory.spots.set(keyOf(place), spot)
    if (typeof holds === 'string') {
      this.failed.add(spot)
    } else {
      holds.spots.add(spot)
      if (holds.type === 'sound') holds.was = null
      this.changed(holds)
    }
    if (before) this.leave(before)
  }

  /** Takes a place from what lay there. */
  private leave(spot: Spot): void {
    const { place, holds } = spot
    if (typeof holds === 'string') {
      this.failed.delete(spot)
      return
    }
    this.changed(holds)
    holds.spots.delete(spot)
    if (holds.spots.size > 0) return
    // A sound can turn up again. An instrument whose file was written again is not what it was.
    if (holds.type === 'sound') holds.was = marked(place, true)
    else this.heldInstruments.delete(holds.id)
  }

  /** What was believed of it has to be judged again, and what it is a part of made again. */
  private changed(held: HeldSound | HeldInstrument): void {
    held.entry = null
    for (const { directory } of held.spots) directory.sets = null
    this.allSounds = null
    this.allInstruments = null
  }

  private mark(folder: string, isAway: (path: string) => boolean): void {
    for (const directory of this.folders.get(folder)?.values() ?? []) {
      const all = [...directory.spots.values()]
      const isSo = ({ place }: Spot): boolean => isAway(place.path) === (place.away ?? false)
      // What makes an instrument makes the same one while all of it is away.
      const isWhole = !all.some(isSo) && new Set(all.map(({ place }) => place.away)).size === 1
      if (!isWhole && !all.every(isSo)) this.lookIn(directory)
      for (const spot of all) {
        const away = isAway(spot.place.path)
        if (isSo(spot)) continue
        spot.place = marked(spot.place, away)
        if (typeof spot.holds !== 'string') this.changed(spot.holds)
      }
    }
  }

  private soundOf(held: HeldSound): LibrarySound {
    if (!held.entry) {
      const { id, header, heard, name } = held
      const places = placesOf(held)
      const corrections = this.said.get(id) ?? []
      held.entry = {
        ...judge({ id, header, heard, ...namesOf(name, places), places, corrections }),
        ...turnedDown(corrections),
      }
    }
    return held.entry
  }

  private instrumentOf(held: HeldInstrument): LibraryInstrument {
    held.entry ??= this.judged({ ...held.made, places: placesOf(held) })
    return held.entry
  }

  /**
   * A version of an instrument. What was said of the ones before it holds for it
   * as well, but for why one of them was turned down.
   */
  private versionOf(held: HeldInstrument, before: readonly HeldInstrument[]): LibraryInstrument {
    const numberOf = ({ made }: HeldInstrument): number => made.own?.version ?? 0
    const said = [...before]
      .sort((a, b) => numberOf(a) - numberOf(b))
      .flatMap(({ id }) => this.said.get(id) ?? [])
      .map((word) => ({ ...word, rejected: undefined }))
    const own = this.said.get(held.id) ?? []
    return this.judged({ ...held.made, places: placesOf(held) }, [...said, ...own])
  }

  private judged(
    made: LibraryInstrument,
    corrections = this.said.get(made.id) ?? [],
  ): LibraryInstrument {
    return { ...judgeInstrument(made, corrections), ...turnedDown(corrections) }
  }

  private setsOf(directory: Directory): readonly LibraryInstrument[] {
    if (directory.sets) return directory.sets
    const files = [...directory.spots.values()].flatMap(({ place, holds }) =>
      typeof holds !== 'string' && holds.type === 'sound' && !place.stretch
        ? [{ place, sound: this.soundOf(holds) }]
        : [],
    )
    const sets = instrumentsIn(files)
    directory.before = this.heirs.among(directory.before ?? [], sets)
    directory.sets = sets
    return sets
  }

  private directories(): Directory[] {
    return [...this.folders.values()].flatMap((directories) => [...directories.values()])
  }

  /** Works out what a directory makes before something in it changes for the first time: only then is it known what took the place of what. */
  private lookIn(directory: Directory): void {
    if (!this.isReading && !directory.before) this.setsOf(directory)
  }

  private lookAt({ spots }: HeldSound | HeldInstrument): void {
    for (const { directory } of spots) this.lookIn(directory)
  }

  /** What was said of several, in that order. */
  private saidOfAll(ids: readonly string[]): readonly Correction[] {
    return ids.flatMap((id) => this.said.get(id) ?? [])
  }
}

const inOrder = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/** Whether nothing of a directory is there. */
const isAllAway = ({ spots }: Directory): boolean =>
  [...spots.values()].every(({ place }) => place.away)

/** The versions of instruments that have a newer one, by their ids. */
function olderOf(all: readonly LibraryInstrument[]): ReadonlyMap<string, number> {
  const versions = all.flatMap(({ id, name, own }) =>
    own?.version === undefined ? [] : [{ id, name: comparedName(name), version: own.version }],
  )
  const newest = new Map<string, number>()
  for (const { name, version } of versions) {
    newest.set(name, Math.max(version, newest.get(name) ?? version))
  }
  return new Map(
    versions
      .filter(({ name, version }) => version !== newest.get(name))
      .map(({ id, version }) => [id, version]),
  )
}

/** Whether one is an earlier version of another. */
const isBefore = (one: LibraryInstrument, other: LibraryInstrument): boolean =>
  (one.own?.version ?? Infinity) < (other.own?.version ?? 0) &&
  comparedName(one.name) === comparedName(other.name)

function reasonsOf(failed: Iterable<Spot>): UnreadFile[] {
  return [...failed].flatMap(({ place, holds }) =>
    typeof holds === 'string' ? [{ place, reason: holds }] : [],
  )
}

function marked(place: SoundPlace, away?: boolean): SoundPlace {
  const { folder, path, size, changedMs, stretch } = place
  return { folder, path, size, changedMs, ...(stretch && { stretch }), ...(away && { away }) }
}

/** What tells a place from every other of its folder. No path has the sign in it that comes before a stretch. */
const keyOf = ({ path, stretch }: SoundPlace): string =>
  stretch ? `${path}\0${inFull(stretch)}` : path

/** A stretch, with what is done to it: the same frames are another sound then. */
const inFull = ({ from, to, fade, turned }: SoundStretch): string =>
  [`${from}-${to}`, fade && `faded ${fade}`, turned !== undefined && `turned ${turned}`]
    .filter(Boolean)
    .join(' ')

/** Where something lies, the places that are there first. */
function placesOf(held: HeldSound | HeldInstrument): SoundPlace[] {
  const places = [...held.spots].map(({ place }) => place)
  if (held.type === 'sound' && held.was) places.push(held.was)
  return [...places.filter(({ away }) => !away), ...places.filter(({ away }) => away)]
}

/** What a sound is called, and what its names say: the one it was given, and those of its files. */
function namesOf(given: string | undefined, places: readonly SoundPlace[]) {
  const here = places.filter(({ away }) => !away)
  const [first, ...rest] = (here.length > 0 ? here : places).map(({ path }) => readName(path))
  if (!given) return { name: first.name, named: mergeNames([first, ...rest]) }
  return { name: given, named: mergeNames([readName(given.replaceAll('/', ' ')), first, ...rest]) }
}

/** Why something is not to be used again. What a person says of that stands over what a model says. */
function turnedDown(said: readonly Correction[]): Pick<LibraryEntry, 'rejected'> {
  const words = said.filter(({ rejected }) => rejected !== undefined)
  const word = words.filter(({ by }) => by === 'person').at(-1) ?? words.at(-1)
  if (typeof word?.rejected !== 'string') return {}
  const { by, rejected } = word
  return { rejected: { value: rejected, from: by, sure: by === 'person' ? 1 : 0.9 } }
}

/** What is kept of a reason that somebody gives: no more than its beginning, where it is long. */
export const reasonKept = (said: string): string => cleaned(said, LONGEST_REASON)

/** What somebody said before, with what they say now. */
function added(before: Correction | undefined, now: Correction): Correction {
  const tidy = (tags: readonly string[] = []) =>
    tags.map((tag) => cleaned(tag, 40).toLowerCase()).filter((tag) => tag !== '')
  const on = tidy(now.tag)
  const tag = [...(before?.tag ?? []), ...on]
  // Of one that was put on and taken off, taking it off counts, until it is put on again.
  const untag = [...(before?.untag ?? []).filter((each) => !on.includes(each)), ...tidy(now.untag)]
  const was = [...new Set([...(before?.was ?? []), ...(now.was ?? [])])]
  return {
    ...before,
    ...now,
    name: cleaned(now.name ?? '', LONGEST_NAME) || before?.name,
    ...(typeof now.rejected === 'string' && { rejected: reasonKept(now.rejected) }),
    tag: [...new Set(tag)],
    untag: [...new Set(untag)],
    ...(was.length > 0 && { was }),
  }
}
