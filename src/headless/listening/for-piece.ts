// Which of all that a person said bears on the piece in hand. They have spoken
// of many pieces, and whoever makes one has room to be told a few things: first
// what was said of that very piece in its earlier versions, then what was said of
// one of its title in another folder, which may be the same one and may not, then
// what is of the kinds of parts it has, and last what is of parts it has none of.

import { isJsonObject, type JsonObject } from '../../core/json'
import { groupOf, INSTRUMENT_ROLES, type Role, roleNamed } from '../piece/roles'
import { inSeries, isAsLate, type ListedWork, readWorkName } from '../tools/works'
import { type ReelTruth } from './kept'
import { knownIn, type Lesson, stillLiked } from './lessons'
import { isSpoiltHeard, settledReels } from './reel-answers'
import { blindWordsIn } from './said-no'
import {
  GONE,
  type HeardVersion,
  knownBy,
  lastOf,
  type MadeVersion,
  nameHeard,
  spokenOf,
  versionMade,
} from './spoken-of'
import { compared, isStill, once } from './standing'
import { byWork, type Liked, likedIn, type Turn, wordsIn } from './tally'
import { type Label, type Verdict } from './verdicts'
import { type SinceHeard } from './way'

/** The piece in hand, as far as it matters to what was said before. */
export interface InHand {
  /**
   * What it is known by in all its versions: by the name it has, and by that of
   * its title where something else has that one here.
   */
  readonly own: ReadonlySet<string>
  /** The version of it that it is made from, where it is made from one. */
  readonly from?: MadeVersion
  /** What the pieces of its title that were made in other folders are known by. */
  readonly elsewhere: ReadonlySet<string>
  readonly roles: readonly Role[]
  /** What else was made here, which can be less than what they spoke of: that may lie in another place. */
  readonly made: readonly Pick<ListedWork, 'name' | 'kind' | 'versions' | 'document'>[]
}

/**
 * What bears on a piece, apart for what was said of it, of the pieces of its
 * title that were made in other folders, and of all others.
 */
export interface Bearing<T> {
  readonly own: readonly T[]
  readonly elsewhere: readonly T[]
  readonly others: readonly T[]
}

type Kinds = ReadonlySet<string>

const kindsOf = (roles: readonly (Role | undefined)[]): Kinds =>
  new Set(roles.flatMap((role) => role ?? []).map(groupOf))

/** The kinds of parts that some words name. A kick and a snare are of one kind, the drums. */
const kindsNamed = (words: string): Kinds => kindsOf(words.split(/[^\p{L}\p{N}]+/u).map(roleNamed))

/** The kinds of parts a document has, as far as their names, their roles and their instruments tell. */
function kindsWritten({ parts }: JsonObject): Kinds {
  if (!isJsonObject(parts)) return new Set()
  return kindsOf(
    Object.entries(parts).map(([name, part]) => {
      const { role, sound } = isJsonObject(part) ? part : { role: undefined, sound: part }
      if (typeof role === 'string') return roleNamed(role)
      const its = typeof sound === 'string' ? INSTRUMENT_ROLES[sound] : undefined
      return roleNamed(name) ?? its
    }),
  )
}

/**
 * How near something said of other pieces is, by the kinds of parts it is of:
 * the lower the nearer. What names no kind can be of any.
 */
function distance(its: Kinds, kinds: Kinds): number {
  if (its.size === 0) return 1
  return [...its].some((kind) => kinds.has(kind)) ? 0 : 2
}

/** How alike the parts of some works are to those in hand, from 0 to 1: the most alike of them. What is in another folder is not known. */
function likenessIn({ made, roles }: InHand): (works: readonly string[]) => number {
  const kinds = kindsOf(roles)
  const all = new Map<string, number>()
  for (const { name, kind, document } of made) {
    if (kind !== 'piece') continue
    const its = kindsWritten(document)
    const shared = [...its].filter((each) => kinds.has(each)).length
    const { series } = inSeries(name)
    const likeness = shared / Math.max(1, new Set([...its, ...kinds]).size)
    all.set(series, Math.max(all.get(series) ?? 0, likeness))
  }
  return (works) => Math.max(0, ...works.map((work) => all.get(work) ?? 0))
}

/**
 * What they called wrong in the order in which it bears on a piece: `own` is
 * what they said of that very piece, `elsewhere` of those of its title in other
 * folders, and `others` all that has been said so far, of which what was said of
 * nothing else than these is left out. Of two that are as near, the one said
 * later comes first.
 */
export function lessonsFor(
  { own, elsewhere, others }: Bearing<Lesson>,
  inHand: InHand,
): Bearing<Lesson> {
  const kinds = kindsOf(inHand.roles)
  const likeness = likenessIn(inHand)
  const isUnsaid = ({ unsaidOf }: Lesson): number => (unsaidOf === undefined ? 0 : 1)
  const newestFirst = (one: Lesson, other: Lesson): number =>
    isUnsaid(one) - isUnsaid(other) || other.turn - one.turn
  const isOther = (work: string): boolean => !inHand.own.has(work) && !inHand.elsewhere.has(work)
  const isFar = ({ scope, parts, words, lately = '' }: Lesson): number =>
    // Three pieces bore out what holds anywhere.
    scope.of === 'piece'
      ? 0
      : distance(
          parts.length > 0 ? kindsOf(parts.map(roleNamed)) : kindsNamed(words ?? lately),
          kinds,
        )
  return {
    own: [...own].sort(newestFirst),
    elsewhere: [...elsewhere].sort(newestFirst),
    others: others
      .filter((lesson) => knownIn(lesson).some(isOther))
      .sort(
        (one, other) =>
          isFar(one) - isFar(other) ||
          other.standing - one.standing ||
          likeness(knownIn(other)) - likeness(knownIn(one)) ||
          other.turn - one.turn,
      ),
  }
}

/** Each of them once by its words: one message on many works is one liking. */
function onceEach(all: readonly Liked[]): Liked[] {
  const said = new Set<string>()
  return all.filter(({ sound, as, words = '' }) => {
    const key = JSON.stringify([sound, as, compared(words)])
    return !said.has(key) && said.add(key)
  })
}

/** Something they liked, with what is said behind the version where that is gone or this one is not made from it. */
export interface LikedBefore extends Liked {
  readonly aside?: string
}

/**
 * What they liked that bears on a piece: of that very piece and of those of its
 * title in other folders the newest first, and of others the nearest. Of a sound,
 * only where it was heard as a part the piece has. What they liked in a version
 * that this one is made from is there to be kept, and stands before what is in
 * none of these.
 */
export function likedFor(
  verdicts: readonly Verdict[],
  inHand: InHand,
  since: SinceHeard,
): Bearing<LikedBefore> {
  const kinds = kindsOf(inHand.roles)
  const likeness = likenessIn(inHand)
  // What they chose in a trial is for pieces. What they said of a sound that was made is of that alone,
  // and what they liked in a blind reel can be what was spoilt there on purpose.
  const all = stillLiked(verdicts, since.from).filter(
    (its) => !its.blind && ['piece', 'trial'].includes(spokenOf(its).kind),
  )
  const isOwn = (its: Verdict): boolean => inHand.own.has(knownBy(its))
  const isThere = (its: Verdict): boolean => inHand.elsewhere.has(knownBy(its))
  const bears = ({ as, words }: Liked): boolean =>
    as === undefined ? words !== undefined : kinds.has(groupOf(as))
  const isFar = ({ as, words = '' }: Liked): number =>
    as === undefined ? distance(kindsNamed(words), kinds) : 0
  const isAlike = ({ of, isElsewhere }: Liked): number =>
    isElsewhere ? 0 : likeness([inSeries(of).series])
  const said = new Set<string>()
  const isSaid = ({ words = '' }: Liked): boolean => said.has(compared(words))
  const from = (is: (verdict: Verdict) => boolean): Liked[] => {
    const its = onceEach(likedIn(all.filter(is)).filter(bears)).filter((each) => !isSaid(each))
    for (const { words = '' } of its) said.add(compared(words))
    return its
  }
  const asideOf = ({ work: of, digest }: Verdict): string => since.aside({ of, digest })
  // What this one is made from comes first, also where that is gone.
  const own = once(['', GONE, ...all.filter(isOwn).map(asideOf)]).flatMap((aside) =>
    from((its) => isOwn(its) && asideOf(its) === aside).map((its) => ({ ...its, aside })),
  )
  const elsewhere = from(isThere)
  const others = likedIn(all.filter((its) => !isOwn(its) && !isThere(its)))
    .filter((its) => bears(its) && !isSaid(its))
    .map((its) => ({ its, far: isFar(its), alike: isAlike(its) }))
    .sort((one, other) => one.far - other.far || other.alike - one.alike)
  return { own, elsewhere, others: onceEach(others.map(({ its }) => its)) }
}

/** A place of a blind reel at which they heard something wrong that nobody had put there. */
export interface HeardBlind extends HeardVersion {
  readonly truth: ReelTruth
}

/** Of all verdicts those on the piece in hand itself, in whichever version, and on the reels of it. */
export const saidOfOwn = (verdicts: readonly Verdict[], { own }: InHand): readonly Verdict[] =>
  verdicts.filter((its) => spokenOf(its).kind === 'piece' && own.has(knownBy(its)))

/**
 * Where they heard something wrong in blind reels of the piece in hand that was
 * not spoilt on purpose. Nobody asked them what it is, so it is no lesson. It is
 * of the last version they spoke of alone: what they say of a later one says how
 * the piece is by now. That is no word on a version that has nothing of the later
 * one. So of what this one is made from the last that they spoke of counts by
 * itself, and stands first.
 */
export function heardBlind(
  verdicts: readonly Verdict[],
  inHand: InHand,
  since: SinceHeard,
): HeardBlind[] {
  const versions = byWork(saidOfOwn(verdicts, inHand)).map((turns) => {
    const [{ verdict }] = turns
    const { work: of, digest } = verdict
    const isOnWay = since.of({ of, digest }) !== undefined
    const { turn } = turns[turns.length - 1]
    return { turns, turn, version: versionMade(verdict), isOnWay }
  })
  const those = [lastOf(versions.filter(({ isOnWay }) => isOnWay)), lastOf(versions)]
  return once(those).flatMap((its) => (its ? blindIn(its.turns) : []))
}

/**
 * The same of all that they said of one version, the newest first. A yes counts of
 * an ear that heard what was spoilt, and where they were asked about the same place
 * since, or called fine what the report says there, it is what they said then that counts.
 */
function blindIn(turns: readonly Turn[]): HeardBlind[] {
  const verdicts = turns.map(({ verdict }) => verdict)
  const words = wordsIn(turns)
  const fine = blindWordsIn(verdicts)(turns)
    .filter(({ word }) => !isStill(word, words))
    .map(({ answer }) => answer)
  const counted = new Set(
    settledReels(verdicts)
      .filter(isSpoiltHeard)
      .flat()
      .filter((answer) => !fine.includes(answer)),
  )
  const placeOf = ({ code, at }: Pick<Label, 'code' | 'at'>): string =>
    JSON.stringify([code, at?.seconds])
  const all = new Map<string, { readonly truth: ReelTruth; readonly turn: number } | undefined>()
  for (const { verdict, turn } of turns) {
    for (const answer of verdict.blind ?? []) {
      const { heard, truth } = answer
      if (truth && counted.has(answer)) all.set(placeOf(truth), heard ? { truth, turn } : undefined)
    }
    for (const label of verdict.labels) {
      if (label.number !== undefined && !label.aside) all.set(placeOf(label), undefined)
    }
  }
  return [...all.values()]
    .flatMap((its) => (its && its.truth.what !== 'spoilt' ? [its] : []))
    .sort((one, other) => other.turn - one.turn || one.truth.at.seconds - other.truth.at.seconds)
    .map(({ truth }) => {
      const [{ verdict }] = turns
      const { digest } = verdict
      return { of: nameHeard(verdict), ...(digest !== undefined && { digest }), truth }
    })
}

/**
 * How many versions of the piece in hand were made here since one that they
 * spoke of. Something was done after their word, and nobody knows if it helped.
 * Of a piece with another number in its title the folder tells that, which has
 * what was kept last first: what comes behind the one they spoke of was there.
 */
export function madeSince(version: string, { made }: InHand): number {
  const said = inSeries(version)
  const pieces = made.filter(({ kind }) => kind === 'piece')
  const at = pieces.findIndex(({ name }) => name === readWorkName(version).name)
  return (at < 0 ? pieces : pieces.slice(0, at + 1))
    .flatMap(({ name, versions }) => versions.map((each) => inSeries(`${name}@${each}`)))
    .filter((its) => isAsLate(its, said) && !isAsLate(said, its)).length
}
