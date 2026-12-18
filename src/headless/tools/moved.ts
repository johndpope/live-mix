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

// --- Known again ----------------------------------------------------------------------------------

/** A folder, and each that it lies in. */
const waysUp = (path: string): readonly string[] =>
  path === '' ? [] : [path, ...waysUp(upFrom(path))]

/**
 * Where the folder that was named to the library lies now, for something that
 * was rejected in it. Undefined where the path that was kept still says it, and
 * where nothing here is known to be it.
 */
export async function movedTo(
  unit: WhatIsOut,
  library: ToolLibrary,
  roots: Roots,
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
  const isCalledSo = (path: string): boolean =>
    composed(nameOfFolder(path)) === composed(nameOfFolder(within))
  const hasLeft = lay.some((places) => places.some((place) => place.away && isAt(within, place)))
  const inOthers = hasLeft
    ? lies.flatMap((places) => places.flatMap((place) => waysUp(folderAt(roots, place))))
    : []
  const others = [...roots.values(), ...inOthers.filter(isCalledSo)]
  const called = others.filter((path) => isCalledSo(path) && isMost(countAt(path), holds.length))
  // The one that it lies in by now can be called so as well.
  const isIn = (one: string, over: string): boolean =>
    composed(one) !== composed(over) && isUnder(one, over)
  const inmost = called.find((path) => !called.some((each) => isIn(each, path)))
  if (inmost !== undefined) return inmost

  // Under another name as well, or with little of it left, it is known by having little else in it.
  // A larger folder can have copies of all that lay there, beside what nobody rejected.
  const like = others.filter((path) => isMost(countAt(path), lies.length))
  if (like.length === 0) return undefined
  const entries = await entriesIn(library)
  return like.find((path) => {
    const some = lyingIn({ ...unit, within: path }, entries, roots).slice(0, HELD)
    return isMost(some.filter((each) => holds.includes(each.id)).length, some.length)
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
  function now<Its extends WhatIsOut>(unit: Its): Its {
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
    const some = lyingIn(unit, entries, roots).slice(0, HELD)
    const isSo =
      some.length === 0 ||
      (some.length === holds.length && some.every((each) => holds.includes(each.id)))
    if (root === unit.folder && over === unit.within && isSo) return unit
    return {
      ...{ ...unit, within: over, ...(root !== undefined && { folder: root }) },
      id: path.split('/').slice(over.split('/').length).join('/'),
      holds: isSo ? holds : some.map((each) => each.id),
    }
  }
  const its = now(rejection)
  const { except = [] } = rejection
  const left = except.map(now)
  return left.every((unit, index) => unit === except[index]) ? its : { ...its, except: left }
}
