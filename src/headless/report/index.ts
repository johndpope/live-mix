/**
 * What a finished sound is, in figures and in words: what is wrong with it
 * and what answers that, how loud it and each of its parts are, and what its
 * notes show. Whoever made it cannot hear it, and works from this.
 */

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun, type Workers, inline } from '../jobs'
import { type RenderedPiece } from '../piece/render'
import { loudnessOf } from '../piece/series'
import { type Timeline } from '../piece/timeline'
import { atFirstHearing, besideNoise } from './at-first-hearing'
import { begunInside } from './begun-inside'
import { clearnessOf } from './crowd'
import { drawnOf } from './drawn'
import { type Harmony, harmonyOf } from './harmony'
import { heardPiece, type HeardPiece } from './heard'
import { kicksIn } from './kicks'
import { type Left, leftOf } from './left'
import { isSilent, type MeasureJob, type SoundMeasures } from './measure'
import { type Claims, type Found, heardIn, withSections, withTimes, type Wrong } from './moments'
import { outlineOf } from './outline'
import { peaksOver } from './peaks'
import { pictureOf } from './picture'
import { problemsOf, soundProblems } from './problems'
import { remarksOf, soundRemarks } from './remarks'
import { aroundOf, roomsSaid } from './rooms'
import { hasRounds } from './rounds'
import { type PartRows, withItsSpaces } from './rows'
import { isHeard, rounded, roundedOr } from './say'
import { pieceSides, soundSides } from './sides'
import { triedIn } from './smaller-rooms'
import { toldIn, UNTOLD } from './told'
import { type PartReport, type PieceReport, type Remark, type Report, REPORT_FORMAT } from './types'
import { unseenOf } from './unseen'
import { wetSaid } from './wet'
import { stretchesOf, wholeOf } from './whole'

export { type Compared, compareReports, type PlayedAnew } from './compare'
export {
  type CueReport,
  type GameReport,
  type HeldDown,
  type HeldMoment,
  type LayerReport,
  type LineReport,
  type LoudMoment,
  type MusicReport,
  type PassageReport,
  type RoundReport,
} from './game'
export { gameProblems } from './game-problems'
export { type MeasureJob, type SoundMeasures } from './measure'
export { type Close } from './moments'
export { canSay, OF_A_SOUND, type ReportOn, reportOn } from './of-sound'
export { type Outline, outlinePiece } from './outline'
export { OVER_LOUDNESS, type ProfileReport } from './profile-figures'
export { type Answers, type Score } from './score'
export { asMade, withoutItsSides } from './sides-made-here'
export {
  BALANCE_BANDS,
  type MixOutline,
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
export { type Unseen, UNSEEN, UNSEEN_SHORT, type UnseenCode } from './unseen'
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

/** A report, and every stretch in which something it says holds, where the report itself keeps three at the most. */
export interface Everywhere extends Reported {
  readonly claims: Claims
}

/** The report on a piece. `document` is what it was made from, as `checkPiece` gave it back to be kept. */
export async function reportPiece(
  rendered: RenderedPiece,
  document: JsonObject,
  options: ReportOptions = {},
): Promise<Reported> {
  const { report, picture } = await reportEverywhere(rendered, document, options)
  return { report, picture }
}

/** The same with every stretch of what it says: a place that is to be clean has to lie outside all of them. */
export async function reportEverywhere(
  rendered: RenderedPiece,
  document: JsonObject,
  { workers = inline, ...run }: ReportOptions = {},
): Promise<Everywhere> {
  const { timeline, piece: asked } = rendered.prepared
  const { title, loop } = asked
  const measured = workers.run(
    'measure',
    { audio: rendered.audio, round: loop, closely: true, middle: hasRounds(rendered) },
    run,
  )
  // Measuring takes one thread. The tones are heard on the others meanwhile.
  const listen = (): Promise<Harmony> => harmonyOf(rendered, document, workers, run)
  const listening = isLoud(rendered.audio) ? listen() : undefined
  // Where measuring goes wrong, nobody asks for them any more.
  listening?.catch(() => undefined)
  const measures = await measured
  const heard = heardPiece(rendered, document, measures)
  const whole = wholeOf(measures)
  const piece = pieceOf(heard, await begunInside(heard), leftOf(heard))
  const harmony = isSilent(measures) ? undefined : await (listening ?? listen())
  const wet = await wetSaid(heard, piece, triedIn(rendered, workers, run))
  const claims = claimsOf(
    measures,
    [
      ...(harmony
        ? pieceSides(
            heard,
            whole,
            harmony.problems.map(({ its }) => its),
          )
        : []),
      ...problemsOf(heard),
      ...(harmony?.problems ?? []),
    ],
    whole.loudness === null
      ? []
      : besideNoise([
          ...atFirstHearing(heard),
          // A piece that drowns is heard as soon as that, though a long room can be meant.
          ...wet,
          ...remarksOf(heard, whole, piece, harmony ? toldIn(harmony.told) : UNTOLD),
          ...(harmony?.remarks ?? []),
        ]),
  )
  return {
    claims,
    report: {
      ...{ format: REPORT_FORMAT, title, ...saidOf(claims, timeline) },
      ...{ whole, piece: { ...piece, ...(harmony && { twelve: harmony.twelve }) } },
      unseen: unseenOf(rendered.parts, whole, harmony?.read ?? new Set()),
      ...creditsOf(rendered.parts.map(({ part }) => part.sound)),
    },
    picture: () => pictureOf(drawnOf(rendered, measures.bands)),
  }
}

/** Whether a sound is loud at any moment, so that it is hardly silent on the whole. */
const isLoud = ({ channels }: PlanarAudio): boolean =>
  channels.some((channel) => channel.some((value) => Math.abs(value) > LOUD))
const LOUD = 0.01

const claimsOf = (
  { whole: { seconds } }: SoundMeasures,
  wrong: readonly Wrong[],
  remarks: readonly Found<Remark>[],
): Claims => ({
  problems: wrong.flatMap((each) => (each.near ? [] : [heardIn(each, seconds)])),
  remarks: remarks.map((each) => heardIn(each, seconds)),
  close: wrong.flatMap((each) => (each.near ? [heardIn(each, seconds)] : [])),
})

/** What a report says, each with its worst times. */
const saidOf = (
  { problems, remarks, close }: Claims,
  timeline?: Timeline,
): Pick<Report, 'problems' | 'remarks' | 'close'> => ({
  // One of no part is of the sections that it names, or of all of the piece.
  problems: problems.map((each) =>
    each.its.parts ? withSections(each, timeline) : withTimes(each, timeline),
  ),
  remarks: remarks.map((each) => withSections(each, timeline)),
  close: close.map((each) => withTimes(each, timeline)),
})

export interface SoundOptions extends ReportOptions {
  /** Where it begins in the one it was cut out of, in seconds. Default: 0, for one that is whole. */
  readonly from?: number
  /** What a clock shows where it begins, for a time that is told in words. Default: 0, its own seconds. */
  readonly clockAt?: number
}

/** The report on any other sound: an effect, a file, a piece that was made elsewhere. */
export async function reportSound(
  title: string,
  sound: MeasureJob,
  { workers = inline, from = 0, clockAt = 0, ...run }: SoundOptions = {},
): Promise<Reported> {
  const measures = await workers.run('measure', sound, run)
  const whole = wholeOf(measures)
  const { audio } = sound
  const claims = claimsOf(
    measures,
    [...(isSilent(measures) ? [] : soundSides(whole, measures.whole)), ...soundProblems(measures)],
    isSilent(measures) ? [] : soundRemarks(measures, whole, { from, clockAt }),
  )
  return {
    report: {
      ...{ format: REPORT_FORMAT, title, ...saidOf(claims) },
      ...{ whole, stretches: stretchesOf(measures) },
    },
    picture: () => pictureOf({ title, audio, bands: measures.bands, sections: [], lanes: [] }),
  }
}

/** A report with nothing in it on how the sound ends: one that was cut stops where it was cut, and that is no fault of it. */
export function withoutItsEnd({ problems, remarks, close, ...report }: Report): Report {
  return {
    ...{ ...report, problems: problems.filter(({ code }) => code !== 'cut_ending') },
    ...(close && { close: close.filter(({ code }) => code !== 'cut_ending') }),
    remarks: remarks.filter(({ code }) => code !== 'sudden_end'),
  }
}

/** What is to be said wherever some sounds are heard, as the report on what plays them has it. */
export function creditsOf(sounds: Iterable<{ readonly credit?: string }>): Pick<Report, 'credits'> {
  const credits = [...new Set([...sounds].flatMap(({ credit }) => credit ?? []))]
  return credits.length > 0 ? { credits } : {}
}

/** How loud a part is with its spaces, where it is heard beside the `whole` through those alone. */
function throughSpaces(rows: PartRows, whole: number | null): Pick<PartReport, 'withSpaces'> {
  const withSpaces = loudnessOf(withItsSpaces(rows).power)
  const isHeardByItself = isHeard(roundedOr(loudnessOf(rows.power)), whole)
  if (isHeardByItself || !isHeard(roundedOr(withSpaces), whole)) return {}
  return { withSpaces: rounded(withSpaces) }
}

function pieceOf(
  heard: HeardPiece,
  inside: readonly (number | undefined)[],
  left: Left,
): PieceReport {
  const { rendered, measures, masking, places, crowds } = heard
  const { prepared, parts, heldDb, liftLostDb, overLoudness } = rendered
  const [peaks, kicks] = [peaksOver(heard), kicksIn(heard)]
  const outline = outlineOf(prepared.piece, prepared.timeline, parts)
  const around = aroundOf(heard)
  /** How loud the rooms are, where they give anything back. */
  const roomsIn = (from?: number, to?: number): Pick<PieceReport, 'rooms'> => {
    const rooms = roomsSaid(around, from, to)
    return rooms ? { rooms } : {}
  }
  return {
    ...outline,
    limited: rounded(heldDb),
    liftLost: rounded(liftLostDb),
    overLoudness: overLoudness === null ? null : rounded(overLoudness),
    ...left.piece,
    ...roomsIn(),
    sections: outline.sections.map((section, index) => {
      const { from, to } = places[index]
      const whole = loudnessOf(measures.power, from, to)
      const levels = masking.parts.flatMap(({ part: { part }, power }) =>
        section.parts.includes(part.name)
          ? [[part.name, roundedOr(loudnessOf(power, from, to) - whole)] as const]
          : [],
      )
      return {
        ...{ ...section, loudness: roundedOr(whole), levels: Object.fromEntries(levels) },
        ...left.sections[index],
        ...roomsIn(from, to),
      }
    }),
    parts: outline.parts.map((part, index) => ({
      ...part,
      loudness: roundedOr(loudnessOf(masking.parts[index].power)),
      ...throughSpaces(masking.parts[index], roundedOr(measures.whole.integratedLufs)),
      heard: rounded(clearnessOf(crowds, index)),
      ...(peaks[index] && { peaks: peaks[index] }),
      ...(kicks[index] && { kick: kicks[index] }),
      ...(inside[index] !== undefined && { inside: inside[index] }),
      ...left.parts[index],
    })),
  }
}
