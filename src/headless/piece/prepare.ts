// What a piece comes to before any of it is made into sound: where everything
// lies in time, what each part plays, and what has to be rendered for it.

import { timelineOf } from './clock'
import { type Piece, type PieceGroup, type PieceSpace } from './format'
import { type Course, coursesOf } from './lanes'
import { perform, type PlayedPart } from './perform'
import { underFoot } from './ringing'
import { STOCK_DEVICES } from './sounds'
import { type Timeline } from './timeline'
import { type Work, workOf } from './work'

export interface PreparedPiece {
  readonly piece: Piece
  readonly timeline: Timeline
  readonly sampleRate: number
  /** The frames of one that loops. */
  readonly lap?: number
  readonly courses: readonly Course[]
  /** The parts that play something, each with its stretches. */
  readonly parts: readonly { readonly played: PlayedPart; readonly work: readonly Work[] }[]
  /** The groups that one of those parts is in. */
  readonly groups: readonly PieceGroup[]
  /** The spaces that one of those parts is sent to. */
  readonly spaces: readonly PieceSpace[]
}

export function prepare(
  piece: Piece,
  sampleRate: number,
  timeline = timelineOf(piece),
): PreparedPiece {
  const lap = piece.loop ? Math.round(timeline.seconds * sampleRate) : undefined
  const courses = coursesOf(piece, timeline, STOCK_DEVICES)
  const parts = perform(piece, timeline)
    .map((played) => ({ played, work: workIn({ piece, sampleRate, lap, courses }, played) }))
    .filter(({ work }) => work.length > 0)
  const groups = piece.groups.filter(({ name }) =>
    parts.some(({ played }) => played.part.group === name),
  )
  const spaces = piece.spaces.filter(({ name }) =>
    parts.some(({ played }) => played.part.sends.has(name)),
  )
  return { piece, timeline, sampleRate, lap, courses, parts, groups, spaces }
}

/** What has to be rendered of a part in a piece, from what it plays there. */
export function workIn(
  {
    piece: { seed },
    sampleRate,
    lap,
    courses,
  }: Pick<PreparedPiece, 'piece' | 'sampleRate' | 'lap' | 'courses'>,
  played: PlayedPart,
): Work[] {
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  return workOf(...underFoot(played, courses, lapSec), { sampleRate, seed, lapSec })
}
