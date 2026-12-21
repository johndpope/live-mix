// What is kept of something that was rejected in a folder of a library, by where
// that lies now: the folder that is named to the library and the way from there,
// what it is known by, and where copies of it lie. Once it has gone from there a
// copy is told by that from the folder itself.

import { countIn, countOf, idsOf, isKnownThere, type KnownBy, knownBy, type Lying } from './lying'
import { isItAt, placed } from './moved'
import { type Rejection, type WhatIsOut } from './rejection'
import {
  folderAt,
  isBeside,
  isOneText,
  isUnder,
  lookedAtIn,
  pathOf,
  type Roots,
  wayFrom,
} from './roots'
import { copyAt, isCalledAs, isNearly, isOfThat, trailOf } from './trail'

/** So many folders are kept that have copies in them. */
const COPIES = 32

/** What was done to the folders of a library before something is kept anew. */
export interface Done {
  /** Where they lay when it was kept. */
  readonly before?: Roots
  /** The folder that was named to the library, which has been looked through just now. */
  readonly named?: string
}

/** The folders elsewhere in which some of what something is known by lies as well, those with the most of it first. */
function copiesNow(
  unit: WhatIsOut,
  lies: string,
  { holds, ways }: KnownBy,
  { library, roots }: Lying,
): readonly string[] {
  const counts = new Map<string, number>()
  holds.forEach((id, index) => {
    const at = (library.get(id)?.places ?? [])
      .filter(({ away }) => !away)
      .map((place) => folderAt(roots, place))
      .filter((path) => !isOfThat(unit, path, lies))
    for (const copy of new Set(at.map((path) => copyAt(path, ways.at(index))))) {
      counts.set(copy, (counts.get(copy) ?? 0) + 1)
    }
  })
  return [...counts]
    .sort(([one, count], [other, its]) => its - count || (one < other ? -1 : 1))
    .map(([path]) => path)
}

/**
 * Where copies of something lie while it is in its place. Nobody knows of one that
 * has come since anybody looked at that place whether it is a copy, or the folder
 * itself which has gone there. So where nobody has just looked, one that can be it
 * is left out: it leads to it once this place turns out to be empty.
 */
function elsewhereOf(
  unit: WhatIsOut,
  known: KnownBy,
  except: readonly WhatIsOut[],
  lying: Lying,
  named: string | undefined,
): readonly string[] {
  const { library, roots } = lying
  const { within = '', id, elsewhere: before = [] } = unit
  const lies = pathOf(within, id)
  const isLooked = lookedAtIn(library)
  const now = copiesNow(unit, lies, known, lying)
  const lost = before.filter((path) => !isLooked(path) && !isOfThat(unit, path, lies))
  const isSeen = named !== undefined && isUnder(lies, named) && isLooked(lies)
  const allowed = new Set(except.flatMap((each) => idsOf(each, library)))
  const trail = trailOf(unit, { library, roots }, allowed)
  const canBe = isSeen
    ? []
    : trail.leads().filter((lead) => {
        if (!isItAt(trail, lead, except, lying)) return false
        const there = countIn(placed(unit, lead.path), except, lying)
        return isCalledAs(lead) || (isNearly(lead.count, trail.held) && isNearly(lead.count, there))
      })
  const copies = now.filter(
    (path) =>
      before.some((each) => isOneText(each, path)) ||
      canBe.every((lead) => isBeside(path, lead.path)),
  )
  return [...new Set([...lost, ...copies])].slice(0, COPIES)
}

/**
 * A rejection as it is kept: each folder in it by the nearest one over it that
 * is named to the library now, and with what it is known by as it lies there.
 */
export function asItLies(
  rejection: Rejection,
  lying: Lying,
  { before = lying.roots, named }: Done = {},
): Rejection {
  const { roots } = lying
  const { except, twins } = rejection
  function now<Its extends WhatIsOut>(unit: Its, its: readonly WhatIsOut[] = []): Its {
    const { id, folder = '', within } = unit
    if (within === undefined) return unit
    // One that the library itself has found at its new place takes along what lies in it. What was
    // put into a larger folder does not make all of that rejected.
    const root = within === before.get(folder) ? roots.get(folder) : undefined
    const had = countOf(unit)
    const isPutIn = (path: string): boolean =>
      had !== undefined && had > 0 && countIn(placed(unit, pathOf(path, id)), its, lying) >= 2 * had
    const lies = pathOf(root === undefined || isPutIn(root) ? within : root, id)
    // Where one that lies in it was named in its place none of them is over it, and there is more in
    // it than anybody knows of. And where nothing of it is in reach there it can have gone elsewhere.
    const [over] = [...roots]
      .filter(([, each]) => isUnder(lies, each))
      .sort(([, one], [, other]) => other.length - one.length)
    const there = placed(unit, lies)
    const isUnsure = !over || !isKnownThere(there, lying)
    const known = knownBy(there, its, lying)
    const isKept = known.holds.length === 0 || (isUnsure && unit.holds !== undefined)
    const [itsFolder, itsWithin] = over ?? [unit.folder, within]
    return {
      ...{ ...unit, within: itsWithin, id: wayFrom(itsWithin, lies) },
      ...(itsFolder !== undefined && { folder: itsFolder }),
      ...(!isKept && { ...known, elsewhere: elsewhereOf(there, known, its, lying, named) }),
    }
  }
  const left = except?.map((unit) => now(unit))
  const others = twins?.map((unit) => now(unit))
  return {
    ...now(rejection, left),
    ...(left && { except: left }),
    ...(others && { twins: others }),
  }
}
