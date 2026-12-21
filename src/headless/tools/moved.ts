// Where something that was rejected in a folder of a library lies by now. What
// leads there says where it can be. How many there were in it says whether a folder
// is this one, or a larger one that has all of them by now. Two copies of a folder
// can both be rejected, and what they allowed of one goes along with that. Where it
// lay before is kept for as long as nobody can look there: some of it can be there
// still, or a copy.

import { countIn, countOf, idsOf, type Lying } from './lying'
import { type Rejection, type WhatIsOut, wholePath } from './rejection'
import { isBeside, isOneText, isUnder, nameOfFolder, pathOf, wayFrom } from './roots'
import {
  type Asked,
  isCalledAs,
  isMost,
  isNearly,
  type Lead,
  type Place,
  sameEnd,
  stepsIn,
  type Trail,
  trailOf,
} from './trail'

/** So many of its sounds are enough to say that a folder is somewhere. Fewer can be copies among others. */
const ENOUGH = 3

/** Something that was rejected or allowed in a folder, by where that lies now. */
export const placed = <Its extends WhatIsOut>(unit: Its, within: string, id = ''): Its => ({
  ...{ ...unit, within, id },
  // A folder is called by the end of its path.
  ...(unit.what === 'folder' && { name: nameOfFolder(wholePath({ within, id })) }),
})

/** Whether most of all that something was known by is in a folder which is called as it was. */
export const isCalledSo = ({ held }: Trail, { count, end }: Lead): boolean =>
  end > 0 && isMost(count, held)

/** What most of a folder says of where something is. */
interface Weight {
  /** How many more of what lies in it were in that than were not. */
  readonly more: number
  /** Whether that is this folder by now. */
  readonly isIt: boolean
}

/**
 * Weighs a folder that something can be. Undefined where most of what lies in it
 * was not in that, so that it is another one. Of what was kept before their number
 * was, nobody knows how many there were, and it goes by what it is called. A part
 * of it is known by a few of its sounds, or by two where they are most of what lies
 * there. One alone can be what somebody took out of it.
 */
function weightOf(
  trail: Trail,
  lead: Lead,
  allowed: readonly WhatIsOut[],
  lying: Lying,
): Weight | undefined {
  if (countOf(trail.unit) === undefined) {
    return isCalledSo(trail, lead) ? { more: 0, isIt: true } : undefined
  }
  const there = countIn(placed(trail.unit, lead.path), allowed, lying)
  const known = trail.knownAt(lead.path).length
  const isSure = lead.inner === '' || known >= ENOUGH || (known > 1 && isMost(known, there))
  if (there === 0 || !isSure || !isMost(lead.count, there)) return undefined
  const isIt = isCalledAs(lead) || isNearly(lead.own, lead.had) || isNearly(lead.count, there)
  return { more: 2 * lead.count - there, isIt }
}

/** Whether something is a folder that leads to it, by what else is in there. */
export const isItAt = (
  trail: Trail,
  lead: Lead,
  allowed: readonly WhatIsOut[],
  lying: Lying,
): boolean => weightOf(trail, lead, allowed, lying)?.isIt ?? false

/**
 * The likeliest of some folders that something can be. Of those that lie in one
 * another it is the one with the most of it, and where nothing says that this one is
 * it the others are not either. One that is called as it was gives way only to
 * another one that is it, and not to a part of it.
 */
function likeliest(
  leads: readonly Lead[],
  weightIn: (lead: Lead) => Weight | undefined,
): Lead | undefined {
  const all = leads.flatMap((lead) => {
    const weight = weightIn(lead)
    return weight ? [{ lead, ...weight }] : []
  })
  return all.find(({ lead, more, isIt }) => {
    const heavier = all.filter((each) => each.more > more && !isBeside(each.lead.path, lead.path))
    const isLess = isCalledAs(lead)
      ? heavier.some((each) => each.isIt && each.lead.inner.length <= lead.inner.length)
      : heavier.length > 0
    return isIt && !isLess
  })?.lead
}

/**
 * Answers what they allowed of something, for a place that the rest of it can be
 * at. It is there with that, also with nothing left in it, or where it went by
 * itself. With `isOver` that can be a folder which has the rest in it by now.
 * Elsewhere it is only where the library itself has followed it to: what has the
 * same sounds can be another one, and this one be back where it was.
 */
function allowedAt(
  { except = [] }: Rejection,
  trail: Trail,
  trails: readonly (Trail | undefined)[],
): (place: Place, isOver?: boolean) => readonly WhatIsOut[] {
  // It can have been named to the library by itself, and go another way than the rest.
  const own = except.map((each, index) => {
    const its = trails[index]
    const lead = its?.isThere ? undefined : its?.followed
    return lead ? placed(each, lead.path) : each
  })
  return ({ path, inner }, isOver = false) =>
    own.map((each, index) => {
      const its = trails[index]
      if (!its || each !== except[index]) return each
      const wasIn = isUnder(its.itself, trail.itself)
      if (!wasIn && its.isThere) return each
      const way = wasIn ? wayFrom(trail.itself, its.itself) : undefined
      // Where no more than a part of the rest is there, this can be in another one.
      const rest =
        way === undefined || inner === ''
          ? way
          : isUnder(way, inner)
            ? wayFrom(inner, way)
            : undefined
      const there = rest === undefined ? undefined : pathOf(path, rest)
      const canBe = (one: Lead): boolean =>
        isUnder(one.path, path) &&
        (isMost(one.justSo, its.held) || isCalledSo(its, one)) &&
        (isOver || each.what === 'series' || !isUnder(there ?? path, one.path))
      const lies =
        there !== undefined && its.countAt(there) > 0
          ? there
          : (its.leads().find(canBe)?.path ?? there ?? its.itself)
      return isOneText(lies, its.itself) ? each : placed(each, path, wayFrom(path, lies))
    })
}

/** How many steps of the path that something had it has there still, where a folder in it leads to that. */
const oldSteps = ({ inner, end }: Lead): number => end - stepsIn(inner)

/**
 * How many steps on the way to a place are other ones than what leads there had.
 * What lies in a folder of which it knows nothing has more of them than that folder.
 */
const newSteps = ({ path, end, justSo }: Lead, at = path): number =>
  stepsIn(justSo === 0 && isUnder(at, path) ? at : path) - end

/**
 * Whether another one with the same sounds can be what leads to a place.
 * Something says that it is there or around it, what it is called or how what is
 * in it lies, as much of this one lies in it, and no more of the path is new for
 * it than for this one. One that is known to be somewhere can have been moved
 * since anybody looked there, and less of the path is new for that then.
 */
function canBeAt(other: Trail, trail: Trail, its: Lead, lying: Lying): boolean {
  const isSaid = ({ end, justSo }: Lead): boolean => end > 0 || justSo > 0
  const all = [...other.leads(), ...other.standIns()].filter(
    (lead) => (isSaid(lead) || !isSaid(its)) && isItAt(other, lead, [], lying),
  )
  const most = Math.max(...all.map(oldSteps))
  const less = other.sure === undefined ? 0 : 1
  return all.some(
    (lead) =>
      oldSteps(lead) === most &&
      newSteps(lead) + less <= newSteps(its, lead.path) &&
      !isBeside(lead.path, its.path) &&
      trail.countAt(lead.path) >= its.count,
  )
}

/**
 * A rejection by which what they allowed beside it is another one with the same
 * sounds, and no part of it. Where the two were not in sight at once nobody saw
 * that when it was allowed.
 */
function withTwins(rejection: Rejection, asked: Asked): Rejection {
  const { except = [], twins = [] } = rejection
  const itself = wholePath(rejection)
  const more = except.filter((unit) => {
    const its = trailOf(unit, asked)
    return its.isThere && isBeside(its.itself, itself) && its.knownAt(itself).length > 0
  })
  if (more.length === 0) return rejection
  const left = except.filter((unit) => !more.includes(unit))
  return {
    ...rejection,
    except: left.length > 0 ? left : undefined,
    twins: [...twins, ...more],
  }
}

/** A rejection with the places that it lay at before, where there are any. */
export const layingAt = (its: Rejection, lay: readonly WhatIsOut[]): Rejection => ({
  ...its,
  lay: lay.length > 0 ? lay : undefined,
})

/** What is left of it for a place that it has gone from: what it is, and what it was known by there. */
export const knownAs = (unit: WhatIsOut): WhatIsOut => {
  const { what, id, name, within, holds, ways, counts, series, files } = unit
  return { what, id, name, within, holds, ways, counts, series, files }
}

/** What was rejected in a folder, by where that lies now. */
export interface Found {
  readonly rejection: Rejection
  /** The same word on each copy of it that lies where it lay before. */
  readonly copies: readonly Rejection[]
  /**
   * The whole of it, as it stays kept, where no more than a part is known to be
   * there: one of the folders in it. The rest can be anywhere.
   */
  readonly whole?: Rejection
  /** Whether it has left the place that it was kept by for good. */
  readonly hasLeft?: boolean
  /** Whether that is no more than a copy which stands in for it. Where it is itself nobody knows. */
  readonly isStoodIn?: boolean
  /** Whether it is out of sight, and another one that was rejected has come to where it lay. */
  readonly isReplaced?: boolean
}

/** A rejection, and where that is by now. */
interface Taken {
  readonly kept: Rejection
  readonly now: Rejection
}

/** Something that was rejected or allowed, with the part of it that was found by itself. */
type WithPart = WhatIsOut & Pick<Rejection, 'part'>

const isPartOf = (its: WhatIsOut, { part }: WithPart): boolean =>
  part !== undefined && isOneText(part, wholePath(its))

/**
 * Those of them that are other things than this, by where they are: it is not
 * there. One that lay in it or around it is no other thing, nor is the part of
 * one that was found by itself. And one that says that it lay there is this very
 * one, and was kept again since.
 */
function takenFrom(
  its: WithPart,
  taken: readonly Taken[],
): readonly Pick<Trail, 'unit' | 'sure'>[] {
  const isOther = ({ kept }: Taken): boolean =>
    isBeside(wholePath(kept), wholePath(its)) &&
    !isPartOf(kept, its) &&
    !isPartOf(its, kept) &&
    !kept.lay?.some((each) => isOneText(wholePath(each), wholePath(its)))
  return taken.filter(isOther).map(({ now }) => ({ unit: now, sure: wholePath(now) }))
}

/** What was found of a rejection, and by what. */
interface Placed extends Found {
  readonly lead?: Lead
  /** Whether that is the word of the library. */
  readonly isFollowed?: boolean
  /** Whether somebody has looked where it was, and it is not there. */
  readonly isGone?: boolean
}

/**
 * A rejection and each thing that they allowed of it, by where the folders lie
 * now. It stays as it is where the path that was kept still says it, and where
 * nothing here is known to be it. `taken` are others that were rejected.
 */
async function asItIsFound(
  kept: Rejection,
  asked: Asked,
  taken: readonly Taken[],
): Promise<Placed> {
  const { library, roots, isLooked } = asked
  if (kept.within === undefined) return { rejection: kept, copies: [] }
  const rejection = withTwins(kept, asked)
  const { what, except = [], twins = [], lay = [], part } = rejection
  const more = taken.filter((each) => each.kept !== kept)
  const trailFor = (unit: WhatIsOut): Trail =>
    trailOf(unit, asked, new Set(), takenFrom(unit, more))
  const others = twins.map(trailFor)
  const allowed = new Set(except.flatMap((each) => idsOf(each, library)))
  const notIts = [...others, ...takenFrom(rejection, taken)]
  const trail = trailOf(rejection, asked, allowed, notIts)
  const laid = lay.map((each) => trailOf(each, asked, allowed, notIts))
  const trails = except.map((each) => (each.within === undefined ? undefined : trailFor(each)))
  /** Whether what they allowed is where it was, or nobody knows of another place that would say more. */
  const isSettled = (its: Trail | undefined): boolean =>
    !its || its.isThere || !its.leads().some(({ path }) => isUnder(path, trail.itself))
  /**
   * Tells of another one that has left its place whether it can be at a lead
   * while this one is at a path. Of what was kept before it was known where copies
   * of it lay that is told by its name.
   */
  const canGo =
    (its: Trail, at: string) =>
    (lead: Lead): boolean =>
      isLooked(its.itself) &&
      (its.unit.elsewhere !== undefined || isCalledSo(its, lead)) &&
      isBeside(lead.path, at)
  const hasPlace = (its: Trail): boolean =>
    its.isThere || !its.leads().some(canGo(its, trail.itself))
  /** Whether that can be at a former place still: nobody has looked there, or it has a word of its own there. */
  const canLie = (its: WhatIsOut): boolean =>
    !isLooked(wholePath(its)) ||
    taken.some((each) => isOneText(wholePath(each.kept), wholePath(its)))
  const isAllThere = trail.isThere && trails.every(isSettled) && others.every(hasPlace)
  if (isAllThere && laid.every((its) => its.knownAt(its.itself).length === 0)) {
    return { rejection: layingAt(rejection, lay.filter(canLie)), copies: [] }
  }

  const lying = await asked.lying()
  const leftAt = allowedAt(rejection, trail, trails)
  // What was put into a folder that they allowed does not make that one of this. And another one
  // that they allowed can be there.
  const isLeftIn = (lead: Lead, its = trail): boolean =>
    leftAt(lead, true).some(
      (each) => each.what === what && isOneText(lead.path, wholePath(each)),
    ) || others.some((other) => canBeAt(other, its, lead, lying))
  const canBe = (leads: readonly Lead[]): readonly Lead[] => leads.filter((lead) => !isLeftIn(lead))
  const { followed, isThere } = trail
  const isFollowed =
    !isThere && followed !== undefined && isItAt(trail, followed, leftAt(followed), lying)
  const moved = isFollowed
    ? followed
    : likeliest(isThere ? [] : canBe(trail.leads()), (lead) =>
        weightOf(trail, lead, leftAt(lead), lying),
      )
  // While nobody knows where it is a copy of nearly all of it that has nothing else in it stands in for it.
  const isAlike = (lead: Lead): boolean =>
    isNearly(lead.count, countIn(placed(rejection, lead.path), leftAt(lead), lying))
  const found = moved ?? canBe(isThere ? [] : trail.standIns()).find(isAlike)
  const at: Place = found ?? { path: trail.itself, inner: '' }

  // A part that is somewhere says nothing of the rest: the whole of it stays kept where it was.
  const keptAt = at.inner === '' ? at.path : trail.itself
  const before = [...laid, trail].filter(({ itself }) => !isOneText(itself, keptAt))
  // What lies in the one that was found, or around it, is that one itself.
  const isCopy = (its: Trail): boolean => {
    const { itself: path } = its
    const count = its.countAt(path)
    const lead = { path, inner: '', justSo: 0, count, own: count, had: its.held, end: 1 }
    return isBeside(path, at.path) && !isLeftIn(lead, its) && isItAt(its, lead, leftAt(lead), lying)
  }
  const copied = before.filter(isCopy)
  const left = before
    .filter((its) => !copied.includes(its) && canLie(its.unit))
    .map(({ unit }) => knownAs(unit))
  // While this one is in sight, or a part of it, what is called as another one and is all of that is not this.
  const isInSight =
    found !== undefined || [trail.itself, part].some((path) => path && trail.countAt(path) > 0)
  const twinsNow = twins.map((each, index) => {
    const its = others[index]
    const all = isInSight ? its.leads().filter(canGo(its, at.path)) : []
    // What is called as the one that was rejected is likelier that one.
    const own = all.filter((one) => sameEnd(one.path, trail.itself) <= one.end)
    const [lead] = [own, all].flatMap(
      (some) => likeliest(some, (one) => weightOf(its, one, [], lying)) ?? [],
    )
    const path = its.sure ?? lead?.path ?? its.itself
    return isOneText(path, its.itself) ? each : placed(each, path)
  })
  const withLeft = (its: Rejection, place: Place): Rejection => ({
    ...its,
    ...(rejection.except && { except: leftAt(place) }),
    ...(rejection.twins && { twins: twinsNow }),
  })
  const its = withLeft(found ? placed(rejection, found.path) : rejection, at)
  // What lies at a former place can be this very one that has gone back, for all that anybody knows
  // as long as this one is where it was. So that one says where this one lay.
  const lies = isThere ? [knownAs(its)] : []
  const copies = copied.map(({ itself: path, unit }) =>
    layingAt(withLeft({ ...rejection, ...knownAs(unit) }, { path, inner: '' }), lies),
  )
  const isGone = isLooked(trail.itself)
  if (at.inner !== '') {
    // What they allowed is told with the part that it is in, and stays kept with the whole.
    const inIt = its.except?.filter(
      (each) => each.within === undefined || isUnder(wholePath(each), at.path),
    )
    // It is where it was found first for as long as nobody has looked there and it was gone.
    const partAt = part === undefined || isLooked(part) ? at.path : part
    const whole = {
      ...{ ...rejection, part: partAt },
      ...(rejection.twins && { twins: twinsNow }),
    }
    const now = { ...layingAt(its, []), except: inIt }
    return { rejection: now, copies, whole: layingAt(whole, left), lead: found, isGone }
  }
  // It has gone for good once somebody has looked where it was, or nobody can any more. On a disk
  // that is away it can be there still.
  const isNamed = [...roots.values()].some((each) => isUnder(trail.itself, each))
  const hasLeft = moved !== undefined && (isFollowed || isGone || !isNamed)
  const isStoodIn = found !== undefined && moved === undefined
  return {
    ...{ rejection: layingAt(its, left), copies, hasLeft, isStoodIn },
    ...{ lead: found, isFollowed, isGone },
  }
}

/**
 * All that was rejected in folders, by where each of them lies now. Two copies
 * of one folder can both be rejected, and one be out of sight: what lies in the
 * other says nothing of it then. So no folder is two of them. The one that more
 * speaks for has it, and the other one is elsewhere, or stays where it was kept.
 */
export async function asTheyAreFound(
  kept: readonly Rejection[],
  asked: Asked,
): Promise<readonly Found[]> {
  const trails = kept.map((each) => (each.within === undefined ? undefined : trailOf(each, asked)))
  const isAt = (its: Trail | undefined, path: string): boolean =>
    its !== undefined && its.knownAt(path).length > 0
  const seen = new Set(kept.filter((each, index) => isAt(trails[index], wholePath(each))))
  const there = [...seen].map((each) => ({ kept: each, now: each }))
  // Most of them are where they were, and have nothing with them that can be anywhere else.
  const isAlone = ({ except, twins, lay }: Rejection): boolean => !except && !twins && !lay
  const found = await Promise.all(
    kept.map(async (each): Promise<Placed> =>
      seen.has(each) && isAlone(each)
        ? { rejection: each, copies: [] }
        : asItIsFound(each, asked, there),
    ),
  )
  const gone = found.flatMap(({ lead, isFollowed = false, isGone = false }, index) =>
    lead ? [{ index, lead, isFollowed, isGone }] : [],
  )
  gone.sort(
    (one, other) =>
      Number(other.isFollowed) - Number(one.isFollowed) ||
      Number(other.isGone) - Number(one.isGone) ||
      other.lead.end - one.lead.end ||
      other.lead.count - one.lead.count,
  )
  const taken: Taken[] = []
  for (const { index } of gone) {
    const its = kept[index]
    const path = wholePath(found[index].rejection)
    const isFree = takenFrom(its, taken).every(({ sure = '' }) => isBeside(sure, path))
    if (!isFree) found[index] = await asItIsFound(its, asked, [...there, ...taken])
    taken.push({ kept: its, now: found[index].rejection })
  }
  const isReplaced = (each: Rejection): boolean =>
    each.within !== undefined && !seen.has(each) && trails.some((its) => isAt(its, wholePath(each)))
  return found.map((its, index) => ({ ...its, isReplaced: isReplaced(kept[index]) }))
}
