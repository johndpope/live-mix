// How often the one who listens heard what a report says, and what that
// changes in how the next one is told. It moves an order and nothing else: a
// problem keeps its place, and what is measured is held to the same limits.

import { counted } from '../say'
import { type ProblemCode, type Remark, type RemarkCode } from './types'

/** How often they heard it where a report said it, and how often they did not. Who said nothing of it is not counted. */
export interface Answers {
  readonly heard: number
  readonly not: number
}

/** The answers there are to each code, one for each work. */
export type Score = Readonly<Partial<Record<ProblemCode | RemarkCode, Answers>>>

/** With fewer answers than this nothing is changed by them. A choice: three can agree by chance. */
const ENOUGH = 4
/** The share of its answers in which a remark is heard at most to be told after the others. A choice as well. */
const SELDOM = 1 / 4

/** Whether there are enough answers to go by, and few of them say that it was heard. */
export const isSeldom = (answers: Answers | undefined): answers is Answers => {
  if (!answers) return false
  const all = answers.heard + answers.not
  return all >= ENOUGH && answers.heard <= SELDOM * all
}

/** Remarks in the order in which they are told: those that are mostly not heard come after the others. */
export const inTurn = (remarks: readonly Remark[], score: Score = {}): readonly Remark[] => [
  ...remarks.filter(({ code }) => !isSeldom(score[code])),
  ...remarks.filter(({ code }) => isSeldom(score[code])),
]

/** What is said after such a remark: ` (heard 1 time in 5)`. Nothing after any other. */
export function seldomSaid(code: RemarkCode, score: Score = {}): string {
  const answers = score[code]
  if (!isSeldom(answers)) return ''
  const { heard, not } = answers
  return ` (heard ${counted(heard, 'time')} in ${heard + not})`
}
