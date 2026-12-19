// What the one who listens said of reports before, and what that changes in how
// the next one is told: how often they heard what a report says, and what of
// this one they said is fine. What is measured is held to the same limits.

import { listed } from '../names'
import { counted } from '../say'
import { timeOf } from './moments'
import { type Moment, type Problem, type ProblemCode, type Remark, type RemarkCode } from './types'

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

/** One of the bands that something is said of, where it is fine by them: all of that, or at one of its times. */
export interface FineBand {
  readonly band: string
  /** The version they said it of. */
  readonly of: string
  readonly at?: Moment
}

/** What they said before that a report goes by. */
export interface SaidBefore {
  /** How often the one who listens heard what reports before it said. */
  readonly score?: Score
  /**
   * Of which version they said that something is fine which is as it was then: at
   * one of its times, or without one at all of them. Undefined for all else.
   */
  readonly saidNo?: (its: Problem | Remark, at?: Moment) => string | undefined
  /**
   * The same of the bands that `lopsided` names, where those are several: a person
   * is asked about one of them alone.
   */
  readonly fineBands?: readonly FineBand[]
}

/**
 * Remarks in the order in which they are told: those that are mostly not heard
 * come after the others, and before a second one of a kind the first of each. A
 * problem keeps its place.
 */
export const inTurn = (remarks: readonly Remark[], score: Score = {}): readonly Remark[] =>
  [
    remarks.filter(({ code }) => !isSeldom(score[code])),
    remarks.filter(({ code }) => isSeldom(score[code])),
  ].flatMap((some) => {
    const firsts = new Set(new Map([...some].reverse().map((its) => [its.code, its])).values())
    return [...some.filter((its) => firsts.has(its)), ...some.filter((its) => !firsts.has(its))]
  })

/** What is said after such a remark: ` (heard 1 time in 5)`. Nothing after any other. */
export function seldomSaid(code: RemarkCode, score: Score = {}): string {
  const answers = score[code]
  if (!isSeldom(answers)) return ''
  const { heard, not } = answers
  return ` (heard ${counted(heard, 'time')} in ${heard + not})`
}

/** Whether all of something is fine by them. */
export const isFine = (its: Problem | Remark, { saidNo }: SaidBefore): boolean =>
  saidNo?.(its) !== undefined

const fineIn = (of: string, where = ''): string =>
  ` (the person said of ${of} that this is fine${where})`

/** What is said behind the name of something that is fine by them, and nothing behind any other. */
export function fineSaid(its: Problem | Remark, { saidNo }: SaidBefore): string {
  const of = saidNo?.(its)
  return of === undefined ? '' : fineIn(of)
}

/** What is said behind something that is told in full: the same, or at which of its times and in which of its bands it is fine by them. */
export function fineWhen(its: Problem | Remark, before: SaidBefore): string {
  if (isFine(its, before)) return fineSaid(its, before)
  const inBands = its.code === 'lopsided' ? before.fineBands : undefined
  const noes: readonly Partial<FineBand>[] =
    inBands ??
    (its.at ?? []).flatMap((at) => {
      const of = before.saidNo?.(its, at)
      return of === undefined ? [] : [{ of, at }]
    })
  return [...new Set(noes.map(({ of = '' }) => of))]
    .map((version) => {
      const those = noes.filter(({ of }) => of === version)
      const where = [...new Set(those.map(({ band }) => band))].map((band) => {
        const times = those.flatMap((each) =>
          each.band === band && each.at ? [timeOf(its.code, each.at)] : [],
        )
        return [
          ...(band === undefined ? [] : [`in ${band}`]),
          ...(times.length === 0 ? [] : [`at ${listed(times)}`]),
        ].join(' ')
      })
      return fineIn(version, ` ${listed(where)}`)
    })
    .join('')
}
