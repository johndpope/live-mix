// Where something that was rejected in a folder of a library lies by now. It is
// kept by the path that the folder had then: that of the one that was named to
// the library, and the way from there. All of that can change since: a folder is
// moved, it is taken out and named again, or another one is named in its place.
// So some of what lies in it is kept as well, and it is known again by that.

import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { type ToolLibrary } from './library'
import { composed } from './likeness'
import { liesIn, upFrom } from './named'
import { type Rejection, type WhatIsOut } from './rejections'
import { folderAt, isUnder, nameOfFolder, pathOf, type Roots } from './roots'
import { namedAt, seriesOf } from './series'

/** How many of the sounds in a folder are kept with it. Some of them can be taken out of it later. */
const HELD = 8

const isMost = (count: number, all: number): boolean => 2 * count > all

const idsOf = (entries: readonly LibraryEntry[]): readonly string[] => entries.map(({ id }) => id)

/** The way from a folder to one that lies in it. */
const wayFrom = (over: string, path: string): string =>
  path.split('/').slice(over.split('/').length).join('/')

/** All that a library has. What cannot be opened is said where it is looked through. */
export const entriesIn = (library: ToolLibrary): Promise<readonly LibraryEntry[]> =>
  library.search({ limit: Infinity }).then(
    ({ hits }) => hits.map(({ entry }) => entry),
    () => [],
  )

/** What lies in a folder now, or is of a series in it. What is away counts where nothing else is left of it. */
function lyingIn(
  { what, id, within = '', series = '', files }: WhatIsOut,
  entries: readonly LibraryEntry[],
  roots: Roots,
): readonly LibraryEntry[] {
  const path = pathOf(within, id)
  const isIn = (entry: LibraryEntry, place: SoundPlace): boolean => {
    const folder = folderAt(roots, place)
    if (what !== 'series') return isUnder(folder, path)
    const name = seriesOf(files ? namedAt(entry, place) : entry.name)
    return composed(folder) === composed(path) && composed(name) === composed(series)
  }
  const all = entries.filter((entry) => liesIn(entry.places).some((place) => isIn(entry, place)))
  const here = all.filter(({ places }) => places.some(({ away }) => !away))
  return here.length > 0 ? here : all
}

/** The ids of what they allowed of something that was rejected: all that lies in a folder, and what an instrument plays. */
const idsLeftIn = (
  except: readonly WhatIsOut[],
  entries: readonly LibraryEntry[],
  roots: Roots,
): ReadonlySet<string> =>
  new Set(
    except.flatMap((unit) => {
      const { id, plays = [], holds = [] } = unit
      if (unit.within !== undefined) return [...holds, ...idsOf(lyingIn(unit, entries, roots))]
      const its = entries.find((each) => each.id === id)
      return [
        ...[id, ...plays],
        ...(its?.type === 'instrument' ? its.zones.map(({ sound }) => sound) : []),
      ]
    }),
  )

/** Some of what lies in it now. What they allowed of it is not among that: it can go another way. */
function someOf(
  unit: WhatIsOut,
  except: readonly WhatIsOut[],
  entries: readonly LibraryEntry[],
  roots: Roots,
): readonly string[] {
  const left = idsLeftIn(except, entries, roots)
  return idsOf(lyingIn(unit, entries, roots))
    .filter((id) => !left.has(id))
    .slice(0, HELD)
}

// --- Known again ----------------------------------------------------------------------------------

/** A folder, and each that it lies in. */
const waysUp = (path: string): readonly string[] =>
  path === '' ? [] : [path, ...waysUp(upFrom(path))]

const isCalledAs = (path: string, other: string): boolean =>
  composed(nameOfFolder(path)) === composed(nameOfFolder(other))

/** Something that was rejected or allowed in a folder, by where that lies now. */
const placed = <Its extends WhatIsOut>(unit: Its, within: string | undefined, id = unit.id): Its =>
  within === undefined
    ? unit
    : {
        ...{ ...unit, within, id },
        // The folder that was named goes by the end of its own path.
        ...(unit.what === 'folder' && { name: nameOfFolder(pathOf(within, id)) }),
      }

/**
 * What they allowed, in a folder that the rest has come to: at its way there, and
 * where nothing of it is there in the folder of its name that has most of it. A
 * series is wherever its sounds are.
 */
function foundIn(unit: WhatIsOut, path: string, library: ToolLibrary, roots: Roots): WhatIsOut {
  const { what, id, within = '', holds = [] } = unit
  const itself = pathOf(within, id)
  const lies = holds.map((each) =>
    (library.get(each)?.places ?? []).flatMap((place) =>
      place.away ? [] : [folderAt(roots, place)],
    ),
  )
  const countAt = (folder: string): number =>
    lies.filter((folders) => folders.some((each) => isUnder(each, folder))).length
  if (countAt(itself) > 0) return unit
  const all = what === 'series' ? lies.flat() : lies.flat().flatMap(waysUp)
  const found = all.find(
    (each) =>
      isUnder(each, path) &&
      (what === 'series' || isCalledAs(each, itself)) &&
      isMost(countAt(each), holds.length),
  )
  return found === undefined ? unit : placed(unit, path, wayFrom(path, found))
}

/**
 * A rejection and each thing that they allowed of it, by where the folders lie
 * now that were named to the library. It stays as it is where the path that was
 * kept still says it, and where nothing here is known to be it.
 */
export async function asItIsFound(
  rejection: Rejection,
  library: ToolLibrary,
  roots: Roots,
): Promise<Rejection> {
  const { within, holds = [], except = [] } = rejection
  if (within === undefined) return rejection
  // One that was kept before can have some of what they allowed among the rest.
  const alone = except.flatMap(({ id }) => library.get(id) ?? [])
  const left = idsLeftIn(except, alone, roots)
  const rest = holds.filter((each) => !left.has(each))
  const own = await Promise.all(
    except.map(async (each) =>
      each.within === within
        ? each
        : placed(each, await movedTo(each, library, roots, each.what === 'folder' ? rest : [])),
    ),
  )
  /** What they allowed, where the rest is in this folder: there with it, also with nothing left in it, or where it went by itself. */
  const leftAt = (path: string): readonly WhatIsOut[] =>
    own.map((each, index) => {
      const { within: its } = each
      return each !== except[index] || its === undefined || !isUnder(its, within)
        ? each
        : foundIn(placed(each, pathOf(path, wayFrom(within, its))), path, library, roots)
    })
  const now = await movedTo({ ...rejection, holds: rest }, library, roots, [], leftAt)
  return {
    ...placed(rejection, now),
    ...(rejection.except && { except: now === undefined ? own : leftAt(now) }),
  }
}

/**
 * Where the folder that was named to the library lies now, for one of them.
 * Undefined where the path that was kept still says it, and where nothing here is
 * known to be it. `rest` is what lay beside a folder that they allowed, and
 * `leftAt` what they allowed of a rejected one, where that is in this folder.
 */
async function movedTo(
  unit: WhatIsOut,
  library: ToolLibrary,
  roots: Roots,
  rest: readonly string[] = [],
  leftAt: (path: string) => readonly WhatIsOut[] = () => [],
): Promise<string | undefined> {
  const { id, folder = '', within, holds = [] } = unit
  if (within === undefined) return undefined
  const lay = holds.map((each) => library.get(each)?.places ?? [])
  const here = lay.map((places) => places.filter(({ away }) => !away))
  // What was thrown away since says nothing of where the rest is, unless all of it is out of reach.
  const lies = (here.some((places) => places.length > 0) ? here : lay).filter(
    (places) => places.length > 0,
  )
  const thrownAway = lay.filter((places) => places.length > 0).length - lies.length
  const isAt = (path: string, place: SoundPlace): boolean =>
    isUnder(folderAt(roots, place), pathOf(path, id))
  const countAt = (path: string): number =>
    lies.filter((places) => places.some((place) => isAt(path, place))).length
  // As long as something of it is there it is that folder, whatever was taken out of it.
  if (lies.length === 0 || countAt(within) > 0) return undefined

  // An id alone says little: an older live-mix gave that of a folder which was taken out to the
  // next one that was named.
  const now = roots.get(folder)
  if (now !== undefined && isMost(countAt(now), holds.length - thrownAway)) return now

  // Under another id it goes by its name. One that was moved into a folder that was named has no
  // id of its own any more, and its files have left their place. Those of a copy have not.
  const isCalledSo = (path: string): boolean => isCalledAs(path, within)
  const hasLeft = lay.some((places) => places.some((place) => place.away && isAt(within, place)))
  const inOthers = hasLeft
    ? lies.flatMap((places) => places.flatMap((place) => waysUp(folderAt(roots, place))))
    : []
  // What was put into a folder that they allowed does not make that one of this.
  const isLeftIn = (path: string): boolean =>
    leftAt(path).some(
      ({ what, within: over = '', id: way }) =>
        what === 'folder' && isUnder(pathOf(path, id), pathOf(over, way)),
    )
  const others = [...roots.values(), ...inOthers.filter(isCalledSo)].filter(
    (path) => !isLeftIn(path),
  )
  const called = others.filter((path) => isCalledSo(path) && isMost(countAt(path), holds.length))
  // The one that it lies in by now can be called so as well.
  const isIn = (one: string, over: string): boolean =>
    composed(one) !== composed(over) && isUnder(one, over)
  const inmost = called.find((path) => !called.some((each) => isIn(each, path)))
  if (inmost !== undefined) return inmost

  // Under another name as well, or with little of it left, it is known by having little else in it.
  // A larger folder can have copies of all that lay there, beside what nobody rejected. And where
  // the rest is as well, it lies in that folder.
  const restAt = (path: string): number =>
    rest.filter((each) =>
      library.get(each)?.places.some((place) => !place.away && isAt(path, place)),
    ).length
  const like = others.filter(
    (path) => isMost(countAt(path), lies.length) && !isMost(restAt(path), rest.length),
  )
  if (like.length === 0) return undefined
  const entries = await entriesIn(library)
  return like.find((path) => {
    const some = someOf({ ...unit, within: path }, leftAt(path), entries, roots)
    return isMost(some.filter((each) => holds.includes(each)).length, some.length)
  })
}

// --- Kept anew -------------------------------------------------------------------------------------

/**
 * A rejection as it is kept: each folder in it by the nearest one over it that
 * is named to the library now, and with some of what lies there now. The same
 * one where all of that is so already. `before` is where the folders lay when it
 * was kept.
 */
export function asItLies(
  rejection: Rejection,
  entries: readonly LibraryEntry[],
  roots: Roots,
  before: Roots = roots,
): Rejection {
  function now<Its extends WhatIsOut>(unit: Its, allowed: readonly WhatIsOut[] = []): Its {
    const { id, folder = '', holds = [] } = unit
    if (unit.within === undefined) return unit
    // One that the library itself has found at its new place takes along what lies in it.
    const isFollowed = unit.within === before.get(folder)
    const within = (isFollowed ? roots.get(folder) : undefined) ?? unit.within
    const path = pathOf(within, id)
    // Where one that lies in it was named in its place none of them is over it.
    const [root = unit.folder, over = within] =
      [...roots]
        .filter(([, each]) => isUnder(path, each))
        .sort(([, one], [, other]) => other.length - one.length)
        .at(0) ?? []
    const some = someOf(unit, allowed, entries, roots)
    const isSo =
      some.length === 0 ||
      (some.length === holds.length && some.every((each) => holds.includes(each)))
    if (root === unit.folder && over === unit.within && isSo) return unit
    return {
      ...{ ...unit, within: over, ...(root !== undefined && { folder: root }) },
      id: wayFrom(over, path),
      holds: isSo ? holds : some,
    }
  }
  const { except = [] } = rejection
  const left = except.map((unit) => now(unit))
  const its = now(rejection, left)
  return left.every((unit, index) => unit === except[index]) ? its : { ...its, except: left }
}
