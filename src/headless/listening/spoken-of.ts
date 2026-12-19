// What a person spoke of, told apart from everything that has its name. Their
// words are kept for all that they ever hear, and names are given by each folder
// to what lies in it. So a sound can have the name of a piece, and a piece in
// another folder the name of this one. What a word is on is its kind, the folder
// and the name together, and never the name alone.

import { type InSeries, inSeries, readWorkName, type WorkKind } from '../tools/works'
import { type Verdict } from './verdicts'

/** What can be spoken of: what is made here, and what a reel can be cut from besides: a file, or a sound of the library. */
export type HeardKind = WorkKind | 'file'

/** What a verdict is on, beside one folder. `whose` works it out for all of them. */
export interface SpokenOf {
  readonly kind: HeardKind
  /** The mark of the folder it is in, where that is another one, and empty where nobody knows which. */
  readonly elsewhere?: string
  /** It is of this folder and there no more. Asked only where that can change which of their words is the last. */
  readonly isThrownAway?: true
}

/** A version that something was said of. */
export interface HeardVersion {
  /** Its name, which another one can have in another folder, or here once it was thrown away. */
  readonly of: string
  /** What tells its document from that of any other one. Absent where nobody knows. */
  readonly digest?: string
  readonly isElsewhere?: true
}

/** What a name says of the kind of what has it: with no version in it that was not made here. Undefined for all else. */
export const kindNamed = (name: string): HeardKind | undefined =>
  readWorkName(name).version === undefined ? 'file' : undefined

/**
 * Of what kind the thing is that a verdict is on, as far as it says so. An
 * answer to a reel is on what that was cut from. Undefined for one from before
 * a reel said what that is.
 */
export const kindSaid = ({ kind, reel, work }: Verdict): HeardKind | undefined =>
  kind === 'reel' ? (reel?.kind ?? kindNamed(work)) : kind

/** What a verdict is on. One that was held against no folder is on something of this one. */
export const spokenOf = (verdict: Verdict): SpokenOf =>
  verdict.on ?? { kind: kindSaid(verdict) ?? 'piece' }

/**
 * What they heard, by the name to speak of it by. An answer to a reel is on what
 * that was cut from, and of a sound in several variations that is one of them.
 */
export const nameHeard = ({ kind, of, work, reel }: Verdict): string =>
  kind === 'reel' ? (reel?.of ?? work) : of

/**
 * A verdict as it would be if what they heard had the name of its work: one on
 * a single variation of a sound is then on all of them.
 */
export const asOnAll = (verdict: Verdict): Verdict => {
  const { kind, of, work, reel } = verdict
  return {
    ...verdict,
    of: kind === 'reel' ? of : work,
    ...(reel && { reel: { ...reel, of: work } }),
  }
}

export const isElsewhere = (verdict: Verdict): boolean => spokenOf(verdict).elsewhere !== undefined

/**
 * The same as a field of what is worked out of a verdict, which has none for what
 * is of this folder. A trial of which nobody knows the folder can have been thrown
 * away, and then it is in none.
 */
export function elsewhereIn(verdict: Verdict): { readonly isElsewhere?: true } {
  const { kind, elsewhere } = spokenOf(verdict)
  const isThere = kind === 'trial' ? Boolean(elsewhere) : elsewhere !== undefined
  return isThere ? { isElsewhere: true } : {}
}

/** What was heard, and what tells it from another one of its name. */
export function heardOf({ verdict }: { readonly verdict: Verdict }): HeardVersion {
  const { digest } = verdict
  return {
    of: nameHeard(verdict),
    ...(digest !== undefined && { digest }),
    ...elsewhereIn(verdict),
  }
}

/**
 * What everything of one title is known by, in all its versions: a piece of this
 * folder by its name, and all else by its kind and its folder as well. No name
 * has the signs in it that those are written with. A file has no version, and is
 * known by what is in it, or by its place where nobody knows that.
 */
export function knownBy(verdict: Verdict): string {
  const { kind, elsewhere } = spokenOf(verdict)
  const { work, digest = work } = verdict
  if (kind === 'file') return JSON.stringify([kind, digest])
  const { series } = inSeries(work)
  return kind === 'piece' && elsewhere === undefined
    ? series
    : JSON.stringify([kind, elsewhere, series])
}

// --- Which of them was made later ------------------------------------------------------------------

/** Which version of its title something is, and whether it is there no more. */
export interface MadeVersion extends InSeries {
  readonly isThrownAway?: true
}

export const versionMade = (verdict: Verdict): MadeVersion => ({
  ...inSeries(verdict.work),
  ...(spokenOf(verdict).isThrownAway && { isThrownAway: true }),
})

/**
 * Whether one version of a work was made after another one, as far as their
 * numbers tell. A number is given again once its version was thrown away. So what
 * is there was made after all that had its number or a lower one, and of what is
 * not nobody knows what came before it. Nor does a number in a title tell: the
 * first piece of a set can be made again once the last one is there.
 */
export const isMadeAfter = (one: MadeVersion, other: MadeVersion): boolean =>
  one.number === other.number &&
  other.version > 0 &&
  !one.isThrownAway &&
  (one.version > other.version || (one.version === other.version && other.isThrownAway === true))

/** Whether two of them are the very same one, and not one that has the number of the other by now. */
export const isOneVersion = (one: MadeVersion, other: MadeVersion): boolean =>
  one.number === other.number &&
  one.version === other.version &&
  one.isThrownAway === other.isThrownAway

/** The version of a work that the next one is made from. */
export interface MadeFrom {
  /** What all versions of that work are called. */
  readonly series: string
  /** Whether that version has in it what another one has. */
  readonly has: (its: HeardVersion) => boolean
}

/** Whether one version is what another one is made from, or was made before that. */
export const isBehind = (one: MadeVersion, from: MadeVersion): boolean =>
  isOneVersion(one, from) || isMadeAfter(from, one)

/**
 * Which of some words on one work counts as the last one. It is on the version
 * that was made last, whichever they spoke of last, and between two of which
 * nobody knows which was made later it is the one that was said later.
 */
export const lastOf = <T extends { readonly turn: number; readonly version: MadeVersion }>(
  all: readonly T[],
): T | undefined => {
  // Where any of them was made after one, the last of those that are there was.
  const newest = new Map<number, MadeVersion>()
  for (const { version } of all.filter((its) => !its.version.isThrownAway)) {
    const last = newest.get(version.number)
    if (!last || version.version > last.version) newest.set(version.number, version)
  }
  const isOld = ({ version }: T): boolean => {
    const last = newest.get(version.number)
    return last !== undefined && isMadeAfter(last, version)
  }
  return all
    .filter((one) => !isOld(one))
    .sort((one, other) => one.turn - other.turn)
    .at(-1)
}

/** What is said behind the name of something, which without that would be read as the name of what is here. */
export const whereItIs = (its: { readonly isElsewhere?: boolean }): string =>
  its.isElsewhere ? ' in another folder' : ''

/** The same behind the name of what is not here any more, where another one can have that. */
export const GONE = ' (thrown away since)'
