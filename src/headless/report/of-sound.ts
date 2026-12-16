// What a report can say of a sound that is no piece: an effect, a file, or a
// stretch of either. Nobody knows its parts, its sections and its notes, so
// nothing can be said that is of those.

import { type ProblemCode, type RemarkCode } from './types'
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
  'silence_before',
  'silence_inside',
  'over_full_scale',
  'lopsided',
  'dark',
  'narrow',
  'sudden_end',
  'one_speaker',
  'material',
]
