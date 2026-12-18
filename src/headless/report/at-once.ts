// What of a report a listener minds at once. It is no problem, since it can be
// meant. But a report that has some of it does not end as if nothing were left
// to do: its first line names it, and its last one asks for an answer to it.

import { listed } from '../names'
import { isFine, isSeldom, type SaidBefore } from './score'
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
 * The codes of what a report has of it, in words, without those that the one
 * who listens has mostly not heard, or said of this very one that it is fine.
 * Nothing where it has none, and nothing while there are problems left to
 * answer, which come first.
 */
export function atOnceIn(
  { problems, remarks }: Report,
  before: SaidBefore = {},
): string | undefined {
  const codes = remarks
    .filter((its) => AT_ONCE.includes(its.code) && !isFine(its, before))
    .map(({ code }) => code)
    .filter((code) => !isSeldom(before.score?.[code]))
  const isLeft = problems.some((its) => !isFine(its, before))
  return isLeft || codes.length === 0 ? undefined : listed(codes)
}
