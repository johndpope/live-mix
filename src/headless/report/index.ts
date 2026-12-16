/**
 * What a finished sound is, in figures and in words: what is wrong with it
 * and what answers that, how loud it and each of its parts are, and what its
 * notes show. Whoever made it cannot hear it, and works from this.
 */

import { type JsonObject } from '../../core/json'
import { type JobRun, type Workers, inline } from '../jobs'
import { type RenderedPiece } from '../piece/render'
import { loudnessOf } from '../piece/series'
import { clearnessOf } from './crowd'
import { drawnOf } from './drawn'
import { heardPiece, type HeardPiece } from './heard'
import { type MeasureJob } from './measure'
import { outlineOf } from './outline'
import { pictureOf } from './picture'
import { problemsOf, soundProblems } from './problems'
import { remarksOf, soundRemarks } from './remarks'
import { rounded, roundedOr } from './say'
import { type PieceReport, type Report, REPORT_FORMAT } from './types'
import { unseenOf } from './unseen'
import { stretchesOf, wholeOf } from './whole'

export { compareReports } from './compare'
export { type MeasureJob, type SoundMeasures } from './measure'
export { type Close } from './moments'
export { OF_A_SOUND } from './of-sound'
export { type Outline, outlinePiece } from './outline'
export { type ProfileReport } from './profile'
export { type Answers, type Score } from './score'
export {
  BALANCE_BANDS,
  type Moment,
  type NoteReport,
  type PartOutline,
  type PartReport,
  type PieceOutline,
  type PieceReport,
  type Problem,
  type ProblemCode,
  PROBLEMS,
  type Remark,
  type RemarkCode,
  REMARKS,
  type Report,
  type SectionOutline,
  type SectionReport,
  type WholeReport,
} from './types'
export { type Unseen, UNSEEN, type UnseenCode } from './unseen'
export { outlineText, reportText, type WordsOptions } from './words'

export interface ReportOptions extends JobRun {
  /** Who measures it. Default: the calling thread. */
  readonly workers?: Workers
}

export interface Reported {
  readonly report: Report
  /** Draws what was made beside what was measured of it, as the bytes of a PNG file. */
  readonly picture: () => Promise<Uint8Array>
}

/** The report on a piece. `document` is what it was made from, as `checkPiece` gave it back to be kept. */
export async function reportPiece(
  rendered: RenderedPiece,
  document: JsonObject,
  { workers = inline, ...run }: ReportOptions = {},
): Promise<Reported> {
  const { title, loop } = rendered.prepared.piece
  const measures = await workers.run('measure', { audio: rendered.audio, round: loop }, run)
  const heard = heardPiece(rendered, document, measures)
  const whole = wholeOf(measures)
  const piece = pieceOf(heard)
  return {
    report: {
      ...{ format: REPORT_FORMAT, title, problems: problemsOf(heard) },
      remarks: whole.loudness === null ? [] : remarksOf(heard, whole, piece),
      ...{ whole, piece, unseen: unseenOf(rendered.parts, whole) },
      ...creditsOf(rendered.parts.map(({ part }) => part.sound)),
    },
    picture: () => pictureOf(drawnOf(rendered, measures.bands)),
  }
}

/** The report on any other sound: an effect, a file, a piece that was made elsewhere. */
export async function reportSound(
  title: string,
  sound: MeasureJob,
  { workers = inline, ...run }: ReportOptions = {},
): Promise<Reported> {
  const measures = await workers.run('measure', sound, run)
  const whole = wholeOf(measures)
  const { audio } = sound
  return {
    report: {
      ...{ format: REPORT_FORMAT, title, problems: soundProblems(measures) },
      remarks: measures.whole.silent ? [] : soundRemarks(measures, whole),
      ...{ whole, stretches: stretchesOf(measures) },
    },
    picture: () => pictureOf({ title, audio, bands: measures.bands, sections: [], lanes: [] }),
  }
}

/** What is to be said wherever some sounds are heard, as the report on what plays them has it. */
export function creditsOf(sounds: Iterable<{ readonly credit?: string }>): Pick<Report, 'credits'> {
  const credits = [...new Set([...sounds].flatMap(({ credit }) => credit ?? []))]
  return credits.length > 0 ? { credits } : {}
}

function pieceOf({ rendered, measures, masking, places, crowds }: HeardPiece): PieceReport {
  const { prepared, parts, heldDb, overLoudness } = rendered
  const outline = outlineOf(prepared.piece, prepared.timeline, parts)
  return {
    ...outline,
    limited: rounded(heldDb),
    overLoudness: overLoudness === null ? null : rounded(overLoudness),
    sections: outline.sections.map((section, index) => {
      const { from, to } = places[index]
      const whole = loudnessOf(measures.power, from, to)
      const levels = masking.parts.flatMap(({ part: { part }, power }) =>
        section.parts.includes(part.name)
          ? [[part.name, roundedOr(loudnessOf(power, from, to) - whole)] as const]
          : [],
      )
      return { ...section, loudness: roundedOr(whole), levels: Object.fromEntries(levels) }
    }),
    parts: outline.parts.map((part, index) => ({
      ...part,
      loudness: roundedOr(loudnessOf(masking.parts[index].power)),
      heard: rounded(clearnessOf(crowds, index)),
    })),
  }
}
