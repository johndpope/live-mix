// What a person spoke of, told apart from everything that has its name. Their
// words are kept for all that they ever hear, and names are given by each folder
// to what lies in it. So a sound can have the name of a piece, and a piece in
// another folder the name of this one. What a word is on is its kind, the folder
// and the name together, and never the name alone.

import { inSeries, readWorkName, type WorkKind } from '../tools/works'
import { type Verdict } from './verdicts'

/** What can be spoken of: what is made here, and what a reel can be cut from besides: a file, or a sound of the library. */
export type HeardKind = WorkKind | 'file'

/** What a verdict is on, beside one folder. `whose` works it out for all of them. */
export interface SpokenOf {
  readonly kind: HeardKind
  /** The mark of the folder it is in, where that is another one, and empty where nobody knows which. */
  readonly elsewhere?: string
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

/** What is said behind the name of something, which without that would be read as the name of what is here. */
export const whereItIs = (its: { readonly isElsewhere?: boolean }): string =>
  its.isElsewhere ? ' in another folder' : ''
