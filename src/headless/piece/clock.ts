// The clock of a piece: where everything in it lies in time once somebody plays
// it. All of its parts keep one, so it is made of what all of them play, and
// before anything is made of that.

import { bendTempo } from '../music/performing'
import { type Piece } from './format'
import { isSteady, pieceAt, playerOf, writtenBy } from './strikes'
import { Timeline } from './timeline'

/** Where a piece lies in time: as it is written, and with the give and take of a performance where it asks for one. */
export function timelineOf(piece: Piece): Timeline {
  const { form, loop, parts, performing } = piece
  const written = new Timeline(form, loop)
  if (performing === undefined) return written
  const players = parts.map((part) => ({
    ...playerOf(part),
    notes: writtenBy(piece, part, written).flatMap(({ strikes }) =>
      strikes.map(({ note }) => note),
    ),
  }))
  const bend = bendTempo(
    players.filter(({ notes }) => notes.length > 0),
    pieceAt(piece, written, performing),
  )
  if (bend.length === 0) return written
  return new Timeline(form, loop, (section) => (isSteady(piece, section) ? [] : bend))
}
