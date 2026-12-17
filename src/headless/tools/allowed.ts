// What may be offered again. Whoever allows one thing brings back that thing
// and no more: where something wider was rejected, that stays so, and what was
// allowed is an exception to it until one of the two is rejected again.

import { listed, nearestNames } from '../names'
import { quoted } from '../say'
import { type ToolLibrary } from './library'
import { composed, JUST_SO, likenessTo } from './likeness'
import { saidWhole } from './memory-works'
import { entriesNamed } from './named'
import {
  isHeardAs,
  isNumber,
  isPath,
  isWrong,
  type Known,
  lyingCalled,
  meantBy,
  otherwiseNumbered,
  type Thing,
  thingOf,
  type Wrong,
} from './named-units'
import { isOfLibrary, isSame, ofWhat, type Rejected, rejectedBy, type Unit } from './rejected'
import { type Rejection, type WhatIsOut } from './rejections'
import { handleOf } from './say-rejected'
import { type IsOut, type Meant, withoutItsName } from './sound-names'

/** One thing that is offered again. */
export interface Allowed {
  readonly unit: WhatIsOut
  /** The sound that was named. Absent for all of a folder or a series, and for what is not here any more. */
  readonly its?: Meant
  /** What has the same name and is wider: the folder that is called as an instrument in it is. */
  readonly called?: readonly Rejection[]
}

/** What a name in `allow` comes to: what is offered again, or what is called so and nothing keeps out. */
export type Lifting =
  { readonly allowed: readonly Allowed[] } | { readonly offered: readonly Allowed[] }

/** Each thing once: the first of those that are the same. */
const onceEach = (all: readonly Allowed[]): readonly Allowed[] =>
  all.filter(({ unit }, index) => index === all.findIndex((each) => isSame(each.unit, unit)))

/** What a rejection is of, without what was said of it. */
function unitOf(rejection: WhatIsOut): WhatIsOut {
  const { what, id, name, within, folder, holds, preset, series, plays } = rejection
  return {
    ...{ what, id, name },
    ...(within !== undefined && { within }),
    ...(folder !== undefined && { folder }),
    ...(holds !== undefined && { holds }),
    ...(preset !== undefined && { preset }),
    ...(series !== undefined && { series }),
    ...(plays !== undefined && { plays }),
  }
}

/** Whether a rejection is of all that lies together somewhere, and not of one thing alone. */
const isWide = ({ within }: Rejection): boolean => within !== undefined

/** The rejections of one thing that is called this. Of the sounds in a library one that is written just so is meant, also where that was not rejected. */
function calledSo(
  name: string,
  rejections: readonly Rejection[],
  named: readonly Thing[],
): readonly Rejection[] {
  const isCalled = likenessTo([name], JUST_SO)
  const sureOf = (each: { readonly name: string }): number => isCalled([each.name])
  const all = rejections.filter((each) => !isWide(each) && sureOf(each) > 0)
  const own = [...named.flatMap(({ its }) => its.entry ?? []), ...all.filter(isOfLibrary)]
  const most = Math.max(...own.map(sureOf))
  return all.filter((each) => !isOfLibrary(each) || sureOf(each) === most)
}

/** What of a sound is allowed: itself, or the preset that an instrument is as it comes, where that was rejected and not the instrument. */
function allowedOf({ its, alone }: Thing, rejected: Rejected): Allowed {
  const all = rejected.all(its.entry ?? its)
  const [found] = all
  const isAsItComes =
    alone.what === 'instrument' &&
    found?.what === 'preset' &&
    !all.some((each) => isSame(each, alone))
  return { unit: isAsItComes ? unitOf(found) : alone, its }
}

/** What a name brings back, where that is one thing. */
function theOne(name: string, found: readonly Allowed[]): Lifting | Wrong {
  if (found.length === 1) return { allowed: found }
  const handles = [...new Set(found.map(({ unit }) => handleOf(unit)))]
  return {
    wrong: `${quoted(name)} is the name of ${found.length} things that were rejected. Send the one that is meant: ${listed(handles, 'or')}.`,
  }
}

/** Reads a name in `allow` against all that is rejected. */
export async function lifting(
  asked: string,
  rejections: readonly Rejection[],
  known: Known,
): Promise<Lifting | Wrong> {
  const { library } = known.host
  const rejected = rejectedBy(rejections, library)
  const isOut: IsOut = (its) => rejected.by(its) !== undefined
  const name = await withoutItsName(asked)
  const things = await meantBy(asked, known)
  const named = isWrong(things) ? [] : things
  const isOwn = named.some(({ its }) => its.entry)
  const isHeard = isHeardAs(name, known.of)
  // Of two sounds with one name the one that was rejected is meant. A number is of one sound.
  const alike =
    library && isOwn && !isHeard ? (await entriesNamed(library, name, JUST_SO)).filter(isOut) : []
  const out = (
    alike.length > 0
      ? alike.map((entry) => thingOf({ id: entry.id, name: entry.name, entry }))
      : named
  ).filter(({ its }) => rejected.by(its.entry ?? its))

  // Whatever tells of a rejection says how it is lifted, and that is taken as it stands.
  const exact = rejections.filter((each) => composed(handleOf(each)) === composed(name))
  if (exact.some((each) => !isWide(each))) {
    const also = out.filter(
      ({ its, alone }) => !its.entry && !exact.some((each) => isSame(each, alone)),
    )
    // An instrument is allowed with what it plays now, as it is by its name.
    const its = exact.map((each) => {
      const now = named.find(({ alone }) => isSame(each, alone))
      return { unit: now?.alone ?? unitOf(each), its: now?.its }
    })
    return { allowed: [...its, ...also.map((each) => allowedOf(each, rejected))] }
  }
  if (isHeard) {
    return out.length > 0
      ? { allowed: out.map((each) => allowedOf(each, rejected)) }
      : { offered: named.map(asOffered) }
  }

  const lying = lyingCalled(name, known, rejections.filter(isWide))
  const wide = rejections.filter((each) => lying.some((unit) => isSame(each, unit)))
  // A sound that is called as the series beside it is comes back alone, as it is rejected alone.
  const inOthers = lying.filter(
    (unit) => (unit.what === 'folder' || !isOwn) && rejected.over(unit).length > 0,
  )
  const together = (wide.length > 0 ? wide.map(unitOf) : inOthers).map((unit) => ({ unit }))
  // The path of a folder means the folder, whatever else is written like it. A series that is goes
  // by the same path, so that is lifted where nothing keeps the folder out.
  const isFolder = isPath(name) && lying[0]?.what === 'folder'
  if (isFolder && together.length > 0) return theOne(name, together)
  if (exact.length > 0) return { allowed: exact.map((each) => ({ unit: unitOf(each) })) }
  if (isFolder) return { offered: lying.map((unit) => ({ unit })) }

  // Something that was made here and what comes with the package are both meant by a name they share.
  const isShipped = out.length > 0 && !isOwn
  const narrow = onceEach([
    ...out.map((each) => allowedOf(each, rejected)),
    // The name can be that of something else as well, or a number.
    ...(isShipped ? [] : calledSo(name, rejections, named)).map((each) => ({
      unit: unitOf(each),
      its: ownOf(each, library),
    })),
  ]).map((each) => ({ ...each, called: wide }))
  // Answers write a series with its path, and the end of one means what the whole of it does.
  const inOrder: readonly (readonly Allowed[])[] = isPath(name)
    ? [together, narrow]
    : [narrow, together]
  const found = inOrder.find((each) => each.length > 0)
  if (found) return isShipped ? { allowed: found } : theOne(name, found)
  if (!isWrong(things)) return { offered: things.map(asOffered) }
  if (lying.length > 0) return { offered: lying.map((unit) => ({ unit })) }
  return isNumber(name) || name === ''
    ? things
    : (otherwiseNumbered(name, known.of) ?? neverRejected(name, rejections))
}

const asOffered = ({ its, alone }: Thing): Allowed => ({ unit: alone, its })

/** What a library has now of something that was rejected. */
function ownOf({ id }: Rejection, library: ToolLibrary | undefined): Meant | undefined {
  const entry = library?.get(id)
  return entry && { id, name: entry.name, entry }
}

function neverRejected(asked: string, rejections: readonly Rejection[]): Wrong {
  if (rejections.length === 0) {
    return { wrong: `Nothing is rejected, and ${quoted(asked)} is the name of no sound.` }
  }
  const handles = new Map(rejections.map((each) => [each.name, handleOf(each)]))
  const near = nearestNames(asked, handles.keys(), 3, true).map((name) => handles.get(name) ?? '')
  return {
    wrong: saidWhole({ wrong: `${quoted(asked)} is the name of nothing that was rejected.`, near }),
  }
}

/** Whether something was left out by what was rejected until now. */
export const isLeftOut = (
  { unit, its }: Allowed,
  rejections: readonly Rejection[],
  rejected: Rejected,
): boolean =>
  its
    ? rejected.by(its.entry ?? its) !== undefined
    : rejections.some((each) => isSame(each, unit)) || rejected.over(unit).length > 0

/** What is wider than something that was allowed, and would keep it out. */
function widerThan({ unit, its }: Allowed, rejected: Rejected): readonly Rejection[] {
  if (unit.within !== undefined) return rejected.over(unit)
  const all = its ? rejected.anywhere(its.entry ?? its) : []
  // An instrument of the package is wider than each of its presets.
  return all.filter((each) => !(unit.what === 'instrument' && each.what === 'preset'))
}

/** A rejection that no more leaves in what is rejected by itself now. */
function closed(rejection: Rejection, isRejected: (unit: Unit) => boolean): Rejection {
  const { except = [], ...its } = rejection
  const left = except.filter((unit) => !isRejected(unit))
  if (left.length === except.length) return rejection
  return { ...its, ...(left.length > 0 && { except: left }) }
}

/** A rejection that leaves some more in. */
function leaving(rejection: Rejection, units: readonly WhatIsOut[]): Rejection {
  if (units.length === 0) return rejection
  // One thing can be allowed by two of its names.
  const all = [...(rejection.except ?? []), ...units]
  return { ...rejection, except: [...new Map(all.map((unit) => [ofWhat(unit), unit])).values()] }
}

/** What is so once some things are allowed. */
export interface Allowing {
  /** What stays rejected. */
  readonly all: readonly Rejection[]
  /** Those of them that each is an exception to. */
  readonly over: ReadonlyMap<Allowed, readonly Rejection[]>
}

/** Takes away what was allowed, and leaves it in where something wider would keep it out. */
export function allowing(
  allowed: readonly Allowed[],
  rejections: readonly Rejection[],
  library: ToolLibrary | undefined,
): Allowing {
  const left = rejections.filter((each) => !allowed.some(({ unit }) => isSame(each, unit)))
  const isRejected = (unit: Unit): boolean => left.some((each) => isSame(each, unit))
  // A folder that is rejected again is no exception, and what is wider keeps out all in it once more.
  const still = left.map((each) => closed(each, isRejected))
  const rejected = rejectedBy(still, library)
  const wider = new Map(allowed.map((each) => [each, widerThan(each, rejected)]))
  const all = still.map((each) =>
    leaving(
      each,
      [...wider].flatMap(([{ unit }, its]) => (its.includes(each) ? [unit] : [])),
    ),
  )
  const over = [...wider].map(
    ([its, before]) => [its, before.map((each) => all[still.indexOf(each)])] as const,
  )
  return { all, over: new Map(over) }
}
