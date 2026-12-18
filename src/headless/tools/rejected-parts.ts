// What of a sound was rejected where the sound itself was not. Something that
// was made here can be several takes, and an instrument of a person's own plays
// recordings. Whoever plays the whole hears that part of it in its turn. And what
// of something that was rejected is offered all the same.

import { isId } from '../../library/entry'
import { type LibraryInstrument } from '../../library/types'
import { catalogueEntries } from '../catalogue'
import { type ToolHost } from './host'
import { digestOfDocument } from './records'
import { playedBy, type Rejected } from './rejected'
import { type Rejection, type WhatIsOut } from './rejections'
import { type Meant, type Offered } from './sound-names'

/** A part of a sound, with all that rejected it. */
export interface PartOut {
  readonly its: Meant
  readonly by: readonly Rejection[]
}

export interface PartsOut {
  readonly out: readonly PartOut[]
  /** The takes that are left, each by its name. Absent for an instrument, which plays each recording in a place of its own. */
  readonly left?: readonly string[]
}

const NOTHING: PartsOut = { out: [] }

/**
 * What was rejected of something that may be offered, by what finds that again.
 * `heard` is how many of its takes are played at most. A work is opened only
 * where a take of it was rejected.
 */
export async function partsOut(
  id: string,
  rejected: Rejected,
  { works, library }: Pick<ToolHost, 'works' | 'library'>,
  heard = Infinity,
): Promise<PartsOut> {
  const entry = isId(id) ? library?.get(id) : undefined
  if (entry?.type === 'instrument') return { out: recordingsOut(entry, rejected, library) }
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

/** All that rejected something that was made here: it by itself, or each of its takes, after which nothing of it is left. */
export async function allOut(
  its: Offered,
  rejected: Rejected,
  works: ToolHost['works'],
): Promise<readonly Rejection[]> {
  const own = rejected.all(its)
  if (own.length > 0) return own
  const { out, left } = await partsOut(its.id, rejected, { works })
  return left?.length === 0 ? out.flatMap(({ by }) => by.slice(0, 1)) : []
}

/** What keeps out something that was allowed by itself: it goes with something else that was rejected. */
export function keptOutAgain(unit: WhatIsOut, rejected: Rejected): readonly Rejection[] {
  const { what, id, digest, preset, within } = unit
  if (within !== undefined) return rejected.over(unit)
  if (what !== 'preset') return rejected.all({ id, digest })
  // One with an id of its own can be what another preset is with effects behind it.
  const its = catalogueEntries().find((each) => each.id === preset && each.instrument === id)
  return rejected.all(its ?? { id, preset, kind: 'sound' })
}

/** What of something that was rejected is offered all the same. What was allowed of it can have gone with something else since. */
export const leftIn = (
  { except = [] }: Pick<Rejection, 'except'>,
  rejected: Rejected,
): readonly WhatIsOut[] => except.filter((unit) => keptOutAgain(unit, rejected).length === 0)

/** The recordings of an instrument that are out for more than that they belong to one that is. */
const recordingsOut = (
  instrument: LibraryInstrument,
  rejected: Rejected,
  library: ToolHost['library'],
): readonly PartOut[] =>
  playedBy(instrument).flatMap((id) => {
    const entry = library?.get(id)
    const by = entry ? rejected.all(entry).filter(({ what }) => what !== 'instrument') : []
    return entry && by.length > 0 ? [{ its: { id, name: entry.name, entry }, by }] : []
  })
