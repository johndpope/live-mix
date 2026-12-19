// What a person does not want to be offered again. A rejection is kept with its
// reason and what it was heard in, until it is lifted. All of a call is read
// here before any of it is kept.

import { type JsonObject } from '../../core/json'
import { type InstrumentFileKind } from '../../library/instrument-host'
import { type LibraryEntry } from '../../library/types'
import { quoted } from '../say'
import { type Allowed, allowing, isLeftOut, type Lifting, lifting, tookPartOf } from './allowed'
import { heardIn } from './heard-there'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { digestHere } from './made-here'
import { asItLies } from './moved'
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
import {
  countsFor,
  eachOnce,
  isOfLibrary,
  isOneRecipe,
  isSame,
  keptRejections,
  labelledIn,
  lazily,
  ofWhat,
  rejectedBy,
  uncounted,
  type Unit,
} from './rejected'
import { keptOutAgain, leftIn } from './rejected-parts'
import { type Rejecting, rejecting } from './rejecting'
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

/** What a rejection can be of: a sound alone, a preset of an instrument, or all that goes together. */
export type RejectedUnit = 'sound' | 'preset' | 'instrument' | 'folder' | 'series'

/** What a rejection is of, and what that is called. */
export interface WhatIsOut {
  readonly what: RejectedUnit
  /** The id of the sound or the instrument. For a folder and a series it is the path of the folder, from the one in `within` on. */
  readonly id: string
  /** What a sound that was made here was made from. Its name can be that of another one, in another folder or once it was thrown away. Absent where nobody kept that. */
  readonly digest?: string
  /** The folder that was named to the library, for a folder and a series: its whole path. */
  readonly within?: string
  /** The same folder as the library has it, which knows it again where it was moved to. */
  readonly folder?: string
  /** Some of what lies there. A folder is known again by it that was moved, or taken out of the library and named again. */
  readonly holds?: readonly string[]
  /** The preset, for one of an instrument: its name, or its id where it has one. Absent for an instrument as it comes that is none of its presets. */
  readonly preset?: string
  /** What one with an id of its own is without its effects: another preset of the instrument. The packs are not opened to find that out again. */
  readonly dry?: string
  /** The name without its numbers, for a series. */
  readonly series?: string
  /** Whether that is the name of its files. A series that was kept before goes by what its sounds are called, where no file in the folder has its name. */
  readonly files?: true
  /** The recordings of an instrument that was not made here. Its id changes with them and with its file, and it is known again by these. */
  readonly plays?: readonly string[]
  /** The kind of that file. One that has a file is known again by its name as well. */
  readonly made?: InstrumentFileKind
  /** What it is called, for a person. */
  readonly name: string
}

export interface Rejection extends WhatIsOut {
  /** What was said against it. */
  readonly why: string
  /** Who said it, where that was not the person. What a model turned down is never told as their word. */
  readonly by?: 'model'
  /** What it was heard in: `trial-of-pads@2`. */
  readonly of?: string
  /** When it was said, as an ISO date. Empty where nobody kept that. */
  readonly when: string
  /** What of it was allowed by itself, and is offered all the same. */
  readonly except?: readonly WhatIsOut[]
}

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

/** All that a library has. One that cannot be opened is in the way of nothing that is not looked for there. */
async function allOf(library: ToolLibrary | undefined): Promise<readonly LibraryEntry[]> {
  try {
    await library?.refresh()
    const found = await library?.search({ limit: Infinity })
    return found?.hits.map(({ entry }) => entry) ?? []
  } catch {
    return []
  }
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
      fresh.set(ofWhat(unit), { ...unit, ...word })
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
): { readonly fresh: readonly Rejection[]; readonly both: readonly Rejection[] } {
  const fresh = newly(things, said, before, isBefore)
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
  const { fresh, both } = withNew(things, said, before, isBefore)
  const isFresh = (unit: Unit): boolean => fresh.some((each) => isSame(each, unit))
  // What is allowed is read against what the same call rejects: a folder can be out but for one of its sounds.
  const lifts = await Promise.all(allow.map((asked) => lifting(asked, both, known, isFresh)))
  const allowed = lifts.flatMap((each) => ('allowed' in each ? each.allowed : []))
  const { all, over } = allowing(allowed, both, { library, entries })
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
      if ('offered' in each) return notRejectedSaid(allow[index], each, outcome)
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
  const offered = lifts.flatMap((each) => ('offered' in each ? each.offered : []))
  // What this call writes in its place can be read from then on.
  const written = all.filter((each) => !before.includes(each))
  const unread = uncounted(missed, host, [...written, ...lost.map(({ unit }) => unit)])
  // Where nothing is rejected or lifted nothing is written, so it takes no turn and begins no folder.
  const isChanged = things.length + allowed.length > 0
  return {
    said: [...unreadSaid('rejections', unread), ...new Set(lines)],
    keep: isChanged
      ? () =>
          inTurn(records, () => keepRejections({ said, things, allowed, entries }, records, host))
      : nothingToKeep,
    again: [...allowed, ...offered].map(({ unit }) => unit),
  }
}

/** What was read of a call, and can be kept. */
interface Read {
  readonly said: SaidOfSounds
  readonly things: readonly Rejecting[]
  readonly allowed: readonly Allowed[]
  /** All that the library has. */
  readonly entries: readonly LibraryEntry[]
}

/** Keeps it with all that is kept by now: one call can have been kept since another was read. */
async function keepRejections(
  { said, things, allowed, entries }: Read,
  records: Records,
  host: ToolHost,
): Promise<readonly string[]> {
  const { library, works } = host
  const kept = await keptRejections(host)
  const before = kept.map(({ rejection }) => rejection)
  const isBefore = await beforeIn(things, before, works)
  const { fresh, both } = withNew(things, said, before, isBefore)
  const { all } = allowing(allowed, both, { library, entries })
  const names = new Set<string>()
  const roots = lazily(() => rootsOf(library))
  for (const each of all.filter((rejection) => !before.includes(rejection))) {
    names.add(ofWhat(each))
    const its = each.within === undefined ? each : asItLies(each, entries, roots())
    await records.keep('rejections', ofWhat(each), its as unknown as JsonObject)
  }
  for (const { name, rejection } of kept) {
    if (name === undefined || all.includes(rejection) || names.has(name)) continue
    await records.drop('rejections', name)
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
