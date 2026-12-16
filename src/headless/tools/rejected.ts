// Which sounds a person does not want to be offered again. Whoever offers one
// asks here whether it was rejected, and by what. What only lies beside a
// rejected one is still offered, and here it is told how much was rejected
// around it.

import { type JsonObject } from '../../core/json'
import { isId } from '../../library/entry'
import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { type CatalogueEntry } from '../catalogue'
import { type Unwanted } from '../catalogue/search'
import { asItComes } from '../piece/sounds'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { placesOf } from './named'
import { type RejectedUnit, type Rejection } from './rejections'
import { type Offered } from './sound-names'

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
  /** An entry that may be offered, with only those of its places that were not rejected. */
  left(entry: LibraryEntry): LibraryEntry
  beside(entry: LibraryEntry): Beside
  /** What a search through all that comes with the package has to know. Absent where only something of a library was rejected. */
  readonly ofBank?: Unwanted
}

// --- What a rejection is of --------------------------------------------------------------------

/** What a rejection is of, whatever was said of it. */
export type Unit = Pick<Rejection, 'what' | 'id' | 'within' | 'preset' | 'series'>

/** A name without its numbers, which all of a series have in common. */
export const seriesOf = (name: string): string => name.replace(/\d+/g, '#')

/** The whole path of a folder: of the one that was named to the library, and the way from there. */
export const pathOf = (within: string, way: string): string =>
  way === '' ? within : `${within}/${way}`

/** A name as it is compared. A letter with its accent is one letter, in whichever way a disk writes it. */
const composed = (name: string): string => name.normalize('NFC')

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

/** The path of the folder over something, or nothing where that is the top. */
export const upFrom = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/')))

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

const isUnit = (what: unknown): what is RejectedUnit =>
  typeof what === 'string' && Object.hasOwn(NEEDS, what)

/** A record as a rejection. Undefined for one that was changed by hand, or is of a later version, and says none any more. */
function asRejection(record: JsonObject): Rejection | undefined {
  const { what, preset } = record
  if (!isUnit(what) || (preset !== undefined && typeof preset !== 'string')) return undefined
  const isWhole = ['id', 'name', 'why', ...NEEDS[what]].every(
    (field) => typeof record[field] === 'string',
  )
  return isWhole ? (record as unknown as Rejection) : undefined
}

// --- What was rejected ---------------------------------------------------------------------------

/** `footstep@2-3` is one of the sounds that `footstep@2` is. */
const VARIATION = /^(.+@\d+)-\d+$/

/** Whether it is of something in a library, which goes by an id that nothing else has. */
export const isOfLibrary = ({ what, id }: Unit): boolean =>
  (what === 'sound' || what === 'instrument') && isId(id)

const isEntry = (thing: Offered | LibraryEntry): thing is LibraryEntry => 'places' in thing

/** One rejection of something in a folder of a library. */
interface InFolder {
  /** What the series of that is called. */
  readonly series: string
  /** The rejection, where it is of all that series. */
  readonly ofAll?: Rejection
}

/** What takes a while to find out and is not always asked for: it is made once, when it is. */
const lazily = <T>(make: () => T): (() => T) => {
  let made: { readonly its: T } | undefined
  return () => (made ??= { its: make() }).its
}

/** Answers for all that these reject. */
export function rejectedBy(rejections: readonly Rejection[], library?: ToolLibrary): Rejected {
  const all = new Map(rejections.map((each) => [ofWhat(each), each]))
  const its = (unit: Unit): Rejection | undefined => all.get(ofWhat(unit))
  const ofLibrary = new Map(rejections.filter(isOfLibrary).map((each) => [each.id, each]))

  // --- What comes with the package

  const presets = new Map<string, Rejection[]>()
  for (const each of rejections) {
    if (each.what === 'preset') presets.set(each.id, [...(presets.get(each.id) ?? []), each])
  }
  function ofDevice({ id, preset, instrument: device = id }: Offered): Rejection | undefined {
    const own = presets.get(device)
    // As it comes, an instrument is the same sound as with the preset that it comes with.
    const heard = device === id ? (preset ?? (own && asItComes(id))) : id
    return own?.find((each) => each.preset === heard) ?? its({ what: 'instrument', id: device })
  }

  // --- Where a sound of the library lies

  // Each folder is looked for on its disk whenever it is asked which there are.
  const roots = lazily(() => rootsOf(library))
  const placesIn = (entry: LibraryEntry): readonly SoundPlace[] =>
    library ? placesOf(library, entry) : entry.places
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
      if (!entry) continue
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

  const known = new Map<string, Rejection | undefined>()
  /** What rejected a folder: it alone, or with one that it lies in. */
  function ofFolder(path: string): Rejection | undefined {
    if (known.has(path)) return known.get(path)
    const over = upFrom(path)
    const found =
      its({ what: 'folder', within: path, id: '' }) ?? (over === '' ? undefined : ofFolder(over))
    known.set(path, found)
    return found
  }
  const isAnyWide = rejections.some(({ within }) => within !== undefined)
  function ofPlace({ name }: LibraryEntry, place: SoundPlace): Rejection | undefined {
    if (!isAnyWide) return undefined
    const path = pathIn(place)
    return aroundIn(path, name).series.find(({ ofAll }) => ofAll)?.ofAll ?? ofFolder(path)
  }

  // --- What is of the library

  /** The recordings of the instruments that were rejected, each with what took it along. */
  const recordings = lazily(
    () =>
      new Map(
        [...ofLibrary].flatMap(([id, each]) => {
          const entry = library?.get(id)
          return entry?.type === 'instrument'
            ? entry.zones.map(({ sound }) => [sound, each] as const)
            : []
        }),
      ),
  )
  function ofEntry(entry: LibraryEntry): Rejection | undefined {
    const own = ofLibrary.get(entry.id) ?? recordings().get(entry.id)
    if (own) return own
    const places = placesIn(entry).map((place) => ofPlace(entry, place))
    // One that lies elsewhere too is offered from there.
    return places.includes(undefined) ? undefined : places[0]
  }

  const by = (thing: Offered | LibraryEntry): Rejection | undefined => {
    if (isEntry(thing)) return ofEntry(thing)
    const { id, kind } = thing
    if (kind === 'sound' || kind === 'effect') return ofDevice(thing)
    if (isId(id)) {
      const entry = library?.get(id)
      return entry ? ofEntry(entry) : ofLibrary.get(id)
    }
    const [, whole = id] = VARIATION.exec(id) ?? []
    return its({ what: 'sound', id }) ?? its({ what: 'sound', id: whole })
  }

  return {
    isAny: rejections.length > 0,
    by,
    left(entry) {
      if (!isAnyWide) return entry
      const places = placesIn(entry)
      const left = places.filter((place) => !ofPlace(entry, place))
      return left.length === places.length ? entry : { ...entry, places: left }
    },
    beside(entry) {
      if (around().size === 0) return NOTHING_BESIDE
      const left = placesIn(entry).filter((place) => !ofPlace(entry, place))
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
        isOut: (entry: CatalogueEntry) => by(entry) !== undefined,
        beside: ({ kind, id, instrument = id }: CatalogueEntry) =>
          kind === 'recipe' ? 0 : (presets.get(instrument)?.length ?? 0),
      },
    }),
  }
}

/** A rejection, and where it is kept. */
export interface KeptRejection {
  readonly rejection: Rejection
  /** What its record is called. One that was written by hand can have any name. Absent where only the library says it. */
  readonly name?: string
}

/** What the library itself says is not to be used again. It knows neither when that was said nor what it was heard in. */
const labelledIn = (library: ToolLibrary | undefined): readonly Rejection[] =>
  (library?.rejected() ?? []).map(({ type: what, id, name, rejected }) => ({
    ...{ what, id, name, why: rejected?.value ?? '', when: '' },
  }))

/**
 * All rejections there are. One of a sound in the library stands beside that
 * sound as well, and whoever labels it can have given another reason since.
 */
export async function keptRejections({
  records,
  library,
}: Pick<ToolHost, 'records' | 'library'>): Promise<readonly KeptRejection[]> {
  const labelled = new Map(labelledIn(library).map((each) => [ofWhat(each), each]))
  const kept = ((await records?.all('rejections')) ?? []).flatMap(({ name, record }) => {
    const rejection = asRejection(record)
    if (!rejection) return []
    const label = labelled.get(ofWhat(rejection))
    return [{ name, rejection: label ? { ...rejection, why: label.why } : rejection }]
  })
  for (const { rejection } of kept) labelled.delete(ofWhat(rejection))
  return [...kept, ...[...labelled.values()].map((rejection) => ({ rejection }))]
}

/** Answers for all that was rejected so far. It is read once for each question that is asked of all sounds. */
export async function rejectedIn(host: Pick<ToolHost, 'records' | 'library'>): Promise<Rejected> {
  const kept = await keptRejections(host)
  return rejectedBy(
    kept.map(({ rejection }) => rejection),
    host.library,
  )
}

// --- How many were left out -----------------------------------------------------------------------

/** What was left out of a list, by what rejected it: how many each time. */
export type LeftOut = ReadonlyMap<Rejection, number>

export const NONE_LEFT_OUT: LeftOut = new Map()

/** What was left out of a list, and how many of it, as a person counts them. */
export function leftOutOf(
  things: readonly (Offered | LibraryEntry)[],
  rejected: Rejected,
): LeftOut {
  const out = new Map<Rejection, (Offered | LibraryEntry)[]>()
  for (const thing of things) {
    const rejection = rejected.by(thing)
    if (!rejection) continue
    const before = out.get(rejection)
    if (before) before.push(thing)
    else out.set(rejection, [thing])
  }
  return new Map([...out].map(([rejection, its]) => [rejection, countOf(its, rejection)]))
}

/**
 * An instrument that was rejected is one, with all that it plays or with all of
 * its presets. Where only its recordings were to be offered, or something wider
 * was rejected, the recordings are counted and not the instrument they make.
 */
function countOf(things: readonly (Offered | LibraryEntry)[], { id }: Rejection): number {
  const entries = things.filter(isEntry)
  if (entries.length === 0 || entries.some((entry) => entry.id === id)) return 1
  const ids = new Set(entries.map((entry) => entry.id))
  return entries.filter(
    (entry) => entry.type === 'sound' || !entry.zones.some(({ sound }) => ids.has(sound)),
  ).length
}
