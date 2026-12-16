// What may be offered again. Whoever allows one thing brings back that thing
// and no more: where something wider was rejected, that stays so, and what was
// allowed is an exception to it until one of the two is rejected again.

import { listed, nearestNames, plainName } from '../names'
import { quoted } from '../say'
import { type ToolLibrary } from './library'
import { saidWhole } from './memory-works'
import { compared, entriesNamed, likeness, namesIn } from './named'
import {
  foldersCalled,
  isHeardAs,
  isNumber,
  isPath,
  isWrong,
  type Known,
  meantBy,
  otherwiseNumbered,
  seriesCalled,
  seriesIn,
  type Thing,
  thingOf,
  type Wrong,
} from './named-units'
import {
  composed,
  isOfLibrary,
  isSame,
  ofWhat,
  pathOf,
  type Rejected,
  rejectedBy,
  type Unit,
} from './rejected'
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

/** The signs of a name. The sharp of a note is one, and what only divides its words is none. */
const signsIn = (name: string): string => name.replace(/[\p{L}\p{N}\s_.,'"()[\]\\/-]+/gu, '')

/** Whether a rejection is called this. A folder is meant by its whole path, and by the end of that. A series can stand by itself or after its folder. */
function isCalled(rejection: Rejection, asked: string): boolean {
  const { what, name, within = '', id } = rejection
  if (what === 'folder') {
    const end = compared(namesIn(asked))
    return end !== '' && compared(namesIn(handleOf(rejection))).endsWith(end)
  }
  if (what === 'series') {
    const { path, series } = seriesIn(asked)
    const lies = compared(namesIn(pathOf(within, id)))
    return name === series && lies.endsWith(compared(namesIn(path)))
  }
  const plain = plainName(asked)
  return plain === ''
    ? name === asked
    : plainName(name) === plain && signsIn(name) === signsIn(asked)
}

/** The rejections that are called this. Of the sounds in a library one that is written just so is meant, also where that was not rejected. */
function calledSo(
  name: string,
  rejections: readonly Rejection[],
  named: readonly Thing[],
): readonly Rejection[] {
  const all = rejections.filter((each) => isCalled(each, name))
  const own = [...named.flatMap(({ its }) => its.entry ?? []), ...all.filter(isOfLibrary)]
  const most = Math.max(...own.map((each) => likeness(each.name, name)))
  return all.filter((each) => !isOfLibrary(each) || likeness(each.name, name) === most)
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
    library && isOwn && !isHeard ? (await entriesNamed(library, name)).filter(isOut) : []
  const out = (
    alike.length > 0
      ? alike.map((entry) => thingOf({ id: entry.id, name: entry.name, entry }))
      : named
  ).filter(({ its }) => rejected.by(its.entry ?? its))

  // Whatever tells of a rejection says how it is lifted, and that is taken as it stands.
  const exact = rejections.filter((each) => composed(handleOf(each)) === composed(name))
  if (exact.length > 0) {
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

  const all = calledSo(name, rejections, named)
  const wide = all.filter(({ within }) => within !== undefined)
  // Something that was made here and what comes with the package are both meant by a name they share.
  const isShipped = out.length > 0 && !isOwn
  const narrow = onceEach([
    ...out.map((each) => allowedOf(each, rejected)),
    // The name can be that of something else as well, or a number.
    ...(isShipped ? [] : all.filter((each) => !wide.includes(each))).map((each) => ({
      unit: unitOf(each),
      its: ownOf(each, library),
    })),
  ]).map((each) => ({ ...each, called: wide }))
  // A sound that is called as the series beside it is comes back alone, as it is rejected alone.
  const series = isOwn ? [] : seriesCalled(name, known)
  const lying = series.length > 0 ? series : foldersCalled(name, known)
  const inOthers = lying.filter((unit) => rejected.over(unit).length > 0)
  const folders = [wide.map((each) => ({ unit: unitOf(each) })), inOthers.map((unit) => ({ unit }))]
  // The path of a folder means the folder, whatever in it is called the same.
  const inOrder = isPath(name) ? [...folders, narrow] : [narrow, ...folders]
  const found = inOrder.find((each) => each.length > 0)
  if (found && found.length > 1 && !isShipped) {
    const handles = found.map(({ unit }) => handleOf(unit))
    return {
      wrong: `${quoted(name)} is the name of ${handles.length} things that were rejected. Send the one that is meant: ${listed(handles, 'or')}.`,
    }
  }
  if (found) return { allowed: found }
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
