// What may be offered again. Whoever allows one thing brings back that thing
// and no more: where something wider was rejected, that stays so, and what was
// allowed is an exception to it until one of the two is rejected again.

import { type LibraryEntry, type LibraryInstrument } from '../../library/types'
import { listed, plainName } from '../names'
import { idAndName, quoted } from '../say'
import { playedBy, type ToolLibrary } from './library'
import { composed, JUST_SO, likenessTo } from './likeness'
import { copiesOf, hasGoneFrom, type Lying } from './lying'
import { digestHere, isOfOne } from './made-here'
import { saidWhole } from './memory-works'
import { entriesNamed } from './named'
import {
  isFew,
  isHeardAs,
  isNumber,
  isOfAll,
  isPath,
  isWrong,
  type Known,
  lyingCalled,
  meantBy,
  nameIn,
  nearestLying,
  otherwiseNumbered,
  type Thing,
  thingOf,
  thingsThere,
  type Wrong,
} from './named-units'
import { byAll, isOfLibrary, outByAlone, type Rejected, rejectedBy } from './rejected'
import { offeredAs } from './rejected-parts'
import { countsFor, eachOnce, isSame, type Rejection, type Unit, type WhatIsOut } from './rejection'
import { isOneText } from './roots'
import { handleOf } from './say-rejected'
import { type IsOut, type Meant, type Offered } from './sound-names'
import { type Works } from './works'

/** One thing that is offered again. */
export interface Allowed {
  readonly unit: WhatIsOut
  /** The sound that was named. Absent for all of a folder or a series, and for what is not here any more. */
  readonly its?: Meant
  /** The instrument that was named, where the preset that it comes with is what is offered again. */
  readonly named?: WhatIsOut
  /** What has the same name and is wider: the folder that is called as an instrument in it is. */
  readonly called?: readonly Rejection[]
  /** What of a library has the same name and is out as well: a file can be called as the id of what comes with the package. */
  readonly alike?: readonly Thing[]
}

/** What is called so and nothing keeps out, so that nothing is taken back. */
export interface Offering {
  readonly offered: readonly Allowed[]
  /** What was rejected of another one that has its name, and stays so. */
  readonly others?: readonly Rejection[]
}

/** What a name in `allow` comes to: what is offered again, or what was offered all the time. */
export type Lifting = { readonly allowed: readonly Allowed[] } | Offering

/** Each thing once: the first of those that are the same. */
const onceEach = (all: readonly Allowed[]): readonly Allowed[] =>
  all.filter(({ unit }, index) => index === all.findIndex((each) => isSame(each.unit, unit)))

/** What a rejection is of by its name, without what was said of it. */
function unitOf(rejection: WhatIsOut): WhatIsOut {
  const { what, id, name, within, folder, holds, ways, counts, elsewhere } = rejection
  const { preset, series, files, plays } = rejection
  return {
    ...{ what, id, name },
    ...(within !== undefined && { within }),
    ...(folder !== undefined && { folder }),
    ...(holds !== undefined && { holds }),
    ...(ways !== undefined && { ways }),
    ...(counts !== undefined && { counts }),
    ...(elsewhere !== undefined && { elsewhere }),
    ...(preset !== undefined && { preset }),
    ...(series !== undefined && { series }),
    ...(files !== undefined && { files }),
    ...(plays !== undefined && { plays }),
  }
}

/** Whether a rejection is of all that lies together somewhere, and not of one thing alone. */
const isWide = ({ within }: Rejection): boolean => within !== undefined

/**
 * What a name takes back of these. Of what was made here that is what has the
 * name in this folder, and no other one that had it: another folder has a sound
 * of its own under it, and so had one that was thrown away. Where nothing here
 * has it, all that had it is meant.
 */
async function lifted(
  rejections: readonly Rejection[],
  works: Pick<Works, 'open'>,
): Promise<{ readonly units: readonly WhatIsOut[]; readonly others: readonly Rejection[] }> {
  const known = await Promise.all(
    rejections.map(async (each) => ({ each, digest: await digestHere(each.id, works) })),
  )
  const isMeant = ({ each, digest }: (typeof known)[number]): boolean => isOfOne(each, { digest })
  return {
    units: known
      .filter(isMeant)
      .map(({ each, digest }) => ({ ...unitOf(each), ...(digest !== undefined && { digest }) })),
    others: known.flatMap((its) => (isMeant(its) ? [] : [its.each])),
  }
}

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
  return isAsItComes ? { unit: unitOf(found), its, named: alone } : { unit: alone, its }
}

/**
 * What was rejected whole and is called this, of the instruments that they heard.
 * Whoever took it away by that name has it back so.
 */
function instrumentsOf(
  name: string,
  heard: readonly Thing[],
  rejected: Rejected,
): readonly Rejection[] {
  const sureOf = likenessTo([name], JUST_SO)
  // What comes with the package is known by the letters and digits of its name.
  const isCalledSo = (each: Rejection): boolean =>
    [each.id, each.name].some(
      (its) => sureOf([its]) > 0 || (!isOfLibrary(each) && plainName(its) === plainName(name)),
    )
  return heard
    .flatMap(({ its }) => rejected.all(its.entry ?? its))
    .filter((each) => each.what === 'instrument' && isCalledSo(each))
}

/** What a name brings back, where that is one thing. */
function theOne(name: string, found: readonly Allowed[]): Lifting | Wrong {
  if (found.length === 1) return { allowed: found }
  const handles = [...new Set(found.map(({ unit }) => handleOf(unit)))]
  return {
    wrong: `${quoted(name)} is the name of ${found.length} things that were rejected. Send the one that is meant: ${listed(handles, 'or')}.`,
  }
}

/** Reads a name in `allow` against all that is rejected, with what the same call rejects. */
export async function lifting(
  asked: string,
  rejections: readonly Rejection[],
  known: Known,
  isFresh: (unit: Unit) => boolean,
): Promise<Lifting | Wrong> {
  const { library, works } = known.host
  const rejected = rejectedBy(rejections, library)
  const isOut: IsOut = (its) => rejected.by(its) !== undefined
  const name = await nameIn(asked, known)
  const isNumbered = isHeardAs(name, known.of)
  const there = isNumbered ? [] : await thingsThere(name, known)
  const things = there.length > 0 ? there : await meantBy(asked, known)
  const named = isWrong(things) ? [] : things
  const isOwn = named.some(({ its }) => its.entry)
  const isHeard = isNumbered || there.length > 0
  // Of two sounds with one name the one that was rejected is meant, also where the other comes with
  // the package, or where the name is a number that no trial has. What they heard is known.
  const isOwns = isOwn || !(isPath(name) || isFew(name))
  const inLibrary =
    library && isOwns && !isHeard ? (await entriesNamed(library, name, JUST_SO)).filter(isOut) : []
  const alike = inLibrary.map((entry) => thingOf({ id: entry.id, name: entry.name, entry }))
  const out = [...alike, ...named.filter(({ its }) => rejected.by(its.entry ?? its))]
  // Something can be on offer without some of what plays in it, and has that to get back.
  const shelf: Shelf = { library, entries: known.entries }
  const isPartly = ({ its }: Thing): boolean => tookAlong(its, rejected, shelf).length > 0
  const back = out.length > 0 ? out : named.filter(isPartly)

  // Whatever tells of a rejection says how it is lifted, and that is taken as it stands. What a part
  // is called there says before it what is meant, which can be the name of what it plays as well.
  const isPart = out.some((each) => each.there?.part !== undefined)
  const instruments = there.length > 0 ? instrumentsOf(name, out, rejected) : []
  const isExact = (each: Rejection): boolean =>
    instruments.includes(each) || (!isPart && composed(handleOf(each)) === composed(name))
  // The very one that they heard is known as well, also where another one has its name by now.
  // And whoever rejects all of an instrument in the same call keeps what they heard of it so.
  const isHeardOne = (each: Rejection): boolean =>
    there.length > 0 && (isFresh(each) || out.some(({ alone }) => isSame(each, alone)))
  const exact = rejections.filter((each) => isExact(each) && !isHeardOne(each))
  if (exact.some((each) => !isWide(each))) {
    const { units, others } = await lifted(exact, works)
    const also = (there.length > 0 ? [] : out).filter(
      ({ its, alone }) => !its.entry && !units.some((unit) => isSame(unit, alone)),
    )
    // An instrument is allowed with what it plays now, as it is by its name.
    const its = units.map((unit) => {
      const now = named.find(({ alone }) => isSame(unit, alone))
      return { unit: now?.alone ?? unit, its: now?.its, alike }
    })
    const allowed = [...its, ...also.map((each) => allowedOf(each, rejected))]
    return allowed.length > 0 ? { allowed } : { offered: named.map(asOffered), others }
  }
  if (isHeard && back.length > 0) {
    const found = back.map((each) => allowedOf(each, rejected))
    return isOfAll(back, known.of) ? { allowed: found } : theOne(name, found)
  }
  const elsewhere = (): Promise<Lifting | Wrong> =>
    lifting(asked, rejections, { ...known, of: undefined, heard: undefined }, isFresh)
  if (isHeard) {
    // By this name something else can have been rejected, where nobody said what they heard.
    const lifts = isNumbered ? undefined : await elsewhere()
    return lifts && 'allowed' in lifts ? lifts : { offered: named.map(asOffered) }
  }

  const lying = lyingCalled(name, known, things, rejections.filter(isWide))
  const wide = rejections.filter((each) => lying.some((unit) => isSame(each, unit)))
  // A sound that is called as the series beside it is comes back alone, as it is rejected alone.
  const inOthers = lying.filter(
    (unit) => (unit.what === 'folder' || !isOwn) && rejected.over(unit).length > 0,
  )
  // Two words can be on one folder: that of a copy leads there once the copy is gone.
  const together = onceEach(
    (wide.length > 0 ? wide.map(unitOf) : inOthers).map((unit) => ({ unit })),
  )
  // The path of a folder means the folder, whatever else is written like it. A series that is goes
  // by the same path, so that is lifted where nothing keeps the folder out.
  const isFolder = isPath(name) && lying[0]?.what === 'folder'
  if (isFolder && together.length > 0) return theOne(name, together)
  if (exact.length > 0) return { allowed: exact.map((each) => ({ unit: unitOf(each) })) }
  if (isFolder) return { offered: lying.map((unit) => ({ unit })) }

  // Something that was made here and what comes with the package are both meant by a name they share.
  const isShipped = out.length > 0 && !isOwn && alike.length === 0
  // The name can be that of something else as well, or a number.
  const { units, others } = await lifted(isShipped ? [] : calledSo(name, rejections, named), works)
  const narrow = onceEach([
    ...back.map((each) => allowedOf(each, rejected)),
    ...units.map((unit) => ({ unit, its: ownOf(unit, library) })),
  ]).map((each) => ({ ...each, called: wide }))
  // Answers write a series with its path, and the end of one means what the whole of it does.
  const inOrder: readonly (readonly Allowed[])[] = isPath(name)
    ? [together, narrow]
    : [narrow, together]
  const found = inOrder.find((each) => each.length > 0)
  if (found) return isShipped ? { allowed: found } : theOne(name, found)
  if (!isWrong(things) || others.length > 0) return { offered: named.map(asOffered), others }
  if (lying.length > 0) return { offered: lying.map((unit) => ({ unit })) }
  if (isNumber(name) || name === '') return things
  // What has this name there cannot be rejected, and a sound can be called so all the same.
  if (things.isThere) return elsewhere()
  return otherwiseNumbered(name, known.of) ?? neverRejected(name, rejections, known, isOut)
}

const asOffered = ({ its, alone }: Thing): Allowed => ({ unit: alone, its })

/** What a library has now of something that was rejected. */
function ownOf({ id }: WhatIsOut, library: ToolLibrary | undefined): Meant | undefined {
  const entry = library?.get(id)
  return entry && { id, name: entry.name, entry }
}

function neverRejected(
  asked: string,
  rejections: readonly Rejection[],
  known: Known,
  isOut: IsOut,
): Wrong {
  if (rejections.length === 0) {
    return { wrong: `Nothing is rejected, and ${quoted(asked)} is the name of no sound.` }
  }
  // What went with a folder, a series or an instrument is allowed by its own name, and nobody was told that.
  const out = known.entries
    .filter(isOut)
    .map((entry) => thingOf({ id: entry.id, name: entry.name, entry }).alone)
    .filter((unit) => !rejections.some((each) => isSame(each, unit)))
  const like: readonly WhatIsOut[] = nearestLying(asked, [...rejections, ...out], known)
  // Where nothing is much like it, what was rejected says more than any one sound that went with that.
  const units = like.length > 0 ? like : nearestLying(asked, rejections, known, true)
  const near = units.map((unit) => (isOfLibrary(unit) ? idAndName(unit) : handleOf(unit)))
  return {
    wrong: saidWhole({ wrong: `${quoted(asked)} is the name of nothing that was rejected.`, near }),
  }
}

/** All that there is in a library. */
interface Shelf {
  readonly library: ToolLibrary | undefined
  readonly entries: readonly LibraryEntry[]
}

/**
 * Whether something was said of a part of an instrument alone, which stays out
 * of it: of one recording, or of a series that has nothing in it but some of its
 * recordings.
 */
function isOfPart(
  rejection: Rejection,
  instrument: LibraryInstrument,
  { library, entries }: Shelf,
): boolean {
  if (rejection.what !== 'series') return rejection.what === 'sound'
  const alone = outByAlone([unitOf(rejection)], library)
  const played = playedBy(instrument)
  return (
    alone.through(instrument).length === 0 &&
    entries.every((entry) => played.includes(entry.id) || alone.anywhere(entry).length === 0)
  )
}

/** What took a part of something along that is offered itself, with more than that. */
function tookAlong(its: Offered, rejected: Rejected, shelf: Shelf): readonly Rejection[] {
  const all = byAll(rejected.partsOut(its))
  const entry = shelf.library?.get(its.id)
  return entry?.type === 'instrument' ? all.filter((each) => !isOfPart(each, entry, shelf)) : all
}

/** The same of something that was allowed by itself. */
export const tookPartOf = (
  unit: WhatIsOut,
  rejected: Rejected,
  shelf: Shelf,
): readonly Rejection[] =>
  unit.within === undefined ? tookAlong(offeredAs(unit), rejected, shelf) : []

/** Whether something was left out by what was rejected until now, or a part of it. */
export const isLeftOut = (
  { unit, its }: Allowed,
  rejections: readonly Rejection[],
  rejected: Rejected,
  shelf: Shelf,
): boolean =>
  its
    ? rejected.by(its.entry ?? its) !== undefined || tookAlong(its, rejected, shelf).length > 0
    : rejections.some((each) => countsFor(each, unit)) || rejected.over(unit).length > 0

/** What is wider than something that was allowed, and would keep it out. */
function widerThan({ unit, its }: Allowed, rejected: Rejected): readonly Rejection[] {
  if (unit.within !== undefined) return rejected.over(unit)
  // What is not here goes by its name, as a variation of a sound of another folder does.
  const all = rejected.anywhere(its?.entry ?? its ?? { id: unit.id })
  // An instrument of the package is wider than each of its presets.
  return all.filter((each) => !(unit.what === 'instrument' && each.what === 'preset'))
}

/** A rejection that no more leaves in what is rejected by itself now. */
function closed(rejection: Rejection, isRejected: (unit: Unit) => boolean): Rejection {
  const { except = [], twins = [], ...its } = rejection
  const [left, others] = [except, twins].map((all) => all.filter((unit) => !isRejected(unit)))
  if (left.length + others.length === except.length + twins.length) return rejection
  return {
    ...its,
    ...(left.length > 0 && { except: left }),
    ...(others.length > 0 && { twins: others }),
  }
}

/** A rejection that leaves some more in: what is a part of it, or another one with the same in it. */
function leaving(
  rejection: Rejection,
  units: readonly WhatIsOut[],
  as: 'except' | 'twins' = 'except',
): Rejection {
  if (units.length === 0) return rejection
  // One thing can be allowed by two of its names.
  return { ...rejection, [as]: eachOnce([...(rejection[as] ?? []), ...units]) }
}

/** Answers with the copies of a rejected folder that lie in one which they allowed, or are that. */
export type CopiesOf = (unit: WhatIsOut, rejection: Rejection) => readonly WhatIsOut[]

export const copiesIn =
  (lying: () => Lying | undefined): CopiesOf =>
  (unit, rejection) => {
    const isWide = unit.within !== undefined && rejection.within !== undefined
    const there = isWide ? lying() : undefined
    return there ? copiesOf(unit, rejection, there) : []
  }

/**
 * The same for something that is rejected after they allowed that. What is called
 * as it is and has gone from where it lay is no copy of it: it was moved, and is
 * this very one. The later word counts.
 */
export const olderCopiesIn =
  (lying: () => Lying | undefined): CopiesOf =>
  (unit, rejection) =>
    copiesIn(lying)(unit, rejection).filter((copy) => {
      const there = isOneText(copy.name, rejection.name) ? lying() : undefined
      return !there || !hasGoneFrom(copy, there)
    })

/**
 * A rejection beside each copy of it that they allowed somewhere else. It is
 * known by what lies in it once it is not there any more, and that leads to the
 * one that they allowed as well.
 */
export function besideCopies(
  rejection: Rejection,
  allowed: readonly WhatIsOut[],
  copiesFor: CopiesOf,
): Rejection {
  const { twins = [] } = rejection
  const copies = allowed.flatMap((unit) => copiesFor(unit, rejection))
  const more = copies.filter((unit) => !twins.some((each) => isSame(each, unit)))
  return leaving(rejection, more, 'twins')
}

/**
 * The whole of a folder, once something was said of the part of it that is known
 * to be somewhere. `now` is what stays rejected of that part, and is absent where
 * all of it was allowed. The rest stays as it was said.
 */
export function wholeWith(
  whole: Rejection,
  part: Rejection,
  now: Rejection | undefined,
): Rejection {
  if (!now) return leaving(whole, [unitOf(part)])
  const more = (as: 'except' | 'twins'): readonly WhatIsOut[] =>
    (now[as] ?? []).filter((unit) => !(part[as] ?? []).some((each) => isSame(each, unit)))
  return leaving(leaving(whole, more('except')), more('twins'), 'twins')
}

/** What is so once some things are allowed. */
export interface Allowing {
  /** What stays rejected. */
  readonly all: readonly Rejection[]
  /** Those of them that each is an exception to. */
  readonly over: ReadonlyMap<Allowed, readonly Rejection[]>
  /** What was on offer all the time, and is kept from now on beside one that is a copy of it. */
  readonly beside: readonly Allowed[]
}

/**
 * Takes away what was allowed, and leaves it in where something wider would keep
 * it out. `offered` is what they allowed that nothing keeps out.
 */
export function allowing(
  { allowed, offered }: Readonly<Record<'allowed' | 'offered', readonly Allowed[]>>,
  rejections: readonly Rejection[],
  shelf: Shelf,
  copiesFor: CopiesOf,
): Allowing {
  const left = rejections.filter((each) => !allowed.some(({ unit }) => countsFor(each, unit)))
  const isRejected = (unit: Unit): boolean => left.some((each) => isSame(each, unit))
  // A folder that is rejected again is no exception, and what is wider keeps out all in it once more.
  const still = left.map((each) => closed(each, isRejected))
  /** Leaves each of them in what keeps it out, and tells by its number which that is. */
  function leftIn(before: readonly Rejection[], outBy: typeof widerThan) {
    const rejected = rejectedBy(before, shelf.library)
    const found = allowed.map((each) => ({ unit: each.unit, by: outBy(each, rejected) }))
    return {
      all: before.map((each) =>
        leaving(
          each,
          found.flatMap(({ unit, by }) => (by.includes(each) ? [unit] : [])),
        ),
      ),
      numbers: found.map(({ by }) => by.map((each) => before.indexOf(each))),
    }
  }
  const wider = leftIn(still, widerThan)
  // Something can still be out then, with all that plays in it, or a part of that.
  const { all: around, numbers } = leftIn(wider.all, ({ its }, rejected) => {
    if (!its) return []
    const through = byAll(rejected.through(its.entry ?? its))
    return through.length > 0 ? through : tookAlong(its, rejected, shelf)
  })
  const beside = (each: Rejection, theirs: readonly Allowed[]): Rejection =>
    besideCopies(
      each,
      theirs.map(({ unit }) => unit),
      copiesFor,
    )
  const all = around.map((each) => beside(each, [...allowed, ...offered]))
  const over = allowed.map(
    (each, at) =>
      [each, [...wider.numbers[at], ...numbers[at]].map((number) => all[number])] as const,
  )
  return {
    ...{ all, over: new Map(over) },
    beside: offered.filter((its) => around.some((each) => beside(each, [its]) !== each)),
  }
}
