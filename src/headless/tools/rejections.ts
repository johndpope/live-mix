// What a person does not want to be offered again. A rejection is kept with its
// reason and what it was heard in, until it is lifted. All of a call is read
// here before any of it is kept.

import { type JsonObject } from '../../core/json'
import { type LibraryEntry } from '../../library/types'
import { quoted } from '../say'
import {
  type Allowed,
  allowing,
  besideCopies,
  copiesIn,
  type CopiesOf,
  isLeftOut,
  type Lifting,
  lifting,
  olderCopiesIn,
  tookPartOf,
  wholeWith,
} from './allowed'
import { heardIn } from './heard-there'
import { type ToolHost } from './host'
import { asItLies } from './kept-anew'
import { entriesIn, type ToolLibrary } from './library'
import { lyingOf } from './lying'
import { digestHere } from './made-here'
import { layingAt } from './moved'
import {
  isHeardAs,
  isOfAll,
  isWrong,
  type Known,
  meantBy,
  numberIn,
  type Thing,
  thingsThere,
  type Wrong,
} from './named-units'
import { inTurn, type Records, type Unread } from './records'
import { isOfLibrary, lazily, rejectedBy } from './rejected'
import { keptOutAgain, leftIn } from './rejected-parts'
import { type Rejecting, rejecting } from './rejecting'
import {
  countsFor,
  eachOnce,
  isOneRecipe,
  isSame,
  ofWhat,
  type Rejection,
  type Unit,
  type WhatIsOut,
  wordOn,
} from './rejection'
import { keptApart } from './rejections-follow'
import { isToldBy, keepRejection, keptRejections, labelledIn, uncounted } from './rejections-kept'
import { rootsOf } from './roots'
import { unitSaid } from './say-rejected'
import {
  allowedSaid,
  type Ended,
  inTwoCalls,
  notRejectedSaid,
  type Outcome,
  reasonSaid,
  rejectedSaid,
  untoldSaid,
} from './say-rejections'
import { isKind } from './sound-names'
import { unreadSaid, untilReadSaid, whyUnread } from './unread'
import { type KeptWork, type Works } from './works'

/** What a person said of sounds, as `keep_verdict` is sent it. */
export interface SaidOfSounds {
  /** What is not to be offered again: numbers of the trial in `of`, ids or names. */
  readonly reject?: readonly string[]
  /** What goes with each of them, where more is meant than the sound alone. */
  readonly whole?: 'series' | 'folder' | 'instrument'
  /** What may be offered again, named in the same way. */
  readonly allow?: readonly string[]
  /** What the person was speaking of, where that was made here. */
  readonly of?: KeptWork
  /** Their words. */
  readonly said?: string
  /** What they liked of it. A sound that is in here, by its number in a trial or by its name, is not to go with another one. */
  readonly liked?: readonly string[]
  /** All else that the call says of it, by its fields. */
  readonly more?: JsonObject
  /** When, as an ISO date. */
  readonly when: string
}

/**
 * What that comes to: all that is wrong with it, or what there is to say of it,
 * once `keep` has kept it. Whoever asks can so read everything first, and keep
 * nothing where a part of it is wrong. `keep` answers with what there is to say
 * beside that, where not all could be told of it that should be. `again` is what
 * is offered again, or was offered all the time.
 */
export type ReadRejections =
  | { readonly wrong: readonly string[] }
  | {
      readonly said: readonly string[]
      readonly keep: () => Promise<readonly string[]>
      readonly again?: readonly WhatIsOut[]
    }

const nothingToKeep = (): Promise<readonly string[]> => Promise.resolve([])

// --- What a call comes to -----------------------------------------------------------------------------

/** All that a library has by now. */
async function allOf(library: ToolLibrary | undefined): Promise<readonly LibraryEntry[]> {
  if (!library) return []
  try {
    await library.refresh()
  } catch {
    return []
  }
  return entriesIn(library)
}

/** What was said of something that was rejected, and nothing of what it is. */
const wordOf = ({ why, of, when }: Rejection): Pick<Rejection, 'why' | 'of' | 'when'> => ({
  ...{ why, when },
  ...(of !== undefined && { of }),
})

/** Whether what was rejected before is what is rejected now, which takes its place. */
type IsBefore = (kept: Rejection, unit: Unit) => boolean

/**
 * Tells that of all that a call rejects. What was kept of a sound that was made
 * here before its digest was kept as well is taken to be of the one that has the
 * name here, and of no other one.
 */
async function beforeIn(
  things: readonly Rejecting[],
  before: readonly Rejection[],
  works: Pick<Works, 'open'>,
): Promise<IsBefore> {
  const isOlder = (kept: Unit, unit: Unit): boolean =>
    kept.digest === undefined && unit.digest !== undefined && countsFor(kept, unit)
  const asked = things
    .flatMap(({ units }) => units)
    .filter((unit) => before.some((each) => isOlder(each, unit)))
  const here = new Map(
    await Promise.all(asked.map(async ({ id }) => [id, await digestHere(id, works)] as const)),
  )
  return (kept, unit) =>
    isSame(kept, unit) ||
    isOneRecipe(kept, unit) ||
    (isOlder(kept, unit) && here.get(unit.id) === unit.digest)
}

/** What the person had said before against the very same. What a model said is not their word. */
const theirsOf = (
  unit: Unit,
  before: readonly Rejection[],
  isBefore: IsBefore,
): Rejection | undefined => before.find((each) => each.by === undefined && isBefore(each, unit))

/** What is rejected by a call, each once, with the reason that was given for it now or before. */
function newly(
  things: readonly Rejecting[],
  { said = '', of, when }: SaidOfSounds,
  before: readonly Rejection[],
  isBefore: IsBefore,
): readonly Rejection[] {
  const fresh = new Map<string, Rejection>()
  for (const { units, why: its, notIn } of things) {
    const why = its ?? (said.trim() === '' ? '' : said)
    for (const unit of units) {
      const earlier = theirsOf(unit, before, isBefore)
      // Said again with no word for it, it stays rejected for what was said then. But what was
      // allowed of it has to be allowed again: the later word counts.
      const isAgain = earlier !== undefined && why === ''
      // What only the library says of it has the word, and neither when that was said nor of what.
      const word =
        isAgain && earlier.when !== ''
          ? wordOf(earlier)
          : {
              ...{ why: why || (earlier?.why ?? ''), when },
              ...(of && notIn === undefined && { of: of.name }),
            }
      // Another copy of it that they allowed is no part of it, and stays allowed.
      const twins = before.flatMap((each) => (isSame(each, unit) ? (each.twins ?? []) : []))
      fresh.set(ofWhat(unit), { ...unit, ...word, ...(twins.length > 0 && { twins }) })
    }
  }
  return [...fresh.values()]
}

/** What a call rejects, and all that is rejected with it. */
function withNew(
  things: readonly Rejecting[],
  said: SaidOfSounds,
  before: readonly Rejection[],
  isBefore: IsBefore,
  copiesFor: CopiesOf,
): { readonly fresh: readonly Rejection[]; readonly both: readonly Rejection[] } {
  // What they allowed of another one, or beside it, can be a copy of this one too.
  const theirs = before.flatMap(({ except = [], twins = [] }) => [...except, ...twins])
  const fresh = newly(things, said, before, isBefore).map((each) =>
    besideCopies(each, theirs, copiesFor),
  )
  const left = before.filter((each) => !fresh.some((other) => isBefore(each, other)))
  return { fresh, both: [...left, ...fresh] }
}

/** All that is wrong with a call. Where "whole" is in the way of a part of it alone, that is to be sent by itself. */
function wrongWith(
  said: SaidOfSounds,
  named: readonly (readonly Rejecting[] | Wrong)[],
  lifts: readonly (Lifting | Wrong)[],
): readonly string[] {
  const all = [...named, ...lifts].filter(isWrong)
  if (all.length === 0) return []
  const alone = (said.reject ?? []).filter((_, index) => isWrong(named[index]))
  const isInTwo = alone.length < named.length && all.every((each) => each.instead !== undefined)
  return isInTwo
    ? [...all.map(({ wrong }) => wrong), inTwoCalls(said, alone)]
    : all.map(({ wrong, instead }) => (instead === undefined ? wrong : `${wrong} ${instead}`))
}

/**
 * The sound that they liked by this name, or all that it is of. Most of what is
 * liked is none, and the word for a kind of sound is the name of what has it in
 * what they heard, and of nothing else.
 */
async function likedAs(asked: string, known: Known): Promise<readonly Thing[]> {
  if (!isKind(asked)) {
    const things = await meantBy(asked, known)
    return isWrong(things) ? [] : things
  }
  const there = await thingsThere(asked, known)
  return isOfAll(there, known.of) ? there : []
}

/** What is wrong where a sound that they liked would go with what they rejected. */
async function wrongWithLiked(
  { liked = [], of }: SaidOfSounds,
  isFresh: (unit: Unit) => boolean,
  { rejected }: Outcome,
  known: Known,
): Promise<readonly string[]> {
  const all = await Promise.all(
    liked.map(async (asked) => {
      const [found] = (await likedAs(asked, known)).flatMap(({ its, alone }) =>
        // Whoever likes a sound and rejects it by its number is told so by the call itself.
        rejected.all(its.entry ?? its).filter((each) => isFresh(each) && !countsFor(each, alone)),
      )
      if (!found) return []
      const number = isHeardAs(asked, of) ? numberIn(asked) : undefined
      return [
        `${number ?? quoted(asked)} is in "liked", and it goes with ${unitSaid(found)}, which would be rejected. "allow":${JSON.stringify([number ?? asked])} in the same call keeps it.`,
      ]
    }),
  )
  return all.flat()
}

/** Reads what a person said of sounds against what there is. It keeps nothing by itself. */
export async function readRejections(said: SaidOfSounds, host: ToolHost): Promise<ReadRejections> {
  const { reject = [], whole, allow = [], of } = said
  if (whole !== undefined && reject.length === 0) {
    return { wrong: ['"whole" says how much goes with what is in "reject", and that is empty.'] }
  }
  if (reject.length + allow.length === 0) return { said: [], keep: nothingToKeep }

  const { records, library, works } = host
  const entries = await allOf(library)
  const missed: Unread[] = []
  const kept = await keptRejections(host, (each) => missed.push(each))
  const before = kept.map(({ rejection }) => rejection)
  const was = rejectedBy(before, library)
  const known: Known = {
    ...{ host, of, entries },
    heard: lazily(() => (of ? heardIn(of, host) : Promise.resolve(undefined))),
    isOut: (its) => was.by(its) !== undefined,
  }

  const named = await Promise.all(reject.map((asked) => rejecting(asked, whole, known)))
  const things = named.flatMap((each) => (isWrong(each) ? [] : each))
  const isBefore = await beforeIn(things, before, works)
  const lying = lazily(() => library && lyingOf(library, entries, rootsOf(library)))
  const { fresh, both } = withNew(things, said, before, isBefore, olderCopiesIn(lying))
  const isFresh = (unit: Unit): boolean => fresh.some((each) => isSame(each, unit))
  // What is allowed is read against what the same call rejects: a folder can be out but for one of its sounds.
  const lifts = await Promise.all(allow.map((asked) => lifting(asked, both, known, isFresh)))
  const allowed = lifts.flatMap((each) => ('allowed' in each ? each.allowed : []))
  const offered = lifts.flatMap((each) => ('offered' in each ? each.offered : []))
  const shelf = { library, entries }
  const { all, over, beside } = allowing({ allowed, offered }, both, shelf, copiesIn(lying))
  const outcome: Outcome = { all, rejected: rejectedBy(all, library), library, entries, works }

  const inBoth = allowed
    .filter(({ unit }) => fresh.some((each) => countsFor(each, unit)))
    .map(({ unit }) => `${unitSaid(unit)} is in "reject" and in "allow". Leave it out of one.`)
  const read = [...wrongWith(said, named, lifts), ...inBoth]
  const wrong = read.length > 0 ? read : await wrongWithLiked(said, isFresh, outcome, known)
  if (wrong.length > 0) {
    // What cannot be read can be the very one that they want back.
    const lost = allow.length > 0 ? unreadSaid('rejections', uncounted(missed, host)) : []
    return { wrong: [...lost, ...new Set(wrong)] }
  }
  if (!records) {
    const none = 'Nothing is kept here, so a search goes on offering all there is.'
    return { said: [none], keep: nothingToKeep }
  }

  // What was allowed by itself, of whatever that is, and was offered until now, by what it goes with.
  const allowedBefore = before.flatMap((each) => leftIn(each, was)).filter((unit) => !isFresh(unit))
  const ended = eachOnce(allowedBefore).map((unit) => {
    const by = keptOutAgain(unit, outcome.rejected).find(isFresh)
    const byPart = by ?? tookPartOf(unit, outcome.rejected, outcome).find(isFresh)
    return { unit, isInPart: by === undefined, by: byPart }
  })
  const endedBy = (rejection: Rejection): readonly Ended[] =>
    ended.filter(({ by }) => by === rejection)
  const wasOfAny = (rejection: Rejection): boolean =>
    rejection.digest !== undefined &&
    before.some((each) => each.digest === undefined && isBefore(each, rejection))
  const rejects = things.flatMap(({ units, ...its }) =>
    all
      .filter((each) => units.some((unit) => isSame(each, unit)))
      .map((each) => {
        const was = { wasOfAny: wasOfAny(each), before: theirsOf(each, before, isBefore) }
        return rejectedSaid(each, { ...its, ...was, ended: endedBy(each) }, outcome)
      }),
  )
  // What is offered again and was kept against in a way that nobody can read.
  const lost = lifts.flatMap((each, index) => {
    const its = isWrong(each) ? [] : 'offered' in each ? each.offered : each.allowed
    return its.flatMap(({ unit }) => {
      const at = records.where?.('rejections', ofWhat(unit))
      const found = missed.find(({ path }) => path === at)
      return found ? [{ unit, why: whyUnread(found), asked: allow[index] }] : []
    })
  })
  const lines = [
    ...(await Promise.all(rejects)),
    ...reasonSaid(said, things, all),
    ...lifts.flatMap((each, index) => {
      if ('offered' in each) {
        const isKept = each.offered.some((its) => beside.includes(its))
        return notRejectedSaid(allow[index], each, outcome, isKept)
      }
      if (isWrong(each)) return []
      return each.allowed.map((its) => {
        // What is rejected in the same call says itself what it leaves in.
        const wider = (over.get(its) ?? []).filter((other) => !isFresh(other))
        return allowedSaid(
          { ...its, over: wider, wasOut: isLeftOut(its, before, was, outcome) },
          outcome,
        )
      })
    }),
    ...lost.map(({ unit, why, asked }) =>
      untilReadSaid(unitSaid(unit), why, `"allow":${JSON.stringify([asked])}`),
    ),
  ]
  // What this call writes in its place can be read from then on.
  const written = all.filter((each) => !before.includes(each))
  const unread = uncounted(missed, host, [...written, ...lost.map(({ unit }) => unit)])
  // Where nothing is rejected or lifted nothing is written, so it takes no turn and begins no folder.
  const isChanged = things.length + allowed.length + beside.length > 0
  return {
    said: [...unreadSaid('rejections', unread), ...new Set(lines)],
    keep: isChanged
      ? () =>
          inTurn(records, () =>
            keepRejections({ said, things, allowed, offered, entries }, records, host),
          )
      : nothingToKeep,
    again: [...allowed, ...offered].map(({ unit }) => unit),
  }
}

/** What was read of a call, and can be kept. */
interface Read {
  readonly said: SaidOfSounds
  readonly things: readonly Rejecting[]
  readonly allowed: readonly Allowed[]
  /** What they allowed that was on offer all the time. */
  readonly offered: readonly Allowed[]
  /** All that the library has. */
  readonly entries: readonly LibraryEntry[]
}

/** Keeps it with all that is kept by now: one call can have been kept since another was read. */
async function keepRejections(
  { said, things, allowed, offered, entries }: Read,
  records: Records,
  host: ToolHost,
): Promise<readonly string[]> {
  const { library, works } = host
  const kept = await keptApart(host, records)
  const before = kept.map(({ rejection }) => rejection)
  const isBefore = await beforeIn(things, before, works)
  const lying = lazily(() => library && lyingOf(library, entries, rootsOf(library)))
  const { fresh, both } = withNew(things, said, before, isBefore, olderCopiesIn(lying))
  const { all } = allowing({ allowed, offered }, both, { library, entries }, copiesIn(lying))
  const names = new Set<string>()
  const asItIs = (its: Rejection): Rejection => {
    const there = its.within === undefined ? undefined : lying()
    return there ? asItLies(its, there) : its
  }
  const isOfPart = (its: Rejection): boolean =>
    kept.some(({ rejection, whole }) => whole && wordOn(rejection) === wordOn(its))
  // Where a folder lay before a copy of it can be still. Another word on it counts for that as well.
  const layBefore = (unit: Rejection): readonly WhatIsOut[] =>
    kept
      .filter(({ rejection }) => isSame(rejection, unit))
      .flatMap(({ rejection, also = [] }) => [rejection, ...also.map((each) => each.rejection)])
      .flatMap(({ lay = [] }) => lay)
  for (const each of all.filter((rejection) => !before.includes(rejection))) {
    const isFresh = fresh.some((one) => isSame(one, each))
    // What was allowed of a part is kept with the whole of it.
    if (!isFresh && isOfPart(each)) continue
    names.add(ofWhat(each))
    const isLaid = isFresh && each.within !== undefined
    const its = isLaid ? layingAt(each, eachOnce(layBefore(each))) : each
    await keepRejection(records, ofWhat(each), asItIs(its))
  }
  for (const each of kept) {
    if (all.includes(each.rejection)) continue
    const isAllowed = allowed.some(({ unit }) => countsFor(each.rejection, unit))
    // Where only something in it was allowed, the rest is as it was said, wherever another copy lies.
    const its = all.find((other) => wordOn(other) === wordOn(each.rejection))
    for (const other of [each, ...(each.also ?? [])]) {
      const { name, rejection, whole } = other
      if (name === undefined || names.has(name)) continue
      if (whole) {
        const now = wholeWith(whole, rejection, isAllowed ? undefined : (its ?? rejection))
        if (now !== whole) await keepRejection(records, name, asItIs(now))
      } else if (other === each || !its || isToldBy(other, its)) {
        await records.drop('rejections', name)
      }
    }
  }
  // The library tells it of its own sounds, wherever one of them is spoken of.
  const lifted = before.filter((each) => !all.some((other) => isSame(other, each)))
  return toldTo(library, {
    lifted: lifted.filter(isOfLibrary),
    left: kept.flatMap(({ was, rejection }) => (was && !all.includes(rejection) ? [was] : [])),
    fresh: fresh.filter(isOfLibrary),
  })
}

/** What the library has to hear of its own sounds. */
interface ToldNow {
  readonly lifted: readonly Rejection[]
  /** The ids that nothing is kept under any more. What had one has another by now, or is lifted. */
  readonly left: readonly string[]
  readonly fresh: readonly Rejection[]
}

/**
 * Has the library say of its own sounds what was said of them. It can be one
 * that this program cannot write to. That is told, and is in the way of nothing
 * else: what is kept beside the library counts by itself. Only what the library
 * goes on turning down stays out.
 */
async function toldTo(library: ToolLibrary | undefined, now: ToldNow): Promise<readonly string[]> {
  const { lifted, left, fresh } = now
  try {
    for (const id of [...lifted.map((each) => each.id), ...left]) {
      await library?.correct(id, { by: 'person', rejected: null })
    }
    for (const { id, why } of fresh) await library?.correct(id, { by: 'person', rejected: why })
    return []
  } catch (error) {
    const out = labelledIn(library)
    return [
      untoldSaid(
        error,
        lifted.filter((each) => out.some((other) => isSame(other, each))),
      ),
    ]
  }
}
