// What was left out of a list since a person rejected it, and how many of it, told
// by the narrowest thing that each was left out by.

import { type LibraryEntry } from '../../library/types'
import { byAll, isEntry, type PartOut, type Rejected } from './rejected'
import { type Rejection } from './rejection'
import { type Offered } from './sound-names'

/** What something was left out by: what rejected it, or all that plays in it. By that it goes under its own name, and comes back alone. */
export interface OutBy extends Rejection {
  readonly through?: readonly PartOut[]
}

/**
 * What was left out of a list, by the narrowest that rejected it: how many each
 * time. What is wider and keeps out no more than was counted already has 0.
 */
export type LeftOut = ReadonlyMap<OutBy, number>

export const NONE_LEFT_OUT: LeftOut = new Map()

type Listed = (Offered | LibraryEntry) & { readonly name?: string }

function outThrough(thing: Listed, through: readonly PartOut[]): OutBy {
  const isTheirs = byAll(through).some(({ by }) => by === undefined)
  return {
    ...{ what: isEntry(thing) ? thing.type : 'sound', id: thing.id, name: thing.name ?? thing.id },
    ...{ why: '', when: '', through },
    ...(!isTheirs && { by: 'model' }),
  }
}

/** What was left out of a list, and how many of it, as a person counts them. */
export function leftOutOf(
  things: readonly Listed[],
  rejected: Pick<Rejected, 'all'> & Partial<Pick<Rejected, 'through'>>,
): LeftOut {
  const out = new Map<OutBy, Listed[]>()
  const wider = new Set<Rejection>()
  const ids = new Set(things.map(({ id }) => id))
  for (const thing of things) {
    const through = rejected.through?.(thing) ?? []
    if (through.length > 0) {
      // An instrument is none beside a recording that it plays, or that it was cut from.
      const isCounted =
        isEntry(thing) && through.some(({ its, recording = { its } }) => ids.has(recording.its.id))
      if (!isCounted) out.set(outThrough(thing, through), [thing])
      continue
    }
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
