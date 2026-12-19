// What a fault is. One takes a finished piece and gives back a change that
// makes it worse, as a model would send one. It knows nothing of how a report
// finds it, so the report is measured with the same faults that a person is
// asked about.

import { type JsonObject } from '../../core/json'
import { type ProblemCode, type RemarkCode, type Report } from '../report'

/** A finished piece as a fault needs it: the document it is kept with, and its report. */
export interface FinishedPiece {
  readonly document: JsonObject
  readonly report: Report
}

/** A fault in a piece. */
export interface Planted {
  /** What it changes, as `changePiece` takes a change. */
  readonly change: JsonObject
  /** What was done and how strong, for whoever is asked whether they heard it. */
  readonly said: string
}

/** Something that can be done to a finished piece to make it worse. */
export interface Fault {
  readonly name: string
  /** What it is, with nothing of how strong: `a part turned down`. */
  readonly said: string
  /**
   * What it is done to: to all that a part plays, to one place in it, so that
   * it is over sooner, or to the piece as a whole. The first two are heard in
   * the bars where that plays, and all others are as they were. They move no
   * bar, but for a wrong note in a piece that somebody plays: a hand gives and
   * takes time by what it plays, so another note there can move all that comes
   * after it. One that no single place gives away is of the whole too: a part
   * that is gone, or a bar that is heard for the fourth time, is missed only by
   * whoever knows the rest.
   */
  readonly of: 'part' | 'place' | 'whole'
  /** What its strength counts: `dB`. */
  readonly unit: string
  /** The weakest first. */
  readonly strengths: readonly [number, number, number, number]
  /** What a report says where it finds it: one of these. Empty where nothing looks for it. */
  readonly raises: readonly (ProblemCode | RemarkCode)[]
  /**
   * Plants it so strong. `pick`, a whole number from 0, is where in the piece
   * the first place that it fits is looked for: another number finds another
   * place where there is one. Nothing where it fits none.
   */
  readonly plant: (piece: FinishedPiece, strength: number, pick: number) => Planted | undefined
}

/** The first of `all` from the one that `pick` counts to, and round to the start, that comes to something. */
export function firstFrom<T, R>(
  all: readonly T[],
  pick: number,
  read: (one: T) => R | undefined,
): R | undefined {
  for (let n = 0; n < all.length; n += 1) {
    const found = read(all[(pick + n) % all.length])
    if (found !== undefined) return found
  }
  return undefined
}
