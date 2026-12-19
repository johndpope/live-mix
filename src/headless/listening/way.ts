// How a version came about. Each says which one it was changed from, and one that
// was written whole counts as made from the one before it: whoever writes the next
// has that in front of them. What was changed in a version is in those alone that
// were made from it. So of all that was made since they spoke of one, only what
// lies on the way to the version in hand tells anything of that.

import { inSeries, type InSeries, isAsLate, readWorkName, versionName } from '../tools/works'
import { type InHand, madeSince, saidOfOwn } from './for-piece'
import { type MadeFrom } from './lessons'
import { GONE, type HeardVersion } from './spoken-of'
import { type Verdict } from './verdicts'
import { areHere, type Here } from './whose'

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
  // Nobody knows what one was made from that is not here any more. And where something else had its
  // name already, a piece of a set has one whose numbers are none of that set.
  if (end.series !== its.series && !isLost && !inHand.own.has(end.series)) return undefined
  // What was made after one on the way is not what that was made from.
  const last = [...versions.map(inSeries), end].filter(({ series }) => series === its.series).at(-1)
  if (!last) return madeSince(said, inHand)
  if (!isAsLate(last, its)) return undefined
  const isLeft = (name: string): boolean =>
    !versions.includes(name) && isAsLate(last, inSeries(name))
  const made = inHand.made.map((each) => ({
    ...each,
    versions: each.versions.filter((number) => isLeft(versionName(each.name, number))),
  }))
  return versions.length + madeSince(said, { ...inHand, made })
}

/** What is said behind the name of a version that this one is not made from. */
export const APART = ', which this one is not made from'

/** What came after each version of a piece that they spoke of, up to the one that this starts from. */
export interface SinceHeard {
  /** How many renders there were since one of them. Undefined where this one is not made from it. */
  readonly of: (its: HeardVersion) => number | undefined
  /** What is said behind the name of one whose number is another one's by now, which can be this one. */
  readonly gone: (its: HeardVersion) => string
  /** The same, with that this one is not made from it, where that is so. */
  readonly aside: (its: HeardVersion) => string
  /** The version of the piece that this starts from, where it starts from one, with what is in that. */
  readonly from?: MadeFrom
}

/**
 * The same of the piece in hand. `from` is the version that this starts from, and
 * without that all count that were made later. `next` is the name that this one
 * gets, where it is made now.
 */
export async function sinceHeard(
  verdicts: readonly Verdict[],
  inHand: InHand,
  here: Here,
  from?: string,
  next?: string,
): Promise<SinceHeard> {
  const versions = saidOfOwn(verdicts, inHand).map(({ work: of, digest }) => ({ of, digest }))
  const isHere = await areHere(versions, here)
  // A number is given again once its version was thrown away. What has it by now was made since.
  const isAnother = (its: HeardVersion): boolean => isHere(its.of) && !isHere(its.of, its)
  // Where they spoke of no other one than that, nothing more has to be looked up.
  const isAll = versions.every(({ of }) => of === from)
  const way: Way | undefined =
    from === undefined
      ? undefined
      : isAll
        ? { versions: [from], end: inSeries(from), isLost: false }
        : await wayTo(from, here)
  const origins = new Map<string, string | undefined>()
  for (const { of } of way ? versions.filter(isAnother) : []) {
    origins.set(of, (await here.changedFrom(of))?.from)
  }
  const sinceOf = (its: HeardVersion): number | undefined => {
    const since = way ? sinceOnWay(its.of, way, inHand) : madeSince(its.of, inHand)
    if (since === undefined || !isAnother(its)) return since
    // That other one can say itself that it was made from none that had its number.
    const origin = origins.get(its.of) ?? its.of
    return origin === its.of ? since + 1 : undefined
  }
  // One that is not here at all can be in a copy of the folder, and nobody threw it away then.
  const gone = (its: HeardVersion): string => (isAnother(its) || its.of === next ? GONE : '')
  const { series } = inHand.from ?? {}
  return {
    of: sinceOf,
    gone,
    aside: (its) => `${gone(its)}${sinceOf(its) === undefined ? APART : ''}`,
    ...(series !== undefined && { from: { series, has: (its) => sinceOf(its) !== undefined } }),
  }
}
