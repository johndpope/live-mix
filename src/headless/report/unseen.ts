// What a report did not look at. It says nothing of that by itself, and to say
// nothing reads like a yes.

import { type Report } from './types'

/** What can be left unlooked at, and what each of them means. */
export const UNSEEN = {
  recorded_notes:
    'What is played in a recording was not read, so its notes were held against nothing.',
} as const

export type UnseenCode = keyof typeof UNSEEN

/** Something that was not looked at. */
export interface Unseen {
  readonly code: UnseenCode
  /** The parts it is true of, where it is not true of all. */
  readonly parts?: readonly string[]
}

/** What was not looked at, in the words of a report. */
export const unseenLines = (_report: Report): readonly string[] => []
