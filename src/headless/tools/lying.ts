// What lies in the folders of a library by now, and what of it a folder is known
// again by that somebody rejected, or allowed in one that was: some of the sounds
// in it, the way from the folder to each, and for how many of all it stands.

import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { type ToolLibrary } from './library'
import { composed } from './likeness'
import { liesIn } from './named'
import { type WhatIsOut, wholePath } from './rejection'
import {
  folderAt,
  isBeside,
  isUnder,
  lookedAtIn,
  nameOfFolder,
  pathOf,
  type Roots,
  wayFrom,
  waySharedBy,
} from './roots'
import { namedAt, seriesOf } from './series'

/** So many of the sounds in a folder are kept with it. Some of them can be taken out of it later. */
const HELD = 32

/** So many were before it was kept as well how many there are. One with fewer had no more than these. */
const HELD_BEFORE = 8

/** One of a library, at one of its places. */
interface Laid {
  readonly entry: LibraryEntry
  readonly place: SoundPlace
  readonly folder: string
}

/** A library, by where all that is in it lies. */
export interface Lying {
  readonly library: ToolLibrary
  readonly roots: Roots
  /** What lies right in each folder, by the whole path of that. */
  readonly folders: ReadonlyMap<string, readonly Laid[]>
}

export function lyingOf(
  library: ToolLibrary,
  entries: readonly LibraryEntry[],
  roots: Roots,
): Lying {
  const folders = new Map<string, Laid[]>()
  for (const entry of entries) {
    for (const place of liesIn(entry.places)) {
      const folder = folderAt(roots, place)
      const [name, laid] = [composed(folder), { entry, place, folder }]
      const its = folders.get(name)
      if (its) its.push(laid)
      else folders.set(name, [laid])
    }
  }
  return { library, roots, folders }
}

/** One that lies in a folder, and the way from there to where. */
interface LiesThere {
  readonly entry: LibraryEntry
  readonly way: string
}

/** All that is known to lie in a folder, or to be of a series in it. */
function laidIn(unit: WhatIsOut, { folders }: Lying): readonly Laid[] {
  const { what, series = '', files } = unit
  const over = composed(wholePath(unit))
  const isSo = ({ entry, place }: Laid): boolean =>
    composed(seriesOf(files ? namedAt(entry, place) : entry.name)) === composed(series)
  return what === 'series'
    ? (folders.get(over) ?? []).filter(isSo)
    : [...folders].flatMap(([name, its]) => (`${name}/`.startsWith(`${over}/`) ? its : []))
}

/**
 * Whether something that it is known by is in reach there, where it is known by
 * anything. Where nothing is, nobody knows what was thrown away of it and what
 * has gone elsewhere, and what lies there now is another one.
 */
export function isKnownThere(unit: WhatIsOut, lying: Lying): boolean {
  const holds = new Set(unit.holds)
  return (
    holds.size === 0 ||
    laidIn(unit, lying).some(({ entry, place }) => !place.away && holds.has(entry.id))
  )
}

/**
 * Whether a folder has gone from its path, as far as anybody can tell: the
 * library has looked there and nothing of it was left, or knows of nothing that
 * lay there. A disk that is away can come back with all that is on it. Of one
 * that is known by nothing nobody can tell.
 */
export function hasGoneFrom(unit: WhatIsOut, { library, roots }: Lying): boolean {
  const { holds = [] } = unit
  if (holds.length === 0) return false
  const path = wholePath(unit)
  const there = holds
    .flatMap((id) => library.get(id)?.places ?? [])
    .filter((place) => isUnder(folderAt(roots, place), path))
  return there.every(({ away }) => away) && (there.length === 0 || lookedAtIn(library)(path))
}

/** What lies there now, at each of its places. What is away counts where nothing else is left of it. */
function placesIn(unit: WhatIsOut, lying: Lying): readonly LiesThere[] {
  const all = laidIn(unit, lying)
  const here = all.filter(({ place }) => !place.away)
  const path = wholePath(unit)
  return (here.length > 0 ? here : all).map(({ entry, folder }) => {
    return { entry, way: wayFrom(path, folder) }
  })
}

/** What lies there now, each once: the first of its places there says where. */
const lyingIn = (unit: WhatIsOut, lying: Lying): readonly LiesThere[] => [
  ...new Map(
    [...placesIn(unit, lying)].reverse().map((each) => [each.entry.id, each] as const),
  ).values(),
]

/** What is known without a look at the folders of something that they allowed: a sound, what an instrument plays, and what a folder was known by. */
export function idsOf(
  { id, within, plays = [], holds = [] }: WhatIsOut,
  library: ToolLibrary,
): readonly string[] {
  if (within !== undefined) return holds
  const its = library.get(id)
  const zones = its?.type === 'instrument' ? its.zones : []
  return [id, ...plays, ...zones.map(({ sound }) => sound)]
}

/** What a folder or a series in one is known again by. */
export type KnownBy = Required<Pick<WhatIsOut, 'holds' | 'ways' | 'counts'>>

/** What lies there now, without what they allowed of it: that can go another way. */
function leftIn(unit: WhatIsOut, except: readonly WhatIsOut[], lying: Lying): readonly LiesThere[] {
  const left = new Set(
    except.flatMap((each) => [
      ...idsOf(each, lying.library),
      ...(each.within === undefined ? [] : lyingIn(each, lying).map(({ entry }) => entry.id)),
    ]),
  )
  return lyingIn(unit, lying).filter(({ entry }) => !left.has(entry.id))
}

/** How many there are in it now, without what they allowed. */
export const countIn = (unit: WhatIsOut, except: readonly WhatIsOut[], lying: Lying): number =>
  leftIn(unit, except, lying).length

/** How many of some lie at each way. */
function atEach(some: readonly LiesThere[]): ReadonlyMap<string, number> {
  const numbers = new Map<string, number>()
  for (const { way } of some) numbers.set(way, (numbers.get(way) ?? 0) + 1)
  return numbers
}

/** One of the parts of a number that are as even as whole ones can be. */
const partOf = (all: number, parts: number, at: number): number =>
  Math.floor((all + parts - 1 - at) / parts)

/** Some of what lies in a folder, those of each folder in it in turn, and which of them it is there. */
function inTurns(all: readonly LiesThere[]): readonly (LiesThere & { readonly turn: number })[] {
  // The first by name can be all of one kind, and are what somebody takes out together. An id says
  // nothing of what a sound is.
  const byId = [...all].sort((one, other) => (one.entry.id < other.entry.id ? -1 : 1))
  const met = new Map<string, number>()
  const each = byId.map((its) => {
    const turn = met.get(its.way) ?? 0
    met.set(its.way, turn + 1)
    return { ...its, turn }
  })
  return each.sort((one, other) => one.turn - other.turn)
}

/**
 * What it is known by as it lies now: some of each folder in it, as far as they
 * go round, since any of them can go another way. `except` is what they allowed of it.
 */
export function knownBy(unit: WhatIsOut, except: readonly WhatIsOut[], lying: Lying): KnownBy {
  const its = leftIn(unit, except, lying)
  const some = inTurns(its).slice(0, HELD)
  // Each stands for its share of the folder that it lies in, and of those of which none is known.
  const [inAll, inSome] = [atEach(its), atEach(some)]
  const others = its.filter(({ way }) => !inSome.has(way)).length
  return {
    holds: some.map(({ entry }) => entry.id),
    ways: some.map(({ way }) => way),
    counts: some.map(
      ({ way, turn }, at) =>
        partOf(inAll.get(way) ?? 1, inSome.get(way) ?? 1, turn) + partOf(others, some.length, at),
    ),
  }
}

/** A folder in another one, known by those of the sounds that lie in it which that one is known by. */
function folderIn(unit: WhatIsOut, way: string): WhatIsOut {
  if (way === '') return unit
  const { id, holds, ways = [], counts } = unit
  const at = [...ways.keys()].filter((index) => isUnder(ways[index], way))
  return {
    ...{ ...unit, id: id === '' ? way : pathOf(id, way), name: nameOfFolder(way) },
    holds: holds && at.map((index) => holds[index]),
    ways: holds && at.map((index) => wayFrom(way, ways[index])),
    counts: counts && at.map((index) => counts[index]),
  }
}

/**
 * The smallest folders beside another one that have all of some ways in them. One
 * that is around that other one is none: each of those in it is one by itself then.
 */
function besideOne(
  ways: readonly string[],
  isBesideIt: (way: string) => boolean,
): readonly string[] {
  if (ways.length === 0) return []
  const over = ways.reduce(waySharedBy)
  if (isBesideIt(over)) return [over]
  const next = new Map<string, string[]>()
  for (const way of ways) {
    const [step] = wayFrom(over, way).split('/')
    if (step !== '') next.set(composed(step), [...(next.get(composed(step)) ?? []), way])
  }
  return [...next.values()].flatMap((some) => besideOne(some, isBesideIt))
}

/**
 * The copies of a folder that lie in another one, or are that: the smallest folder
 * there with all that the two share, or some of them beside the one that it is a
 * copy of. What does not lie anywhere now goes by what it is known by. None where
 * they share nothing, or no more than what lies in one of them.
 */
export function copiesOf(unit: WhatIsOut, other: WhatIsOut, lying: Lying): readonly WhatIsOut[] {
  const [path, itself] = [unit, other].map(wholePath)
  const its = new Set(other.holds)
  for (const { entry } of placesIn(other, lying)) its.add(entry.id)
  const here = placesIn(unit, lying).map(({ entry, way }) => ({ id: entry.id, way }))
  const known = (unit.holds ?? []).map((id, at) => ({ id, way: unit.ways?.at(at) ?? '' }))
  const shared = [here, known]
    .map((all) => all.filter(({ id, way }) => its.has(id) && !isUnder(pathOf(path, way), itself)))
    .find((some) => some.length > 0)
  const ways = (shared ?? []).map(({ way }) => way)
  return besideOne(ways, (way) => isBeside(pathOf(path, way), itself)).map((way) =>
    folderIn(unit, way),
  )
}

/** How many sounds it had when it was kept. Nobody knows that of one with many in it that was kept before that was kept as well. */
export const countOf = ({ holds = [], counts }: WhatIsOut): number | undefined =>
  counts?.reduce((sum, each) => sum + each, 0) ??
  (holds.length < HELD_BEFORE ? holds.length : undefined)
