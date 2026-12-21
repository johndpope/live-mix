// What leads to where a folder of a library lies by now that something was
// rejected or allowed in. It is kept by the path that it had then, and all of
// that can change: a folder is moved into another one, it gets another name, it
// is taken out and named again, or another one is named in its place. So it is
// known by some of the sounds that lie in it as well, with the way that each has
// in it. A sound can be in two folders, and what lay in another one while this one
// was in its place says nothing of where it went. That is kept too, and only what
// has come somewhere since leads there.

import { type ToolLibrary } from './library'
import { type Lying } from './lying'
import { upFrom } from './named'
import { lazily } from './rejected'
import { type Rejection, type WhatIsOut, wholePath } from './rejection'
import { folderAt, isOneText, isUnder, nameOfFolder, pathOf, type Roots } from './roots'

/** Whether these are more than half of all. */
export const isMost = (count: number, all: number): boolean => 2 * count > all

/** Whether they are all but one in ten. */
export const isNearly = (count: number, all: number): boolean => all > 0 && 10 * count >= 9 * all

/** Whether what lies in a folder can be of something that is at a path. A series lies right in its folder, and nowhere in it. */
export const isOfThat = ({ what }: WhatIsOut, folder: string, path: string): boolean =>
  what === 'series' ? isOneText(folder, path) : isUnder(folder, path)

/** One of those that a folder is known by. */
interface Held {
  /** The way that it had in it. Absent where that was not kept. */
  readonly way: string | undefined
  /** For how many of all that lay in it it stands. */
  readonly stands: number
  /** The folders that it lies in now. */
  readonly at: readonly string[]
  /** Those of them that it has come to since. */
  readonly newAt: readonly string[]
  /** Whether it was thrown away. That says nothing of where the rest is. */
  readonly isGone: boolean
}

/** How many of all that lay in a folder these are, as far as some of them can say that. */
const standing = (some: readonly Pick<Held, 'stands'>[]): number =>
  some.reduce((sum, { stands }) => sum + stands, 0)

/** A folder that something can be by now. */
export interface Place {
  readonly path: string
  /** The way from it to that path, where the one that was named to the library lies in it. Empty where that is all of it. */
  readonly inner: string
}

/** Such a folder, and what speaks for it. */
export interface Lead extends Place {
  /** How many of all that lay in it have come there at the way that they had in it. */
  readonly justSo: number
  /** How many of them have come there at all. Where it is called otherwise, without those that lie apart there from what they lay together with. */
  readonly count: number
  /** How many lay in it, or in the folder in it that this can be. */
  readonly had: number
  /** How many of those have come there. */
  readonly own: number
  /** How many steps at the end of the path it had before. With one of them it is called as it was. */
  readonly end: number
}

/** What is known of a library, for whoever asks where something in it lies by now. */
export interface Asked {
  readonly library: ToolLibrary
  readonly roots: Roots
  /** Whether the library knows what is at a path. */
  readonly isLooked: (path: string) => boolean
  /** What lies in all folders. That takes a while to find out, so it is asked for only where something is not where it was. */
  readonly lying: () => Promise<Lying>
}

/** What there is to go by for one thing in a folder. */
export interface Trail {
  readonly unit: WhatIsOut
  /** The whole path that it was kept by. */
  readonly itself: string
  /** How many lay in it, without what they allowed since. */
  readonly held: number
  /**
   * Whether it is there still, or nothing says that it is anywhere else. As long as
   * something of it is there it is, whatever was taken out of it.
   */
  readonly isThere: boolean
  /** Those that it is known by which lie in a folder now. */
  readonly knownAt: (path: string) => readonly Held[]
  /** How many of all that lay in it lie there. */
  readonly countAt: (path: string) => number
  /** Where it is by the library, which can know the folder again that it was in. */
  readonly followed: Lead | undefined
  /** Its path, where that is one of these two. */
  readonly sure: string | undefined
  /** Where else it can be, the likeliest first. */
  readonly leads: () => readonly Lead[]
  /** Where nearly all of it lay as well while it was in its place. Each of these is a copy, and stands in for it at the most. */
  readonly standIns: () => readonly Lead[]
}

/** How many steps a path has. */
export const stepsIn = (path: string): number => (path === '' ? 0 : path.split(/[\\/]/).length)

/** Whether a folder is called as it was before. The name of one in it alone does not say that. */
export const isCalledAs = ({ end, inner }: Pick<Lead, 'end' | 'inner'>): boolean =>
  end > stepsIn(inner)

/** How many of the last steps of two paths are the same. */
export function sameEnd(path: string, other: string): number {
  const [its, others] = [path, other].map((each) => each.split(/[\\/]/).reverse())
  const differs = its.findIndex((step, at) => !isOneText(step, others.at(at) ?? ''))
  return differs < 0 ? its.length : differs
}

/**
 * The copy of a folder that a sound of it is in which lies somewhere else: the
 * folder from which it has the same way. Where it lies otherwise that is the one that it lies in.
 */
export function copyAt(at: string, way = ''): string {
  if (sameEnd(at, way) < stepsIn(way)) return at
  const over = Array.from({ length: stepsIn(way) }).reduce<string>((path) => upFrom(path), at)
  return over === '' ? at : over
}

/**
 * A folder that is called as one on the way in another, with that way, and each
 * over it for as long as they are called alike. The outermost one, `over`, was
 * named to the library by itself and can have any name.
 */
function alike(path: string, inner: string, over: string): readonly Place[] {
  if (inner === '' || isOneText(path, over)) return [{ path, inner }]
  return isOneText(nameOfFolder(path), nameOfFolder(inner))
    ? [{ path, inner }, ...alike(upFrom(path), upFrom(inner), over)]
    : []
}

/** A folder, and each that it lies in, up to one of them. */
const waysUp = (path: string, over: string): readonly string[] =>
  isOneText(path, over) ? [path] : [path, ...waysUp(upFrom(path), over)]

/** The outermost folder over one that is named to the library: nothing is known of what lies around that. */
const outermost = (path: string, roots: Roots): string =>
  [...roots.values()]
    .filter((each) => isUnder(path, each))
    .sort((one, other) => one.length - other.length)
    .at(0) ?? path

/** What was kept of some of its sounds, and where each of them is by now. `isOther` says of a folder that it is another one with the same sounds. */
function heldOf(
  { holds = [], ways = [], counts = [], elsewhere = [] }: WhatIsOut,
  { library, roots }: Pick<Asked, 'library' | 'roots'>,
  isOther: (path: string) => boolean,
): readonly (Held & { readonly id: string })[] {
  return holds.map((id, index) => {
    const way = ways.at(index)
    const isCopy = (path: string): boolean => {
      const copy = elsewhere.length > 0 ? copyAt(path, way) : ''
      return elsewhere.some((each) => isOneText(each, copy))
    }
    const places = library.get(id)?.places ?? []
    const [here, gone] = [false, true].map((isAway) =>
      places.filter(({ away = false }) => away === isAway).map((place) => folderAt(roots, place)),
    )
    // What lies in another one is not thrown away here, whatever was.
    const at = here.filter((path) => !isOther(path))
    const newAt = at.filter((path) => !isCopy(path))
    const isGone =
      newAt.length === 0 && at.length === here.length && gone.some((path) => !isCopy(path))
    return { id, way, stands: counts.at(index) ?? 1, at, newAt, isGone }
  })
}

/**
 * The trail of a thing without some of those that it was known by, which they
 * allowed since. What lies in another one with the same sounds says nothing of it.
 */
export function trailOf(
  unit: WhatIsOut & Pick<Rejection, 'part'>,
  asked: Pick<Asked, 'library' | 'roots'>,
  allowed: ReadonlySet<string> = new Set(),
  others: readonly Pick<Trail, 'unit' | 'sure'>[] = [],
): Trail {
  const { roots } = asked
  const { id, folder = '', elsewhere = [], part } = unit
  const isInOther = (path: string): boolean =>
    others.some(({ unit: other, sure }) => sure !== undefined && isOfThat(other, path, sure))
  const all = heldOf(unit, asked, isInOther).filter((each) => !allowed.has(each.id))
  const knownAt = (path: string): readonly Held[] =>
    all.filter(({ at }) => at.some((each) => isOfThat(unit, each, path)))
  const countAt = (path: string): number => standing(knownAt(path))
  const itself = wholePath(unit)

  /** How many of all that lay in it would lie in a folder in it, and how many of those that were not thrown away. */
  const hadIn = (inner: string): number =>
    standing(all.filter(({ way = '' }) => isUnder(way, inner)))
  const leftIn = (inner: string): number =>
    standing(all.filter(({ way = '', isGone }) => !isGone && isUnder(way, inner)))
  const come = all.filter(({ newAt }) => newAt.length > 0)
  const comeTo = (path: string, inner = ''): readonly Held[] =>
    come.filter(
      ({ way = '', newAt }) =>
        isUnder(way, inner) && newAt.some((each) => isOfThat(unit, each, path)),
    )
  /**
   * How many of some that have come to a folder lie there with most of those that lay together with
   * them: it keeps them together, whatever it and those in it are called. Where it was not kept how
   * they lay nobody can say that of any.
   */
  function togetherIn(some: readonly Held[], path: string): number {
    const lay = (each: Held): Held | string => each.way ?? each
    const most = [...new Set(some.map(lay))].map((one) => {
      const its = some.filter((each) => lay(each) === one)
      const at = its.flatMap(({ newAt }) => newAt.filter((each) => isOfThat(unit, each, path)))
      return Math.max(...at.map((to) => standing(its.filter(({ newAt }) => newAt.includes(to)))))
    })
    return most.reduce((sum, each) => sum + each, 0)
  }

  /** Where the folder would be, or one in it, for one of them that has kept its way in it. */
  const soFor = ({ way, newAt }: Held): readonly Place[] =>
    way === undefined ? [] : newAt.flatMap((each) => alike(each, way, outermost(each, roots)))
  /** Each folder around one of them, which it can be under any name. */
  const around = ({ newAt }: Held): readonly Place[] =>
    newAt
      .flatMap((each) => waysUp(each, outermost(each, roots)))
      .map((path) => ({ path, inner: '' }))
  // It is where most of it is, or half where that is called as it was. So is a folder in it. Under
  // another name it has half of all that it had as well: a few can be what somebody picked out before
  // the rest was thrown away.
  function isEnough(lead: Lead): boolean {
    const { own, had, end } = lead
    const left = leftIn(lead.inner)
    return (
      (isMost(own, left) || (end > 0 && 2 * own === left)) && (isCalledAs(lead) || 2 * own >= had)
    )
  }
  const leads = lazily((): readonly Lead[] => {
    // Each place once, with those of them that lie there at the way that they had.
    const found = new Map<string, { readonly place: Place; readonly so: Set<Held> }>()
    function soAt(place: Place): Set<Held> {
      const name = JSON.stringify([place.path, place.inner].map((each) => each.normalize('NFC')))
      const its = found.get(name) ?? { place, so: new Set() }
      found.set(name, its)
      return its.so
    }
    for (const each of come) for (const place of soFor(each)) soAt(place).add(each)
    come.flatMap(around).forEach(soAt)
    const places = [...found.values()].map(({ place, so }): Lead => {
      const { path, inner } = place
      const end = sameEnd(path, pathOf(itself, inner))
      const countOf = (some: readonly Held[]): number =>
        isCalledAs({ end, inner }) ? standing(some) : togetherIn(some, path)
      return {
        ...{ ...place, justSo: standing([...so]), end, had: hadIn(inner) },
        ...{ count: countOf(comeTo(path)), own: countOf(comeTo(path, inner)) },
      }
    })
    // Where all that leads to a folder lies in one that is in it, that one is there. Of the rest
    // nobody knows, unless there is none.
    const isOver = ({ path, inner, count }: Lead): boolean =>
      count < leftIn(inner) &&
      places.some(
        (each) =>
          each.justSo === count && each.inner.length > inner.length && isUnder(each.path, path),
      )
    const all = places
      .filter((lead) => isEnough(lead) && !isOfThat(unit, itself, lead.path))
      .sort(
        (one, other) =>
          other.justSo - one.justSo ||
          one.inner.length - other.inner.length ||
          other.end - one.end ||
          other.count - one.count ||
          other.path.length - one.path.length,
      )
    // A part of it that was found before is there still, whatever else has come in that is like it
    // or like another part. More of it than that can lie elsewhere by now.
    const known = part === undefined ? undefined : all.find(({ path }) => isOneText(path, part))
    const isMore = ({ inner }: Lead): boolean =>
      !known || (isUnder(known.inner, inner) && !isOneText(known.inner, inner))
    return all.filter(
      (lead) =>
        lead === known || (isMore(lead) && isMost(lead.count, standing(come)) && !isOver(lead)),
    )
  })
  const held = standing(all)
  const standIns = lazily((): readonly Lead[] =>
    elsewhere
      .map((path) => ({
        ...{ path, inner: '', justSo: 0, had: held },
        ...{ count: countAt(path), own: countAt(path), end: sameEnd(path, itself) },
      }))
      .filter(({ path, count }) => isNearly(count, held) && !isOfThat(unit, itself, path))
      .sort((one, other) => other.end - one.end || other.count - one.count),
  )

  const root = roots.get(folder)
  const now = root === undefined ? undefined : pathOf(root, id)
  // All of it is there by the word of the library, under whatever name.
  const isFollowed = now !== undefined && isMost(countAt(now), leftIn(''))
  const followed = isFollowed
    ? { path: now, inner: '', justSo: 0, count: held, own: held, had: held, end: 1 }
    : undefined
  const isThere =
    knownAt(itself).length > 0 ||
    (followed === undefined && leads().length === 0 && standIns().length === 0)
  const sure = isThere ? itself : followed?.path
  return { unit, itself, held, knownAt, countAt, leads, standIns, isThere, followed, sure }
}
