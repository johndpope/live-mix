// A report read beside recordings that a person chose, and not beside an even
// mix. It is laid over a report that is finished: nothing is measured again.

import { type Report } from './types'

/** What a report is read beside, and where it lies outside of that. */
export interface ProfileReport {
  /** What a person calls the recordings. */
  readonly title: string
  /** How many they are. */
  readonly of: number
}

/** What the balance of a sound is told beside. */
export const besideWhat = (_report: Report): string => 'an even mix that is as loud'

/** What there is to say of the profile a report is read beside. */
export const profileLines = (_report: Report): readonly string[] => []
