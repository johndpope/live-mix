// What of a report comes before all else that is worth a look. The one is what
// they heard before. The other is what a listener minds at once. That is no
// problem, since it can be meant. But a report that has some of either does not
// end as if nothing were left to do: its first line names it, and its last one
// asks for an answer to it.

import { isConfirmed, isFine, isSeldom, type SaidBefore } from './score'
import { type RemarkCode, type Report } from './types'

export const AT_ONCE: readonly RemarkCode[] = [
  'ringing_stroke',
  'held_noise',
  'off_the_beat',
  'no_figure',
  'bare',
  'hollow',
  'bare_tone',
]

/**
 * The codes of what a report has of it, each of them once, without those that the
 * one who listens has mostly not heard, or said of this very one that it is fine.
 * What they heard is named by itself, whatever else has that code. None while
 * there are problems left to answer, which come first.
 */
export function atOnceIn(report: Report, before: SaidBefore = {}): readonly RemarkCode[] {
  const { problems, remarks } = report
  if (problems.some((its) => !isFine(its, before))) return []
  const heard = heardBeforeIn(report, before)
  const codes = remarks
    .filter((its) => AT_ONCE.includes(its.code) && !isFine(its, before))
    .map(({ code }) => code)
    .filter((code) => !heard.includes(code) && !isSeldom(before.score?.[code]))
  return [...new Set(codes)]
}

/** The codes of the remarks that they heard before and that are there as they were, each of them once. */
export const heardBeforeIn = (
  { remarks }: Report,
  before: SaidBefore = {},
): readonly RemarkCode[] => [
  ...new Set(remarks.filter((its) => isConfirmed(its, before)).map(({ code }) => code)),
]
