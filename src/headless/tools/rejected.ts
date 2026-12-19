// Which sounds a person does not want to be offered again. Whoever offers one
// asks here whether it was rejected, and by what. What only lies beside a
// rejected one is still offered, and here it is told how much was rejected
// around it.

import { isJsonObject, type JsonObject, type JsonValue } from '../../core/json'
import { isId } from '../../library/entry'
import { comparedName } from '../../library/instruments/own-file'
import { reasonKept } from '../../library/library'
import { type LibraryEntry, type LibraryInstrument, type SoundPlace } from '../../library/types'
import { type CatalogueEntry } from '../catalogue'
import { type Unwanted } from '../catalogue/search'
import { asItComes } from '../piece/sounds'
import { insideBank, NOTHING_INSIDE } from './bank-inside'
import { type ToolHost } from './host'
import { entriesIn, type ToolLibrary } from './library'
import { composed } from './likeness'
import { isOfOne, madeFrom, recipeOf, titleIn, versionOf } from './made-here'
import { asItIsFound } from './moved'
import { liesIn, placesOf, upFrom } from './named'
import { type Records, type Unread } from './records'
import { allOut } from './rejected-parts'
import { type RejectedUnit, type Rejection, type WhatIsOut } from './rejections'
import { folderAt, pathOf, type Roots, rootsOf } from './roots'
import { filesIn, namedAt, seriesOf } from './series'
import { type Meant, type Offered } from './sound-names'
import { type AsRead, asRead } from './unread'
import { type FoundWork, type Works } from './works'

/** How many rejections are of something in the folder of a sound, and how many of those are of its series. */
export interface Beside {
  readonly folder: number
  readonly series: number
}

const NOTHING_BESIDE: Beside = { folder: 0, series: 0 }

/** A part of a sound, with all that rejected it. */
export interface PartOut {
  readonly its: Meant
  readonly by: readonly Rejection[]
  /** The recording that it is a stretch of, where that was rejected. A person knows that one, and not the stretch. */
  readonly recording?: PartOut
}

export interface Rejected {
  /** Whether anything is. */
  readonly isAny: boolean
  /** What rejected it, by the narrowest where several did. Undefined for what may be offered. */
  by(its: Offered | LibraryEntry): Rejection | undefined
  /** All that rejected it, the narrowest first. */
  all(its: Offered | LibraryEntry): readonly Rejection[]
  /** What rejected it whatever plays in it, also in one of its folders alone. It may be offered from another. */
  anywhere(its: Offered | LibraryEntry): readonly Rejection[]
  /** The presets of an instrument that were rejected by themselves, with the sounds that have an id of their own. */
  ofPresets(instrument: string): readonly Rejection[]
  /** What rejected a folder that this folder or this series lies in. */
  over(its: Unit): readonly Rejection[]
  /** What plays in it and is out there: recordings of an instrument, instruments in a sound effect. */
  partsOut(its: Offered | LibraryEntry): readonly PartOut[]
  /** The same of what is out for no more than that all which plays in it is. Empty for all else. */
  through(its: Offered | LibraryEntry): readonly PartOut[]
  /** What rejected all that lies in the folder with this path: it by itself, or one that it lies in. */
  inFolder(path: string): readonly Rejection[]
  /** Whether one of this title was rejected, or left in, by what it was made from. Of no other that has to be known. */
  isByDigest(its: Offered): boolean
  /** Whether one of the takes of this version can have been rejected, or left in, by itself. A take has none. */
  hasTakeOut(id: string): boolean
  /** An entry that may be offered, with only those of its places that were not rejected. */
  left(entry: LibraryEntry): LibraryEntry
  beside(entry: LibraryEntry): Beside
  /** What a search through all that comes with the package has to know. Absent where only something of a library was rejected. */
  readonly ofBank?: Unwanted
  /** The line on what was rejected and does not count here, since it cannot be read. Empty where all of it counts. */
  readonly unread: readonly string[]
}

// --- What a rejection is of --------------------------------------------------------------------

/** What a rejection is of, whatever was said of it. */
export type Unit = Pick<
  WhatIsOut,
  'what' | 'id' | 'digest' | 'within' | 'preset' | 'series' | 'files'
>

/**
 * What a rejection is of as one text, which nothing else has. Its record is
 * kept under this, so the same thing is rejected once, whatever it was called.
 */
export function ofWhat({ what, id, digest, within, preset, series }: Unit): string {
  const names = [within === undefined ? id : pathOf(within, id), digest, preset, series]
  const quoted = names.flatMap((name) =>
    name === undefined ? [] : [JSON.stringify(composed(name))],
  )
  return [what, ...quoted].join(' ')
}

/** Whether two are of the same thing. */
export const isSame = (a: Unit, b: Unit): boolean => ofWhat(a) === ofWhat(b)

/** Each thing once, as it was named last. */
export const eachOnce = (units: readonly WhatIsOut[]): readonly WhatIsOut[] => [
  ...new Map(units.map((unit) => [ofWhat(unit), unit])).values(),
]

/** What it is called, without what it was made from. */
const nameOf = (unit: Unit): string =>
  ofWhat(unit.digest === undefined ? unit : { ...unit, digest: undefined })

/** Whether two were made from the same, whatever numbers they got. */
export const isOneRecipe = (said: Unit, its: Unit): boolean =>
  recipeOf(said) !== undefined && recipeOf(said) === recipeOf(its)

/**
 * Whether what was said of one thing counts for another: they were made from the
 * same, or they have one name and nothing says that this is that of two. What was
 * kept of something that was made here before its digest was kept as well goes by
 * the name alone.
 */
export const countsFor = (said: Unit, its: Unit): boolean =>
  isOneRecipe(said, its) || (nameOf(said) === nameOf(its) && isOfOne(said, its))

/** Answers which of some count for a thing. Of two that are of the same the last one does. */
function countingFrom<Its extends Unit>(all: readonly Its[]): (unit: Unit) => readonly Its[] {
  const named = new Map<string, Map<string | undefined, Its>>()
  const made = new Map(all.map((each) => [recipeOf(each), each]))
  made.delete(undefined)
  for (const each of all) {
    const name = nameOf(each)
    named.set(name, (named.get(name) ?? new Map<string | undefined, Its>()).set(each.digest, each))
  }
  return (unit) => {
    const called = named.get(nameOf(unit))
    const found = called ? [...called.values()].filter((each) => isOfOne(each, unit)) : []
    const again = made.get(recipeOf(unit))
    return again && !found.includes(again) ? [again, ...found] : found
  }
}

/** The texts that a record needs beside its id, its name and what was said. */
const NEEDS: Readonly<Record<RejectedUnit, readonly ('within' | 'series')[]>> = {
  ...{ sound: [], preset: [], instrument: [] },
  ...{ folder: ['within'], series: ['within', 'series'] },
}

const isKind = (what: unknown): what is RejectedUnit =>
  typeof what === 'string' && Object.hasOwn(NEEDS, what)

/** Whether a record still says what it is of. One that was changed by hand, or is of a later version, may not. */
function saysWhat(record: JsonValue): boolean {
  if (!isJsonObject(record)) return false
  const { what, digest = '', preset = '', dry = '', plays = [], holds = [] } = record
  return (
    isKind(what) &&
    [digest, preset, dry].every((text) => typeof text === 'string') &&
    ['id', 'name', ...NEEDS[what]].every((field) => typeof record[field] === 'string') &&
    [plays, holds].every(Array.isArray)
  )
}

/** A record as a rejection. Undefined for one that says none any more. */
function asRejection(record: JsonObject): Rejection | undefined {
  const { except, of, when, by, ...its } = record
  if (!saysWhat(its) || typeof its.why !== 'string') return undefined
  const left = Array.isArray(except) ? except.filter(saysWhat) : []
  return {
    ...its,
    ...(typeof of === 'string' && { of }),
    ...(by === 'model' && { by }),
    when: typeof when === 'string' ? when : '',
    ...(left.length > 0 && { except: left }),
  } as unknown as Rejection
}

// --- What was rejected ---------------------------------------------------------------------------

/** Whether something that lies in no folder is a part of another: a preset of an instrument, a variation of what was made here. */
export function isPartOf(its: Unit, whole: Unit): boolean {
  if (whole.what === 'instrument') return its.what === 'preset' && its.id === whole.id
  const version = its.what === 'sound' ? versionOf(its.id) : undefined
  return version !== undefined && countsFor({ ...its, id: version }, whole)
}

/** Whether it is of something in a library, which goes by an id that nothing else has. */
export const isOfLibrary = ({ what, id }: Unit): boolean =>
  (what === 'sound' || what === 'instrument') && isId(id)

const isEntry = (thing: Offered | LibraryEntry): thing is LibraryEntry => 'places' in thing

/** What an instrument plays, each once. */
export const playedBy = ({ zones }: LibraryInstrument): readonly string[] => [
  ...new Set(zones.map(({ sound }) => sound)),
]

/**
 * Whether an instrument was made here. Its recordings are the person's without
 * it, and its file lies among all that were made here, whatever they are of.
 */
export const isMadeHere = (entry: LibraryEntry): boolean =>
  entry.type === 'instrument' && entry.own !== undefined

/** The recordings of an instrument of a library: those it has now, and those it had when it was spoken of. */
export function recordingsOf(
  { id, plays = [] }: WhatIsOut,
  library: ToolLibrary | undefined,
): readonly string[] {
  const entry = library?.get(id)
  const isWhole = entry?.type === 'instrument' && !isMadeHere(entry)
  return [...plays, ...(isWhole ? playedBy(entry) : [])]
}

/**
 * What something is allowed by. Each change to an instrument that was made here
 * is an entry of its own, and was allowed with it: all of them go by its name.
 */
export function allowedAs(unit: Unit, library: ToolLibrary | undefined): Unit {
  const made = unit.what === 'instrument' ? library?.instruments?.byId(unit.id) : undefined
  // No id has that sign in it.
  return made ? { ...unit, id: `${comparedName(made.name)}@` } : unit
}

/** One rejection of something in a folder of a library. */
interface InFolder {
  /** The series of that, by each name that it has there. */
  readonly series: readonly string[]
  /** The rejection, where it is of all that series. */
  readonly ofAll?: Rejection
}

/** What takes a while to find out and is not always asked for: it is made once, when it is. */
export const lazily = <T>(make: () => T): (() => T) => {
  let made: { readonly its: T } | undefined
  return () => (made ??= { its: make() }).its
}

/** Answers for what these alone would keep out, whoever said it and why: nobody is told a reason of it. */
export const outByAlone = (units: readonly WhatIsOut[], library?: ToolLibrary): Rejected =>
  rejectedBy(
    units.map((unit) => ({ ...unit, why: '', when: '' })),
    library,
  )

/** Answers for all that these reject. */
export function rejectedBy(rejections: readonly Rejection[], library?: ToolLibrary): Rejected {
  const its = countingFrom(rejections)

  /** What each leaves in, an instrument with all that it plays. */
  const exceptions = new Map(
    rejections.flatMap((each) => {
      const units = (each.except ?? []).flatMap((unit): readonly Unit[] => [
        allowedAs(unit, library),
        ...(unit.what === 'instrument' && isOfLibrary(unit)
          ? recordingsOf(unit, library).map((id) => ({ what: 'sound' as const, id }))
          : []),
      ])
      return units.length > 0 ? [[each, countingFrom(units)] as const] : []
    }),
  )
  /** Those of some rejections that do not leave this in. */
  function without(found: readonly Rejection[], ...units: readonly Unit[]): readonly Rejection[] {
    if (exceptions.size === 0 || found.length === 0) return found
    const asked = units.map((unit) => allowedAs(unit, library))
    return found.filter((each) => {
      const left = exceptions.get(each)
      return !left || !asked.some((unit) => left(unit).some(({ files }) => files === unit.files))
    })
  }

  // --- What comes with the package

  const presets = new Map<string, Rejection[]>()
  for (const each of rejections) {
    if (each.what === 'preset') presets.set(each.id, [...(presets.get(each.id) ?? []), each])
  }
  const devices = new Set([
    ...presets.keys(),
    ...rejections.flatMap(({ what, id }) => (what === 'instrument' ? [id] : [])),
  ])
  function ofDevice({ id, preset, instrument, plays }: Offered): readonly Rejection[] {
    const device = instrument ?? id
    if (!devices.has(device)) return []
    const presetOf = (heard: string | undefined): Unit => ({
      what: 'preset',
      id: device,
      // As it comes, an instrument is the same sound as with the preset that it comes with.
      preset: heard ?? asItComes(device),
    })
    const own = presetOf(instrument === undefined ? preset : id)
    // One that plays a preset as it is is that preset, with effects behind it.
    const under = plays ? without(its(presetOf(plays.preset)), own) : []
    return [...its(own), ...under, ...without(its({ what: 'instrument', id: device }), own)]
  }

  // --- What was made here

  const named = rejections.flatMap((each): readonly Unit[] => [each, ...(each.except ?? [])])
  /** The titles of which something says what a version was made from. */
  const byDigest = new Set(
    named.flatMap(({ id, digest }) => (digest === undefined ? [] : [titleIn(id)])),
  )
  /** Of what a take was rejected or left in by itself: the titles, and the versions where nobody knows what those were made from. */
  const inTakes = new Set(
    named.flatMap(({ what, id, digest }) => {
      const version = what === 'sound' ? versionOf(id) : undefined
      return version === undefined ? [] : [digest === undefined ? version : titleIn(id)]
    }),
  )
  function ofMade({ id, digest }: Offered): readonly Rejection[] {
    const own: Unit = { what: 'sound', id, digest }
    const whole = versionOf(id)
    return [
      ...its(own),
      // A variation was made from what the version was.
      ...(whole === undefined ? [] : without(its({ ...own, id: whole }), own)),
    ]
  }

  // --- Where a sound of the library lies

  // Each folder is looked for on its disk whenever it is asked which there are.
  const roots = lazily(() => rootsOf(library))
  const placesIn = (entry: LibraryEntry): readonly SoundPlace[] =>
    liesIn(library ? placesOf(library, entry) : entry.places)
  const pathIn = (place: SoundPlace): string => folderAt(roots(), place)
  /** The series that an entry is of in the folder of one of its places. It can lie there under several names. */
  function seriesIn(entry: LibraryEntry, place: SoundPlace): readonly string[] {
    const path = pathIn(place)
    const beside = placesIn(entry).filter((each) => pathIn(each) === path)
    return [place, ...beside].map((each) => composed(seriesOf(namedAt(entry, each))))
  }

  /** What was rejected in each folder, by the path of that. */
  const around = lazily(() => {
    const folders = new Map<string, InFolder[]>()
    function add(path: string, its: InFolder): void {
      const before = folders.get(composed(path))
      if (before) before.push(its)
      else folders.set(composed(path), [its])
    }
    for (const each of rejections) {
      const { what, id, within = '', series = '' } = each
      if (what === 'series') {
        add(pathOf(within, id), { series: [composed(series)], ofAll: each })
      }
      const entry = isOfLibrary(each) ? library?.get(id) : undefined
      if (!entry || isMadeHere(entry)) continue
      const lies = new Map(placesIn(entry).map((place) => [pathIn(place), place] as const))
      for (const [path, place] of lies) add(path, { series: seriesIn(entry, place) })
    }
    return folders
  })
  /** What was rejected in the folder of a place, and what of that is of a series that the entry is of there. */
  function aroundIn(
    entry: LibraryEntry,
    place: SoundPlace,
  ): Readonly<Record<keyof Beside, InFolder[]>> {
    const folder = around().get(composed(pathIn(place))) ?? []
    if (folder.length === 0) return { folder, series: [] }
    const own = seriesIn(entry, place)
    const shown = [composed(seriesOf(entry.name))]
    const isOf = ({ series, ofAll }: InFolder): boolean => {
      const names = ofAll && !ofAll.files ? shown : own
      return series.some((each) => names.includes(each))
    }
    return { folder, series: folder.filter(isOf) }
  }

  const known = new Map<string, readonly Rejection[]>()
  /** What rejected a folder: it alone, and with those that it lies in. */
  function ofFolder(path: string): readonly Rejection[] {
    const before = known.get(path)
    if (before) return before
    const over = upFrom(path)
    const own: Unit = { what: 'folder', within: path, id: '' }
    // What was allowed in a folder can have come to the very place of that.
    const found = without([...its(own), ...(over === '' ? [] : ofFolder(over))], own)
    known.set(path, found)
    return found
  }
  const isAnyWide = rejections.some(({ within }) => within !== undefined)
  /** The recording of which a place has no more than a stretch. */
  function cutFrom(place: SoundPlace): LibraryEntry | undefined {
    if (!place.stretch) return undefined
    const whole = library?.known?.({ ...place, stretch: undefined })
    return whole === undefined ? undefined : library?.get(whole)
  }
  function ofPlace(entry: LibraryEntry, place: SoundPlace): readonly Rejection[] {
    const { type, id, name } = entry
    const own: Unit = { what: type, id }
    // To the library a stretch of a recording is a sound of its own. It goes with that all the same.
    const whole = cutFrom(place)
    if (!isAnyWide) return whole ? without(ofEntry(whole), own) : []
    const within = pathIn(place)
    const ofSeries = aroundIn(entry, place).series.flatMap(({ ofAll }) => ofAll ?? [])
    const over = whole ? ofEntry(whole) : ofFolder(within)
    // A folder can leave a series in.
    const all = { what: 'series', within, id: '' } as const
    const left: readonly Unit[] =
      over.length === 0
        ? []
        : [
            ...seriesIn(entry, place).map((series) => ({ ...all, series, files: true as const })),
            { ...all, series: seriesOf(name) },
          ]
    return without([...ofSeries, ...without(over, ...left)], own)
  }

  // --- What is of the library

  /** The recordings of the instruments that were rejected, each with what took it along. */
  const recordings = lazily(() => {
    const found = new Map<string, Rejection[]>()
    for (const each of rejections) {
      if (each.what !== 'instrument' || !isOfLibrary(each)) continue
      for (const id of new Set(recordingsOf(each, library))) {
        if (without([each], { what: 'sound', id }).length === 0) continue
        found.set(id, [...(found.get(id) ?? []), each])
      }
    }
    return found
  })
  /** What rejected an entry wherever it lies. */
  const byItself = ({ type, id }: LibraryEntry): readonly Rejection[] => [
    ...its({ what: type, id }),
    ...(recordings().get(id) ?? []),
  ]
  function ofEntry(entry: LibraryEntry): readonly Rejection[] {
    const places = placesIn(entry).map((place) => ofPlace(entry, place))
    // One that lies elsewhere too is offered from there.
    const isOutOfAll = places.every((each) => each.length > 0)
    return [...byItself(entry), ...new Set(isOutOfAll ? places.flat() : [])]
  }

  /** What rejected something, whatever plays in it. */
  function ofIt(thing: Offered | LibraryEntry): readonly Rejection[] {
    if (isEntry(thing)) return ofEntry(thing)
    const { id, kind } = thing
    if (kind === 'sound' || kind === 'effect') return ofDevice(thing)
    if (!isId(id)) return ofMade(thing)
    const entry = library?.get(id)
    return entry ? ofEntry(entry) : rejections.filter((each) => isOfLibrary(each) && each.id === id)
  }

  // --- What plays in something

  const entryOf = (thing: Offered | LibraryEntry): LibraryEntry | undefined =>
    isEntry(thing) ? thing : library?.get(thing.id)
  /** A recording, where the library still has it. */
  function recordingOf(id: string): readonly Meant[] {
    const entry = library?.get(id)
    return entry ? [{ id, name: entry.name, entry }] : []
  }
  function insideOf(thing: Offered | LibraryEntry): readonly Meant[] {
    const entry = entryOf(thing)
    if (!entry) return insideBank(thing).its
    return entry.type === 'instrument' ? playedBy(entry).flatMap(recordingOf) : []
  }
  /** What something is allowed as in which others play. */
  function wholeOf(thing: Offered | LibraryEntry): Unit {
    const { id } = thing
    const instrument = isEntry(thing) ? undefined : thing.instrument
    return instrument === undefined
      ? { what: isId(id) ? 'instrument' : 'sound', id }
      : { what: 'preset', id: instrument, preset: id }
  }
  /** What keeps a part of something out of it: nothing that leaves the whole in. */
  const outIn = (thing: Offered | LibraryEntry, { entry, ...its }: Meant): readonly Rejection[] =>
    without(ofIt(entry ?? its), wholeOf(thing))
  /** The recording that a part of an instrument was cut from, where that was rejected. */
  function recordingOut(thing: Offered | LibraryEntry, { entry }: Meant): PartOut | undefined {
    const places = entry ? placesIn(entry) : []
    return places
      .flatMap((place) => recordingOf(cutFrom(place)?.id ?? ''))
      .map((its) => ({ its, by: outIn(thing, its) }))
      .find(({ by }) => by.length > 0)
  }
  const partsOut = (thing: Offered | LibraryEntry): readonly PartOut[] =>
    insideOf(thing)
      .map((its) => ({ its, by: outIn(thing, its), recording: recordingOut(thing, its) }))
      .filter(({ by }) => by.length > 0)
  /** Whether all that plays in it is out there. Most have something that may be offered, and are done with at the first of that. */
  function isAllOut(thing: Offered | LibraryEntry): boolean {
    const isOut = (its: Meant): boolean => outIn(thing, its).length > 0
    const entry = entryOf(thing)
    if (entry?.type === 'instrument') {
      return entry.zones.every(({ sound }) => recordingOf(sound).every(isOut))
    }
    const { its, isAll } = entry ? NOTHING_INSIDE : insideBank(thing)
    return isAll && its.every(isOut)
  }
  /** The same where that is all of it. */
  const throughAll = (thing: Offered | LibraryEntry): readonly PartOut[] =>
    rejections.length > 0 && isAllOut(thing) ? partsOut(thing) : []
  function allOf(thing: Offered | LibraryEntry): readonly Rejection[] {
    const own = ofIt(thing)
    return own.length > 0 ? own : byAll(throughAll(thing))
  }

  return {
    isAny: rejections.length > 0,
    unread: [],
    all: allOf,
    by: (thing) => allOf(thing).at(0),
    anywhere: (thing) =>
      isEntry(thing)
        ? [
            ...byItself(thing),
            ...new Set(placesIn(thing).flatMap((place) => ofPlace(thing, place))),
          ]
        : ofIt(thing),
    partsOut,
    through: (thing) => (ofIt(thing).length > 0 ? [] : throughAll(thing)),
    ofPresets: (instrument) => presets.get(instrument) ?? [],
    over(unit) {
      const { what, id, within = '' } = unit
      const path = pathOf(within, id)
      return without(ofFolder(what === 'folder' ? upFrom(path) : path), unit)
    },
    inFolder: ofFolder,
    isByDigest: ({ id }) => byDigest.has(titleIn(id)),
    hasTakeOut: (id) =>
      versionOf(id) === undefined && (inTakes.has(id) || inTakes.has(titleIn(id))),
    left(entry) {
      if (!isAnyWide) return entry
      const places = library ? placesOf(library, entry) : entry.places
      const left = places.filter((place) => ofPlace(entry, place).length === 0)
      return left.length === places.length ? entry : { ...entry, places: left }
    },
    beside(entry) {
      if (around().size === 0 || isMadeHere(entry)) return NOTHING_BESIDE
      const left = placesIn(entry).filter((place) => ofPlace(entry, place).length === 0)
      if (left.length === 0) return NOTHING_BESIDE
      const its = left.map((place) => aroundIn(entry, place))
      // It lies as far from what was rejected as the best of its places.
      return {
        folder: Math.min(...its.map(({ folder }) => folder.length)),
        series: Math.min(...its.map(({ series }) => series.length)),
      }
    },
    ...(rejections.some((each) => each.within === undefined && !isOfLibrary(each)) && {
      ofBank: {
        isOut: (entry: CatalogueEntry) => allOf(entry).length > 0,
        beside: ({ kind, id, instrument = id }: CatalogueEntry) =>
          kind === 'recipe' ? 0 : (presets.get(instrument)?.length ?? 0),
      },
    }),
  }
}

/** What rejected some parts of a sound, each once, and first what took all of them. */
export function byAll(parts: readonly PartOut[]): readonly Rejection[] {
  const all = [...new Set(parts.flatMap(({ by }) => by))]
  const isOfAll = (each: Rejection): boolean => parts.every(({ by }) => by.includes(each))
  return [...all.filter(isOfAll), ...all.filter((each) => !isOfAll(each))]
}

/** What was made under a name, with nothing that was rejected among what is near where nothing was. */
export async function openLeft(
  name: string,
  host: Pick<ToolHost, 'works' | 'records' | 'library'>,
): Promise<FoundWork> {
  const { works } = host
  const found = await works.open(name)
  if (!('wrong' in found)) return found
  return { ...found, near: await namesLeft(found.near, works, await rejectedIn(host)) }
}

/** Those of some names that lead to nothing that was rejected: of what was made here, and of recipes. */
export async function namesLeft(
  names: readonly string[],
  works: Works,
  rejected: Rejected,
): Promise<readonly string[]> {
  if (!rejected.isAny) return names
  const out = await Promise.all(
    names.map(async (name) => {
      const its = await works.open(name)
      const near =
        'work' in its ? madeFrom({ id: its.work.name }, its.work.document, rejected) : { id: name }
      return (await allOut(near, rejected, works)).length > 0
    }),
  )
  return names.filter((_, index) => !out[index])
}

// --- What is kept ----------------------------------------------------------------------------------

/** A rejection, and where it is kept. */
export interface KeptRejection {
  readonly rejection: Rejection
  /** What its record is called. One that was written by hand can have any name. Absent where only the library says it. */
  readonly name?: string
  /** The id that it was kept with, where what it is of has another one by now. */
  readonly was?: string
}

/**
 * What an instrument is now that had another id: the one that plays the most of
 * its recordings, where that is more than half of them. One with a file of its
 * own has that kind of file and that name still. Any other is another one,
 * whatever it plays.
 */
function nowOf(
  { plays = [], made, name }: WhatIsOut,
  instruments: readonly LibraryInstrument[],
): LibraryInstrument | undefined {
  const asked = new Set(plays)
  const canBe = (each: LibraryInstrument): boolean =>
    each.made === (made ?? 'names') &&
    !isMadeHere(each) &&
    (made === undefined || composed(each.name) === composed(name))
  let [most, best]: [number, LibraryInstrument | undefined] = [asked.size / 2, undefined]
  for (const each of instruments.filter(canBe)) {
    const count = playedBy(each).filter((id) => asked.has(id)).length
    if (count > most) [most, best] = [count, each]
  }
  return best
}

/**
 * What was kept of a library, by what is known of it now. A folder that was
 * named to it can lie elsewhere since. An instrument has another id once a
 * recording comes into its folder, or its file is changed. And a series was kept
 * once by what its sounds were called, which can be the name of files or of none.
 */
async function asItIsNow(
  kept: readonly Rejection[],
  library: ToolLibrary | undefined,
): Promise<readonly Rejection[]> {
  const units = kept.flatMap((each) => [each, ...(each.except ?? [])])
  if (!library || units.length === 0) return kept
  const isOlder = ({ what, files }: WhatIsOut): boolean => what === 'series' && !files
  const roots: Roots = units.some((unit) => unit.folder !== undefined || isOlder(unit))
    ? rootsOf(library)
    : new Map()
  const hasFiles =
    units.some(isOlder) && roots.size > 0 ? await filesIn(library, roots) : () => false
  const isGone = ({ id, plays }: WhatIsOut): boolean => plays !== undefined && !library.get(id)
  const entries = units.some(isGone) ? await entriesIn(library, 'instrument') : []
  const instruments = entries.flatMap((entry) => (entry.type === 'instrument' ? [entry] : []))
  const renewed = <T extends WhatIsOut>(unit: T): T => ({
    ...unit,
    // The library can know what took its place. One that was taken out and named again it does not.
    id:
      library.get(unit.id)?.id ??
      (isGone(unit) ? nowOf(unit, instruments)?.id : undefined) ??
      unit.id,
    ...(isOlder(unit) && hasFiles(unit) && { files: true }),
  })
  /** One that was made here, by its newest version. What a person changed in its file has left no more than its name. */
  function newest(unit: WhatIsOut): WhatIsOut {
    const own = library?.instruments
    if (!own || unit.what !== 'instrument' || !isOfLibrary(unit)) return unit
    const isLost = unit.plays === undefined && !library.get(unit.id)
    const { name } = own.byId(unit.id) ?? (isLost ? unit : {})
    const its = name === undefined ? undefined : own.named(name)
    return its && 'entry' in its ? { ...unit, id: its.entry.id } : unit
  }
  return Promise.all(
    kept.map(async (each) => {
      const found = await asItIsFound(each, library, roots)
      const except = found.except?.map((unit) => newest(renewed(unit)))
      return { ...renewed(found), ...(except && { except: eachOnce(except) }) }
    }),
  )
}

/** What the library itself says is not to be used again. It knows neither when that was said nor what it was heard in. */
export const labelledIn = (library: ToolLibrary | undefined): readonly Rejection[] =>
  (library?.rejected?.() ?? []).map(({ type: what, id, name, rejected }) => ({
    ...{ what, id, name, why: rejected?.value ?? '', when: '' },
    ...(rejected?.from === 'model' && { by: 'model' }),
  }))

/** A rejection with what the library says of the same thing now. The word of a model takes the place of no word of the person. */
function withLabel(kept: Rejection, label: Rejection | undefined): Rejection {
  if (!label || (label.by === 'model' && kept.by === undefined)) return kept
  const { why, by } = label
  // The library has no more than the beginning of a long one, and that says nothing else.
  return by === kept.by && why === reasonKept(kept.why) ? kept : { ...kept, why, by }
}

/**
 * All rejections there are. One of a sound in the library stands beside that
 * sound as well, and whoever labels it can have given another reason since.
 * `unread` is told of each that cannot be read, or says none any more.
 */
export async function keptRejections(
  { records, library }: Pick<ToolHost, 'records' | 'library'>,
  unread?: (its: Unread) => void,
): Promise<readonly KeptRejection[]> {
  // Nothing is known of a library before it is asked. One that cannot be opened is in nobody's way.
  await library?.refresh().catch(() => undefined)
  const labelled = new Map(labelledIn(library).map((each) => [ofWhat(each), each]))
  const kept = ((await records?.all('rejections', unread)) ?? []).flatMap(({ name, record }) => {
    const rejection = asRejection(record)
    if (rejection) return [{ name, rejection }]
    unread?.({ path: records?.where?.('rejections', name) ?? name, why: 'broken' })
    return []
  })
  const now = await asItIsNow(
    kept.map(({ rejection }) => rejection),
    library,
  )
  const known = kept.map(({ name, rejection: { id: was } }, index) => ({
    name,
    ...(was !== now[index].id && { was }),
    rejection: withLabel(now[index], labelled.get(ofWhat(now[index]))),
  }))
  for (const { rejection } of known) labelled.delete(ofWhat(rejection))
  return [...known, ...[...labelled.values()].map((rejection) => ({ rejection }))]
}

export const keepRejection = (records: Records, name: string, its: Rejection): Promise<void> =>
  records.keep('rejections', name, its as unknown as JsonObject)

/**
 * Those of the rejections which cannot be read that count for nothing here, and
 * of which nothing else is said. A sound that the library itself says is
 * rejected stays out, whatever lies beside it. `said` are told of by themselves.
 */
export function uncounted(
  missed: readonly Unread[],
  { records, library }: Pick<ToolHost, 'records' | 'library'>,
  said: readonly Unit[] = [],
): readonly Unread[] {
  if (missed.length === 0) return missed
  const others = new Set(
    [...labelledIn(library), ...said].map((each) => records?.where?.('rejections', ofWhat(each))),
  )
  return missed.filter(({ path }) => !others.has(path))
}

/** All rejections that can be read, with the line on what cannot. What the library itself says is among them in any case. */
export const rejectionsRead = (
  host: Pick<ToolHost, 'records' | 'library'>,
  said?: readonly Unit[],
): Promise<AsRead<readonly KeptRejection[]>> =>
  asRead<readonly KeptRejection[]>(
    'rejections',
    async (unread) => {
      const missed: Unread[] = []
      const kept = await keptRejections(host, (each) => missed.push(each))
      for (const each of uncounted(missed, host, said)) unread(each)
      return kept
    },
    () => labelledIn(host.library).map((rejection) => ({ rejection })),
  )

/**
 * Answers for all that was rejected so far. It is read once for each question
 * that is asked of all sounds. What cannot be read is in the way of nobody who
 * makes, plays or looks for something, and `unread` says that it does not count,
 * but for what whoever asks says by itself.
 */
export async function rejectedIn(
  host: Pick<ToolHost, 'records' | 'library'>,
  said?: readonly Unit[],
): Promise<Rejected> {
  const { its, unread } = await rejectionsRead(host, said)
  const all = its.map(({ rejection }) => rejection)
  return { ...rejectedBy(all, host.library), unread }
}

// --- How many were left out -----------------------------------------------------------------------

/** What something was left out by: what rejected it, or all that plays in it. By that it goes under its own name, and comes back alone. */
export interface OutBy extends Rejection {
  readonly through?: readonly PartOut[]
}

/**
 * What was left out of a list, by the narrowest that rejected it: how many each
 * time. What is wider and keeps out no more than was counted already has 0.
 */
export type LeftOut = ReadonlyMap<OutBy, number>

export const NONE_LEFT_OUT: LeftOut = new Map()

type Listed = (Offered | LibraryEntry) & { readonly name?: string }

function outThrough(thing: Listed, through: readonly PartOut[]): OutBy {
  const isTheirs = byAll(through).some(({ by }) => by === undefined)
  return {
    ...{ what: isEntry(thing) ? thing.type : 'sound', id: thing.id, name: thing.name ?? thing.id },
    ...{ why: '', when: '', through },
    ...(!isTheirs && { by: 'model' }),
  }
}

/** What was left out of a list, and how many of it, as a person counts them. */
export function leftOutOf(
  things: readonly Listed[],
  rejected: Pick<Rejected, 'all'> & Partial<Pick<Rejected, 'through'>>,
): LeftOut {
  const out = new Map<OutBy, Listed[]>()
  const wider = new Set<Rejection>()
  const ids = new Set(things.map(({ id }) => id))
  for (const thing of things) {
    const through = rejected.through?.(thing) ?? []
    if (through.length > 0) {
      // An instrument is none beside a recording that it plays, or that it was cut from.
      const isCounted =
        isEntry(thing) && through.some(({ its, recording = { its } }) => ids.has(recording.its.id))
      if (!isCounted) out.set(outThrough(thing, through), [thing])
      continue
    }
    const [rejection, ...others] = rejected.all(thing)
    if (!rejection) continue
    for (const each of others) wider.add(each)
    const before = out.get(rejection)
    if (before) before.push(thing)
    else out.set(rejection, [thing])
  }
  return new Map([
    ...[...wider].map((rejection) => [rejection, 0] as const),
    ...[...out].map(([rejection, its]) => [rejection, countOf(its, rejection)] as const),
  ])
}

/**
 * An instrument that was rejected is one, with all that it plays or with all of
 * its presets. Where only its recordings were to be offered, or something wider
 * was rejected, the recordings are counted and not the instrument they make.
 */
export function countOf(things: readonly (Offered | LibraryEntry)[], { id }: Rejection): number {
  const entries = things.filter(isEntry)
  return entries.length === 0 || entries.some((entry) => entry.id === id) ? 1 : soundsAmong(entries)
}

/** How many sounds these are. An instrument is none beside a recording that it plays. */
export function soundsAmong(entries: readonly LibraryEntry[]): number {
  const ids = new Set(entries.map(({ id }) => id))
  return entries.filter(
    (entry) => entry.type === 'sound' || !entry.zones.some(({ sound }) => ids.has(sound)),
  ).length
}
