// How a version came about. Each says which one it was changed from, and one that
// was written whole counts as made from the one before it: whoever writes the next
// has that in front of them. What was changed in a version is in those alone that
// were made from it. So of all that was made since they spoke of one, only what
// lies on the way to the version in hand tells anything of that.

import { inSeries, type InSeries, isAsLate, readWorkName, versionName } from '../tools/works'
import { type InHand, madeSince } from './for-piece'
import { type Here } from './whose'

/** The way that leads to one version. */
export interface Way {
  /** The versions on it, from that very one back. */
  readonly versions: readonly string[]
  /** The last of these, or the one behind it that is not here any more. What was before that is told by the numbers. */
  readonly end: InSeries
  /** Whether that one is not here. What it was made from is in it alone. */
  readonly isLost: boolean
}

/** Looks up the way to a version, back to the first of its title or to where one is not here any more. */
export async function wayTo(version: string, here: Here): Promise<Way> {
  const versions: string[] = []
  let at = version
  for (;;) {
    // One can name another that had its number before it, and then this would never end.
    const its = versions.includes(at) ? undefined : await here.changedFrom(at)
    if (!its) return { versions, end: inSeries(at), isLost: true }
    versions.push(at)
    const { name, version: number } = readWorkName(at)
    const before = Number(number) > 1 ? versionName(name, Number(number) - 1) : undefined
    const from = its.from ?? before
    if (from === undefined) return { versions, end: inSeries(at), isLost: false }
    at = from
  }
}

/**
 * How many versions were made on the way since one that they spoke of. Undefined
 * where the version in hand is not made from that one.
 */
export function sinceOnWay(
  said: string,
  { versions, end, isLost }: Way,
  inHand: InHand,
): number | undefined {
  const at = versions.indexOf(said)
  if (at >= 0) return at
  const its = inSeries(said)
  if (end.series !== its.series) {
    // Nobody knows what one was made from that is not here any more. And where something else had its
    // name already, a piece of a set has one whose numbers are none of that set.
    return isLost || inHand.own.has(end.series) ? madeSince(said, inHand) : undefined
  }
  if (!isAsLate(end, its)) return undefined
  const isLeft = (name: string): boolean =>
    !versions.includes(name) && isAsLate(end, inSeries(name))
  const made = inHand.made.map((each) => ({
    ...each,
    versions: each.versions.filter((number) => isLeft(versionName(each.name, number))),
  }))
  return versions.length + madeSince(said, { ...inHand, made })
}
