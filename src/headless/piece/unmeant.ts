// What a piece does that nobody meant, though every word of it can be read: a
// pedal that holds nothing, a row of cuts with holes in it, a recording that is
// started all over again by each note, a level that jumps at a bar line, a space
// that no move opens. It is known only once every part has been played, and is
// told here in one place, each kind by the module that finds it.

import { type FieldReader } from '../fields'
import { type Piece } from './format'
import { tellHoles } from './holes'
import { tellJumps } from './jumps'
import { tellLasting } from './lasting'
import { tellPedals } from './pedal'
import { type PlayedPart } from './perform'
import { tellShutSpaces } from './shut-spaces'
import { tellStruckWhole } from './struck-whole'
import { type Timeline } from './timeline'

/** Says all of it, in the order in which it is put right. */
export function tellUnmeant(
  piece: Piece,
  timeline: Timeline,
  played: readonly PlayedPart[],
  reader: FieldReader,
): void {
  tellPedals(piece, played, reader)
  tellLasting(played, reader)
  tellHoles(piece, timeline, reader)
  tellStruckWhole(played, reader)
  tellJumps(piece, timeline, played, reader)
  tellShutSpaces(piece, reader)
}
