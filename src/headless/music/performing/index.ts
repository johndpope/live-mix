// How a part is performed: when each of its notes is really struck, how long
// it is held and how hard, and how the beat of the whole piece gives and takes.
// What is written is made into notes first. They come through here before
// anything else is made of them, so phrases, bows and what rings on all follow
// the time that is given to a note here.
//
// Written notes are exact and no player is. What is put back here is what was
// measured of players, and not a draw of chance: a seeded stray in time is
// noise, and noise is heard as sloppy playing. Everything here happens for a
// reason that can be named, and a reason is heard as playing.

import { handed } from './hands'
import { lengths, struck } from './timing'
import { touched } from './touch'
import { type PieceAt, type PlayerAt, type SectionAt, type StruckAt } from './types'
import { carrierOf, strokesOf } from './voices'

export { type InLine, lasting, meanNear } from './around'
export { type Bend, bendTempo, factorAt, type Playing } from './bend'
export { asItRings, byHand, handed, handFor, handNamed, handOf } from './hands'
export { type Counted, countedFrom } from './onward'
export { readPerforming } from './read'
export {
  HANDS,
  type HandName,
  type Performing,
  type PieceAt,
  type PlayerAt,
  type SectionAt,
  type StruckAt,
} from './types'
export { carrierOf, carrying, type Carrier, type Stroke, strokesOf } from './voices'

const NEAR = 1e-6

/**
 * The notes of one part as they are performed: as many as were given, each in
 * the place of its own and on the same beat. Its time, its length and how hard
 * it is struck may be others. Nothing at all is done where the document asked
 * for nothing.
 *
 * Each section is performed on its own, so no phrase runs over the end of one.
 * How hard its line is struck alone goes on over that, where the line does.
 */
export function performNotes<N extends StruckAt>(
  notes: readonly N[],
  context: PieceAt & PlayerAt,
): readonly N[] {
  const performing = handed(context)
  if (!performing || performing.amount <= 0 || notes.length === 0) return notes
  const [carrier, { beatAt, shape = 0, sections, loop, pedals }] = [carrierOf(context), context]
  // Each note is marked with where it was given, since every step here answers with new notes.
  const marked = notes.map((note, place) => ({ ...note, place }))
  const all = sections.map((section, n) => {
    const inside = marked.filter(({ beat }) => isPlayedIn(beat, n, sections))
    return { section, strokes: strokesOf(inside, carrier) }
  })
  const round = loop ? sections.reduce((sum, { beats }) => sum + beats, 0) : undefined
  const played = [...notes]
  touched(all, performing, { beatAt, shape, carrier, round }).forEach((strokes, n) => {
    const how = { ends: !loop && n === sections.length - 1, pedalled: pedals?.[n] }
    for (const stroke of lengths(struck(strokes, performing), performing, how)) {
      for (const { place, ...note } of stroke.notes) {
        const { atSec, durSec, gain } = note
        played[place] = { ...played[place], atSec, durSec, gain }
      }
    }
  })
  return played
}

/**
 * Whether what is written on a beat is played in a section. In the first of
 * them is also what comes before it: a pickup of the piece.
 */
function isPlayedIn(beat: number, n: number, sections: readonly SectionAt[]): boolean {
  const { beat: from, beats } = sections[n]
  return (n === 0 || beat >= from - NEAR) && beat < from + beats - NEAR
}
