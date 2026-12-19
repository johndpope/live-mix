// The clock of a piece: where everything in it lies in time once somebody plays
// it. All of its parts keep one, so it is made of what all of them play, and
// before anything is made of that.

import { bendTempo } from '../music/performing'
import { type Piece } from './format'
import { asWritten, isSteady, pieceAt, playerOf, writtenBy } from './strikes'
import { Timeline } from './timeline'

/**
 * Where a piece lies in time: as it is written, and with the give and take of
 * whoever performs it. Where it is `alike`, a section is played each time it
 * comes as it was the first time. That is how a game has it, round and round,
 * so nobody slows down there for an end, whatever the piece says of a loop. Nor
 * does anybody where it is `endless`, and each time of a section is its own there.
 */
export function timelineOf(piece: Piece, alike = false, endless = alike || piece.loop): Timeline {
  const { form, loop, parts } = piece
  const written = new Timeline(form, loop, undefined, alike)
  if (parts.every(({ performing }) => performing === undefined)) return written
  const players = parts.map((part) => ({
    ...playerOf(part),
    notes: asWritten(writtenBy(piece, part, written)),
  }))
  const bend = bendTempo(
    players.filter(({ notes }) => notes.length > 0),
    { ...pieceAt(piece, written), loop: endless },
  )
  if (bend.length === 0) return written
  return new Timeline(form, loop, (section) => (isSteady(piece, section) ? [] : bend), alike)
}
