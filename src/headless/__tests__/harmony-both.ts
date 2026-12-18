// What is told of the notes of a document in the two ways there are: before
// anything is rendered, and of the finished piece. The rules are the same, so
// a test of what they have to agree on asks both.

import { type JsonObject } from '../../core/json'
import { issueLine } from '../issues'
import { inline } from '../jobs'
import { checkPiece } from '../piece/check'
import { type PartSound } from '../piece/format'
import { outlinePiece } from '../report'
import { harmonyBefore } from '../report/harmony-before'
import { TONE_CODES } from '../report/harmony-groups'
import { type Problem, type Remark, type RemarkCode } from '../report/types'
import { sheetOf } from '../sheet'
import { finderOf } from './piece-support'
import { Reporter } from './report-support'

/** What a report says of notes for how they stand in the document, and of tones that are close and may be meant so. */
const OF_NOTES: readonly RemarkCode[] = [
  'wrong_notes',
  'rubbing_notes',
  'low_thirds',
  'muddy_pedal',
  'close_tones',
]

export interface ToldOfNotes {
  /** What is wrong with the tones. */
  readonly problems: readonly Problem[]
  /** What is worth a look in the notes besides. */
  readonly remarks: readonly Remark[]
}
type Telling = (document: JsonObject, ...sounds: readonly PartSound[]) => Promise<ToldOfNotes>

const ofNotes = (remarks: readonly Remark[]): Remark[] =>
  remarks.filter(({ code }) => OF_NOTES.includes(code))

const before: Telling = async (written, ...sounds) => {
  const { piece, document, issues } = await checkPiece(
    { title: 'A test', ...written },
    { finder: finderOf(...sounds) },
  )
  if (!piece || !document) throw new Error(issues.map(issueLine).join('\n'))
  const told = await harmonyBefore(piece, document, await sheetOf(piece), { workers: inline })
  return { problems: told.problems, remarks: ofNotes(outlinePiece(piece, told).remarks) }
}

const after: Telling = async (written, ...sounds) => {
  const { report } = await new Reporter(...sounds).of(written)
  const problems = report.problems.filter(({ code }) => TONE_CODES.some((each) => each === code))
  return { problems, remarks: ofNotes(report.remarks) }
}

/** For `describe.each`: how it is called, and who tells. */
export const BOTH = [
  ['before it is rendered', before],
  ['once it is rendered', after],
] as const

/** What is told in short: the code of each problem, and that of each remark in brackets. */
export const inShort = ({ problems, remarks }: ToldOfNotes): string[] => [
  ...problems.map(({ code }) => code),
  ...remarks.map(({ code }) => `(${code})`),
]
