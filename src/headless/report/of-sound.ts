// What a report can say of what it is on. Of a sound that is no piece, which is
// an effect, a file or a stretch of either, nobody knows its parts, its sections
// and its notes, so nothing can be said that is of those. Of a rehearsal it is
// known what the game did in it, and that is said of nothing else.

import { type ProblemCode, type RemarkCode, type Report } from './types'
import { type UnseenCode } from './unseen'

/**
 * Every code there is for a sound without a piece: what is measured in it alone,
 * what is said where it is read beside recordings, and what nothing looks at
 * though it can be true of it.
 */
export const OF_A_SOUND: readonly (ProblemCode | RemarkCode | UnseenCode)[] = [
  'silent',
  'clipped',
  'cut_ending',
  'one_sided',
  'gone_in_mono',
  'silence_before',
  'silence_inside',
  'over_full_scale',
  'lopsided',
  'dark',
  'narrow',
  'sudden_end',
  'material',
]
/** Every code for what a game does in a rehearsal. */
const OF_A_GAME: readonly (ProblemCode | RemarkCode)[] = [
  'missing',
  'never_heard',
  'covered_line',
  'held_down',
  'cut_music',
  'gap_in_music',
  'as_made',
]
/** What is said of how a sound ends. A rehearsal is cut where its time is over, and that is no fault of it. */
const OF_AN_END: readonly (ProblemCode | RemarkCode)[] = ['cut_ending', 'sudden_end']

/** What is said of its two sides. Things stand in a game where they stand. */
const OF_ITS_SIDES: readonly (ProblemCode | RemarkCode)[] = ['one_sided', 'gone_in_mono']

/** What a report is on: a piece that was made here, a rehearsal of a game, or any other sound. */
export type ReportOn = 'piece' | 'game' | 'sound'

export const reportOn = ({ piece, game }: Pick<Report, 'piece' | 'game'>): ReportOn =>
  piece ? 'piece' : game ? 'game' : 'sound'

/** Whether a report on this can say a code, or say of it that nothing looks for it. */
export function canSay(on: ReportOn, code: string): boolean {
  const isIn = (codes: readonly string[]): boolean => codes.includes(code)
  switch (on) {
    case 'piece':
      return !isIn(OF_A_GAME)
    case 'game':
      // Its two sides are not told of, so what one speaker leaves of it is still for a person to say.
      return (
        isIn(OF_A_GAME) ||
        code === 'one_speaker' ||
        (isIn(OF_A_SOUND) && !isIn(OF_AN_END) && !isIn(OF_ITS_SIDES))
      )
    case 'sound':
      return isIn(OF_A_SOUND)
  }
}
