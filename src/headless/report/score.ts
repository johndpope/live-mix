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

/**
 * What they said of something, of the version that is named here: of all of it, or
 * of one of its times or of its bands alone. Of a section that it is in and has no
 * time in, the time is no number.
 */
export interface SaidOf {
  readonly of: string
  readonly at?: Moment
  readonly band?: string
}

/** One of the bands that something is said of, where it is fine by them: all of that, or at one of its times. */
export interface FineBand extends SaidOf {
  readonly band: string
}

/** What they said before that a report goes by. */
export interface SaidBefore {
  /** How often the one who listens heard what reports before it said. */
  readonly score?: Score
  /** What they heard of something that is there as it was then. Nothing of all else. */
  readonly saidYes?: (its: Problem | Remark) => readonly SaidOf[]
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
  /**
   * Whether a text has no room for the places of what they heard, and names one version of
   * each. What is only fine by them in places has the times of those then, and no bars.
   */
  readonly isWithoutPlaces?: boolean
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

const yesesTo = (its: Problem | Remark, { saidYes }: SaidBefore): readonly SaidOf[] =>
  saidYes?.(its) ?? []

/** Whether they heard something, or some of it, and it is there as it was. */
export const isConfirmed = (its: Problem | Remark, before: SaidBefore): boolean =>
  yesesTo(its, before).length > 0

/** Whether all of something is fine by them. */
export const isFine = (its: Problem | Remark, { saidNo }: SaidBefore): boolean =>
  saidNo?.(its) !== undefined

const fineIn = (of: string, where = ''): string =>
  ` (the person said of ${of} that this is fine${where})`

/** What is behind "fine" where it is not all of it. */
const fineAt = (where: string): string => (where.startsWith('here') ? `, ${where}` : ` ${where}`)

/** What they said of each version by itself. */
const byVersion = (all: readonly SaidOf[]): readonly (readonly [string, readonly SaidOf[]])[] =>
  [...new Set(all.map(({ of }) => of))].map(
    (version) => [version, all.filter(({ of }) => of === version)] as const,
  )

/**
 * Where that is: in which bands, at which times, and in which sections that have none. Nothing
 * for all of it. A time is that of the piece in hand and not of the version they spoke of, in
 * which the same can have come elsewhere, so it says "here".
 */
function whereSaid(
  code: (Problem | Remark)['code'],
  all: readonly SaidOf[],
  { isWithoutPlaces = false }: SaidBefore,
): string {
  const bands = [...new Set(all.map(({ band }) => band))]
  const where = bands.map((band) => {
    const places = all.flatMap((each) => (each.band === band && each.at ? [each.at] : []))
    const timed = places.filter(({ seconds }) => !Number.isNaN(seconds))
    const times = timed
      .map((at) => timeOf(code, at))
      .map((time) => (isWithoutPlaces ? time.replace(/ \(bar .*\)$/, '') : time))
    const sections = places.flatMap((at) => (timed.includes(at) ? [] : (at.section ?? [])))
    const there = [
      ...(times.length === 0 ? [] : [`here at ${listed(times)}`]),
      ...(sections.length === 0 ? [] : [`in ${listed(sections)}`]),
    ]
    return [
      ...(band === undefined ? [] : [`in ${band}`]),
      ...(there.length === 0 ? [] : [listed(there)]),
    ].join(' ')
  })
  return listed(where)
}

const heardSaid = (all: readonly string[]): string =>
  ` (the person heard this ${all.join(', and ')})`

/** What is said behind the name of something that they heard or that is fine by them, and nothing behind any other. */
export function saidShort(its: Problem | Remark, before: SaidBefore): string {
  const [heard] = yesesTo(its, before)
  if (heard) return heardSaid([`in ${heard.of}`])
  const of = before.saidNo?.(its)
  return of === undefined ? '' : fineIn(of)
}

/** What they said no to of something that is not fine as a whole: at which of its times, or in which of its bands. */
function noesTo(its: Problem | Remark, before: SaidBefore): readonly SaidOf[] {
  if (its.code === 'lopsided' && before.fineBands) return before.fineBands
  return (its.at ?? []).flatMap((at) => {
    const of = before.saidNo?.(its, at)
    return of === undefined ? [] : [{ of, at }]
  })
}

/**
 * What is said behind something that is told in full: where they heard it and
 * where it is fine by them, each with the version they said it of, and with no
 * place where that is all of it.
 */
export function saidWhen(its: Problem | Remark, before: SaidBefore): string {
  if (isFine(its, before)) return saidShort(its, before)
  const [yeses, noes] = [yesesTo(its, before), noesTo(its, before)]
  if (yeses.length > 0 && before.isWithoutPlaces) {
    return heardSaid([`in ${yeses[0].of}`, ...(noes.length > 0 ? ['some of it is fine'] : [])])
  }
  const told = (all: readonly SaidOf[]) =>
    byVersion(all).map(([of, those]) => ({ of, where: whereSaid(its.code, those, before) }))
  const [heard, fine] = [told(yeses), told(noes)]
  if (heard.length === 0) return fine.map(({ of, where }) => fineIn(of, fineAt(where))).join('')
  return heardSaid([
    ...heard.map(({ of, where }) => `in ${of}${where === '' ? '' : `, ${where}`}`),
    ...fine.map(({ of, where }) => `said of ${of} that it is fine${fineAt(where)}`),
  ])
}
