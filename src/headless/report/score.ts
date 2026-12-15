// How often the one who listens heard what a report says, and what that
// changes in how the next one is told.

import { type ProblemCode, type Remark, type RemarkCode } from './types'

/** How often they heard it where a report said it, and how often they did not. Who said nothing of it is not counted. */
export interface Answers {
  readonly heard: number
  readonly not: number
}

/** The answers there are to each code. */
export type Score = Readonly<Partial<Record<ProblemCode | RemarkCode, Answers>>>

/** Remarks in the order in which they are told, with what the score has to say in their words. */
export const inTurn = (remarks: readonly Remark[], _score: Score | undefined): readonly Remark[] =>
  remarks
