// Which sounds a person does not want to be offered again. Whoever offers one
// asks here whether it was rejected, and by what. What only lies beside a
// rejected one is still offered, and here it is told how much was rejected
// around it.

import { isJsonObject, type JsonObject, type JsonValue } from '../../core/json'
import { isId } from '../../library/entry'
import { type LibraryEntry, type LibraryInstrument, type SoundPlace } from '../../library/types'
import { type CatalogueEntry } from '../catalogue'
import { type Unwanted } from '../catalogue/search'
import { asItComes } from '../piece/sounds'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { composed } from './likeness'
import { liesIn, placesOf, upFrom } from './named'
import { type Unread } from './records'
import { type RejectedUnit, type Rejection, type WhatIsOut } from './rejections'
import { type Offered } from './sound-names'
import { type AsRead, asRead } from './unread'
import { type FoundWork, type Works } from './works'

/** How many rejections are of something in the folder of a sound, and how many of those are of its series. */
export interface Beside {
  readonly folder: number
  readonly series: number
}

const NOTHING_BESIDE: Beside = { folder: 0, series: 0 }

export interface Rejected {
  /** Whether anything is. */
  readonly isAny: boolean
  /** What rejected it, by the narrowest where several did. Undefined for what may be offered. */
  by(its: Offered | LibraryEntry): Rejection | undefined
  /** All that rejected it, the narrowest first. */
  all(its: Offered | LibraryEntry): readonly Rejection[]
  /** The same with what rejected it in one of its folders alone. It may be offered from another. */
  anywhere(its: Offered | LibraryEntry): readonly Rejection[]
  /** What rejected a folder that this folder or this series lies in. */
  over(its: Unit): readonly Rejection[]
  /** What rejected all that lies in the folder with this path: it by itself, or one that it lies in. */
  inFolder(path: string): readonly Rejection[]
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
export type Unit = Pick<WhatIsOut, 'what' | 'id' | 'within' | 'preset' | 'series'>

/** A name without its numbers, which all of a series have in common. */
export const seriesOf = (name: string): string => name.replace(/\d+/g, '#')

/** The whole path of a folder: of the one that was named to the library, and the way from there. */
export const pathOf = (within: string, way: string): string =>
  way === '' ? within : `${within}/${way}`

/** What a folder is called: the end of its path. */
export const nameOfFolder = (path: string): string => path.split(/[\\/]/).at(-1) ?? path

/**
 * What a rejection is of as one text, which nothing else has. Its record is
 * kept under this, so the same thing is rejected once, whatever it was called.
 */
export function ofWhat({ what, id, within, preset, series }: Unit): string {
  const names = [within === undefined ? id : pathOf(within, id), preset, series]
  const quoted = names.flatMap((name) =>
    name === undefined ? [] : [JSON.stringify(composed(name))],
  )
  return [what, ...quoted].join(' ')
}

/** Whether two are of the same thing. */
export const isSame = (a: Unit, b: Unit): boolean => ofWhat(a) === ofWhat(b)

/** The folders that were named to a library, by what a place has them by. */
export type Roots = ReadonlyMap<string, string>
export const rootsOf = (library: ToolLibrary | undefined): Roots =>
  new Map((library?.folders() ?? []).map(({ id, path }) => [id, path] as const))

/** The whole path of the folder that a sound lies in. */
export const folderAt = (roots: Roots, { folder, path }: SoundPlace): string =>
  pathOf(roots.get(folder) ?? folder, upFrom(path))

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
  const { what, preset, plays = [], holds = [] } = record
  if (!isKind(what) || (preset !== undefined && typeof preset !== 'string')) return false
  return (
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

/** `footstep@2-3` is one of the sounds that `footstep@2` is. */
const VARIATION = /^(.+@\d+)-\d+$/

/** Whether something that lies in no folder is a part of another: a preset of an instrument, a variation of what was made here. */
export function isPartOf({ what, id }: Unit, whole: Unit): boolean {
  if (whole.what === 'instrument') return what === 'preset' && id === whole.id
  return whole.what === 'sound' && what === 'sound' && VARIATION.exec(id)?.[1] === whole.id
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

/** One rejection of something in a folder of a library. */
interface InFolder {
  /** What the series of that is called. */
  readonly series: string
  /** The rejection, where it is of all that series. */
  readonly ofAll?: Rejection
}

/** What takes a while to find out and is not always asked for: it is made once, when it is. */
export const lazily = <T>(make: () => T): (() => T) => {
  let made: { readonly its: T } | undefined
  return () => (made ??= { its: make() }).its
}

/** Answers for all that these reject. */
export function rejectedBy(rejections: readonly Rejection[], library?: ToolLibrary): Rejected {
  const all = new Map(rejections.map((each) => [ofWhat(each), each]))
  const its = (unit: Unit): readonly Rejection[] => {
    const found = all.get(ofWhat(unit))
    return found ? [found] : []
  }

  /** The recordings of an instrument of a library: those it has now, and those it had when it was spoken of. */
  function recordingsOf({ id, plays = [] }: WhatIsOut): readonly string[] {
    const entry = library?.get(id)
    const isWhole = entry?.type === 'instrument' && !isMadeHere(entry)
    return [...plays, ...(isWhole ? playedBy(entry) : [])]
  }
  /** What each leaves in, an instrument with all that it plays. */
  const exceptions = new Map(
    rejections.flatMap((each) => {
      const units = (each.except ?? []).flatMap((unit) => [
        ofWhat(unit),
        ...(unit.what === 'instrument' && isOfLibrary(unit)
          ? recordingsOf(unit).map((id) => ofWhat({ what: 'sound', id }))
          : []),
      ])
      return units.length > 0 ? [[each, new Set(units)] as const] : []
    }),
  )
  /** Those of some rejections that do not leave this in. */
  const without = (found: readonly Rejection[], ...units: readonly Unit[]): readonly Rejection[] =>
    exceptions.size === 0
      ? found
      : found.filter((each) => {
          const left = exceptions.get(each)
          return !left || !units.some((unit) => left.has(ofWhat(unit)))
        })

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
  function ofMade(id: string): readonly Rejection[] {
    const own: Unit = { what: 'sound', id }
    const [, whole] = VARIATION.exec(id) ?? []
    return [
      ...its(own),
      ...(whole === undefined ? [] : without(its({ what: 'sound', id: whole }), own)),
    ]
  }

  // --- Where a sound of the library lies

  // Each folder is looked for on its disk whenever it is asked which there are.
  const roots = lazily(() => rootsOf(library))
  const placesIn = (entry: LibraryEntry): readonly SoundPlace[] =>
    liesIn(library ? placesOf(library, entry) : entry.places)
  const pathIn = (place: SoundPlace): string => folderAt(roots(), place)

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
        add(pathOf(within, id), { series: composed(series), ofAll: each })
      }
      const entry = isOfLibrary(each) ? library?.get(id) : undefined
      if (!entry || isMadeHere(entry)) continue
      const its = { series: composed(seriesOf(entry.name)) }
      for (const path of new Set(placesIn(entry).map(pathIn))) add(path, its)
    }
    return folders
  })
  /** What was rejected in a folder, and what of that is of the series of a name. */
  function aroundIn(path: string, name: string): Readonly<Record<keyof Beside, InFolder[]>> {
    const folder = around().get(composed(path)) ?? []
    const own = folder.length === 0 ? '' : composed(seriesOf(name))
    return { folder, series: folder.filter(({ series }) => series === own) }
  }

  const known = new Map<string, readonly Rejection[]>()
  /** What rejected a folder: it alone, and with those that it lies in. */
  function ofFolder(path: string): readonly Rejection[] {
    const before = known.get(path)
    if (before) return before
    const over = upFrom(path)
    const own: Unit = { what: 'folder', within: path, id: '' }
    const found = [...its(own), ...(over === '' ? [] : without(ofFolder(over), own))]
    known.set(path, found)
    return found
  }
  const isAnyWide = rejections.some(({ within }) => within !== undefined)
  function ofPlace({ type, id, name }: LibraryEntry, place: SoundPlace): readonly Rejection[] {
    if (!isAnyWide) return []
    const path = pathIn(place)
    const ofSeries = aroundIn(path, name).series.flatMap(({ ofAll }) => ofAll ?? [])
    // A folder can leave a series in.
    const series: Unit = { what: 'series', within: path, id: '', series: seriesOf(name) }
    return without([...ofSeries, ...without(ofFolder(path), series)], { what: type, id })
  }

  // --- What is of the library

  /** The recordings of the instruments that were rejected, each with what took it along. */
  const recordings = lazily(() => {
    const found = new Map<string, Rejection[]>()
    for (const each of rejections) {
      if (each.what !== 'instrument' || !isOfLibrary(each)) continue
      for (const id of new Set(recordingsOf(each))) {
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

  const allOf = (thing: Offered | LibraryEntry): readonly Rejection[] => {
    if (isEntry(thing)) return ofEntry(thing)
    const { id, kind } = thing
    if (kind === 'sound' || kind === 'effect') return ofDevice(thing)
    if (!isId(id)) return ofMade(id)
    const entry = library?.get(id)
    return entry ? ofEntry(entry) : rejections.filter((each) => isOfLibrary(each) && each.id === id)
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
        : allOf(thing),
    over(unit) {
      const { what, id, within = '' } = unit
      const path = pathOf(within, id)
      return without(ofFolder(what === 'folder' ? upFrom(path) : path), unit)
    },
    inFolder: ofFolder,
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
      const its = left.map((place) => aroundIn(pathIn(place), entry.name))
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
  const found = await Promise.all(names.map((name) => works.open(name)))
  return names.filter((name, index) => {
    const its = found[index]
    return rejected.by({ id: 'work' in its ? its.work.name : name }) === undefined
  })
}

// --- What is kept ----------------------------------------------------------------------------------

/** A rejection, and where it is kept. */
export interface KeptRejection {
  readonly rejection: Rejection
  /** What its record is called. One that was written by hand can have any name. Absent where only the library says it. */
  readonly name?: string
}

/** The instrument that plays the most of these recordings, where that is more than half of them. */
function playing(
  plays: readonly string[],
  instruments: readonly LibraryInstrument[],
): LibraryInstrument | undefined {
  const asked = new Set(plays)
  let [most, best]: [number, LibraryInstrument | undefined] = [asked.size / 2, undefined]
  for (const each of instruments) {
    const count = playedBy(each).filter((id) => asked.has(id)).length
    if (count > most) [most, best] = [count, each]
  }
  return best
}

/**
 * What was kept of a library, by what is known of it now. A folder that was
 * named to it can lie elsewhere since. And an instrument that names make has
 * another id once a recording comes into its folder.
 */
async function asItIsNow(
  kept: readonly Rejection[],
  library: ToolLibrary | undefined,
): Promise<readonly Rejection[]> {
  const units = kept.flatMap((each) => [each, ...(each.except ?? [])])
  if (!library || units.length === 0) return kept
  const roots: Roots = units.some(({ folder }) => folder !== undefined)
    ? rootsOf(library)
    : new Map()
  /** Where a folder that was named lies now, where that is not where it lay. One that has nothing of what was in it is another. */
  function movedTo({ folder = '', within, holds = [] }: WhatIsOut): string | undefined {
    const now = roots.get(folder)
    const isIn = (id: string): boolean =>
      library?.get(id)?.places.some((place) => place.folder === folder) === true
    return now === within || !holds.some(isIn) ? undefined : now
  }
  const isGone = ({ id, plays }: WhatIsOut): boolean => plays !== undefined && !library.get(id)
  const hits = units.some(isGone)
    ? // What cannot be opened is said where it is looked through.
      await library.search({ type: 'instrument', limit: Infinity }).then(
        (found) => found.hits,
        () => [],
      )
    : []
  // One with a file of its own is another instrument, whatever it plays.
  const instruments = hits.flatMap(({ entry }) =>
    entry.type === 'instrument' && entry.made === 'names' ? [entry] : [],
  )
  function renewed<T extends WhatIsOut>(unit: T): T {
    const { what, id, plays = [] } = unit
    const within = movedTo(unit)
    return {
      ...unit,
      ...(within !== undefined && { within }),
      // The folder that was named goes by the end of its own path.
      ...(within !== undefined && what === 'folder' && { name: nameOfFolder(pathOf(within, id)) }),
      ...(isGone(unit) && { id: playing(plays, instruments)?.id ?? id }),
    }
  }
  return kept.map((each) => ({
    ...renewed(each),
    ...(each.except && { except: each.except.map(renewed) }),
  }))
}

/** What the library itself says is not to be used again. It knows neither when that was said nor what it was heard in. */
export const labelledIn = (library: ToolLibrary | undefined): readonly Rejection[] =>
  (library?.rejected() ?? []).map(({ type: what, id, name, rejected }) => ({
    ...{ what, id, name, why: rejected?.value ?? '', when: '' },
    ...(rejected?.from === 'model' && { by: 'model' }),
  }))

/** A rejection with what the library says of the same thing now. The word of a model takes the place of no word of the person. */
function withLabel(kept: Rejection, label: Rejection | undefined): Rejection {
  if (!label || (label.by === 'model' && kept.by === undefined)) return kept
  const { why, by } = label
  return { ...kept, why, by }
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
  const known = kept.map(({ name }, index) => ({
    name,
    rejection: withLabel(now[index], labelled.get(ofWhat(now[index]))),
  }))
  for (const { rejection } of known) labelled.delete(ofWhat(rejection))
  return [...known, ...[...labelled.values()].map((rejection) => ({ rejection }))]
}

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

/**
 * What was left out of a list, by the narrowest that rejected it: how many each
 * time. What is wider and keeps out no more than was counted already has 0.
 */
export type LeftOut = ReadonlyMap<Rejection, number>

export const NONE_LEFT_OUT: LeftOut = new Map()

/** What was left out of a list, and how many of it, as a person counts them. */
export function leftOutOf(
  things: readonly (Offered | LibraryEntry)[],
  rejected: Pick<Rejected, 'all'>,
): LeftOut {
  const out = new Map<Rejection, (Offered | LibraryEntry)[]>()
  const wider = new Set<Rejection>()
  for (const thing of things) {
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
