// What of a sound was rejected where the sound itself was not. Something that
// was made here can be several takes, an instrument of a person's own plays
// recordings, and what comes with the package can have an instrument in it.
// Whoever plays the whole hears that part of it. And what of something that was
// rejected is offered all the same.

import { catalogueEntries } from '../catalogue'
import { type ToolHost } from './host'
import { digestOfDocument } from './records'
import { type PartOut, type Rejected } from './rejected'
import { type Rejection, type WhatIsOut } from './rejections'
import { type Meant, type Offered } from './sound-names'

export interface PartsOut {
  readonly out: readonly PartOut[]
  /** The takes that are left, each by its name. Absent for all that is heard whole each time. */
  readonly left?: readonly string[]
}

const NOTHING: PartsOut = { out: [] }

/**
 * What was rejected of something that may be offered. `heard` is how many of its
 * takes are played at most. A work is opened only where a take of it was rejected,
 * or was allowed where it was rejected itself.
 */
export async function partsOut(
  { entry, ...its }: Omit<Meant, 'name'>,
  rejected: Rejected,
  works: ToolHost['works'],
  heard = Infinity,
): Promise<PartsOut> {
  const { id } = its
  const out = rejected.partsOut(entry ?? its)
  if (out.length > 0) return { out }
  if (!rejected.hasTakeOut(id)) return NOTHING
  const found = await works.open(id).catch(() => undefined)
  if (!found || !('work' in found)) return NOTHING
  const { variations, document } = found.work
  const digest = digestOfDocument(document)
  const takes = Array.from({ length: variations }, (_, index): PartOut => {
    const take = `${id}-${index + 1}`
    const its = { id: take, name: take, digest }
    return { its, by: rejected.all(its) }
  })
  const isOut = ({ by }: PartOut): boolean => by.length > 0
  return {
    out: takes.slice(0, heard).filter(isOut),
    left: takes.filter((take) => !isOut(take)).map(({ its }) => its.id),
  }
}

/**
 * All that rejected something that was made here, where nothing of it is left:
 * it by itself, or each of its takes. One of which a take is left is offered,
 * also where it was rejected but for that.
 */
export async function allOut(
  its: Offered,
  rejected: Rejected,
  works: ToolHost['works'],
): Promise<readonly Rejection[]> {
  const own = rejected.all(its)
  const { out, left } = await partsOut(its, rejected, works)
  if (left === undefined) return own
  if (left.length > 0) return []
  return own.length > 0 ? own : out.flatMap(({ by }) => by.slice(0, 1))
}

/** What a rejection of one thing alone is of, as whoever offers that asks for it. */
export function offeredAs({ what, id, digest, preset, dry }: WhatIsOut): Offered {
  if (what !== 'preset') return { id, digest }
  // One with an id of its own can be what another preset is with effects behind it.
  const its = catalogueEntries().find((each) => each.id === preset && each.instrument === id)
  const plays = dry === undefined ? undefined : { preset: dry }
  return its ?? { id, preset, plays, kind: 'sound' }
}

/** What keeps out something that was allowed by itself: it goes with something else that was rejected. */
export const keptOutAgain = (unit: WhatIsOut, rejected: Rejected): readonly Rejection[] =>
  unit.within === undefined ? rejected.all(offeredAs(unit)) : rejected.over(unit)

/** What of something that was rejected is offered all the same. What was allowed of it can have gone with something else since. */
export const leftIn = (
  { except = [] }: Pick<Rejection, 'except'>,
  rejected: Rejected,
): readonly WhatIsOut[] => except.filter((unit) => keptOutAgain(unit, rejected).length === 0)
