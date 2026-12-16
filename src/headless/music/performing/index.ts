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

import { byHand, handFor } from './hands'
import { lengths, struck } from './timing'
import { touched } from './touch'
import {
  type Performing,
  type PieceAt,
  type PlayerAt,
  type SectionAt,
  type StruckAt,
} from './types'
import { carrierOf, strokesOf } from './voices'

export { type Bend, bendTempo, factorAt } from './bend'
export { byHand, handFor, handOf } from './hands'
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
 */
export function performNotes<N extends StruckAt>(
  notes: readonly N[],
  context: PieceAt & PlayerAt,
): readonly N[] {
  const performing = handed(context)
  if (performing.amount <= 0 || notes.length === 0) return notes
  const [carrier, { beatAt, shape = 0 }] = [carrierOf(context), context]
  // Each note is marked with where it was given, since every step here answers with new notes.
  const marked = notes.map((note, place) => ({ ...note, place }))
  const played = [...notes]
  // Each section is performed on its own: a phrase does not run over the end of one.
  for (const section of context.sections) {
    const inside = marked.filter((note) => inSection(note, section))
    if (inside.length === 0) continue
    const { beat, beatsPerBar } = section
    const strokes = touched(strokesOf(inside, carrier), performing, {
      ...{ beat, beatsPerBar, beatAt, shape, carrier },
    })
    const done = lengths(struck(strokes, performing), performing)
    for (const stroke of done) {
      for (const { place, ...note } of stroke.notes) {
        const { atSec, durSec, gain } = note
        played[place] = { ...played[place], atSec, durSec, gain }
      }
    }
  }
  return played
}

/**
 * How a part is performed, with the hand it is played by in it: the one the
 * document names, else the one its sound says, else the one its name says.
 */
export const handed = ({
  performing,
  hand,
  instrument,
  role,
  drums,
}: Pick<PieceAt, 'performing'> & Omit<PlayerAt, 'part' | 'shape'>): Performing =>
  byHand(performing, performing.hand ?? hand ?? handFor(instrument, role, drums))

/** Whether a note is written inside a section. */
const inSection = ({ beat }: StruckAt, { beat: from, beats }: SectionAt): boolean =>
  beat >= from - NEAR && beat < from + beats - NEAR

/** The sections these notes lie in, for a caller that wants only those. */
export const sectionsOver = (
  notes: readonly StruckAt[],
  sections: readonly SectionAt[],
): SectionAt[] => sections.filter((section) => notes.some((note) => inSection(note, section)))
