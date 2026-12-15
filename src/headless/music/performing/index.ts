// How a part is performed in time and touch. Written notes are exact and no
// player is: the step here puts back what a player does without being asked,
// from figures that were measured of players rather than from a draw of chance.
// A seeded stray in time is noise, and noise is heard as sloppy playing; what
// is here happens for a reason each time, and a reason is heard as playing.
//
// Two ways in. `performNotes` is one part on its own: which note of a stroke
// is struck first, how far the rest lie behind it, how hard each is struck and
// how long it sounds. `bendTempo` is the clock of the whole piece, which every
// part, the pedal, a control that moves and a recording all follow together.

import { lengths, struck } from './timing'
import { touched } from './touch'
import { type PerformedNote, type PerformedSection, type PerformingContext } from './types'
import { carrierOf, strokesOf } from './voices'

export { type Bend, bendTempo, factorAt } from './bend'
export { handFor, handOf } from './hands'
export { readPerforming } from './read'
export { byDb } from './touch'
export {
  HANDS,
  type HandName,
  NOT_PERFORMED,
  type PerformedNote,
  type PerformedSection,
  type Performing,
  type PerformingContext,
} from './types'
export { carrierOf, carrying, type Carrier, type Stroke, strokesOf } from './voices'

const NEAR = 1e-6

/**
 * One part's notes as they are performed. Every note that was given is given
 * back, in the order it was given, written on the beat it was written on; when
 * it is struck, how long it sounds and how hard it is struck may change.
 * Nothing at all is done where the document asked for nothing.
 */
export function performNotes<T extends PerformedNote>(
  notes: readonly T[],
  context: PerformingContext,
): T[] {
  const { performing } = context
  if (performing.amount <= 0 || notes.length === 0) return [...notes]
  const carrier = carrierOf(context)
  // Each note is marked with where it was given, since every step here answers with new notes.
  const marked = notes.map((note, place) => ({ ...note, place }))
  const played = [...notes]
  // Each section is performed on its own: a phrase does not run over the end of one.
  for (const section of context.sections) {
    const inside = marked.filter((note) => inSection(note, section))
    if (inside.length === 0) continue
    const strokes = strokesOf(inside, carrier)
    for (const stroke of lengths(struck(touched(strokes, performing), performing), performing)) {
      for (const { place, ...note } of stroke.notes) {
        const { atSec, durSec, gain } = note
        played[place] = { ...played[place], atSec, durSec, gain }
      }
    }
  }
  return played
}

/** Whether a note is written inside a section. */
const inSection = ({ beat }: PerformedNote, { beat: from, beats }: PerformedSection): boolean =>
  beat >= from - NEAR && beat < from + beats - NEAR

/** The sections these notes lie in, for a caller that wants only those. */
export const sectionsOver = (
  notes: readonly PerformedNote[],
  sections: readonly PerformedSection[],
): PerformedSection[] =>
  sections.filter((section) => notes.some((note) => inSection(note, section)))
