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

import { arcsOf, liftAt } from '../arcs'
import { byHand, handFor } from './hands'
import { type BeatNote } from '../types'
import { lengths, struck } from './timing'
import { touched } from './touch'
import { type PieceAt, type PlayerAt, type SectionAt, type StruckAt } from './types'
import { carrierOf, strokesOf } from './voices'

export { type Bend, bendTempo, factorAt } from './bend'
export { byHand, handFor, handOf } from './hands'
export { readPerforming } from './read'
export { byUnits, UNITS } from './touch'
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
  const carrier = carrierOf(context)
  // Each note is marked with where it was given, since every step here answers with new notes.
  const marked = notes.map((note, place) => ({ ...note, place }))
  const played = [...notes]
  // Each section is performed on its own: a phrase does not run over the end of one.
  for (const section of context.sections) {
    const inside = marked.filter((note) => inSection(note, section))
    if (inside.length === 0) continue
    const strokes = strokesOf(inside, carrier)
    const full = fullness(inside, section, context.beatAt)
    const hand = struck(touched(strokes, performing, full), performing)
    const done = lengths(hand, performing, context.pedals)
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
export const handed = ({ performing, hand, instrument, role, drums }: PieceAt & PlayerAt) =>
  byHand(performing, performing.hand ?? hand ?? handFor(instrument, role, drums))

/**
 * How far towards the fullest of its phrase a beat of a section stands, from 0
 * at a phrase's edges to 1 at the note it is going to. A hand leans hardest
 * where a phrase is full, so this is what says how hard it leans. The phrases
 * are found as the rest of the engine finds them, by the rests between them,
 * and not from how hard the notes are written: what a phrase and a section make
 * of that is multiplied in after this.
 */
function fullness(
  notes: readonly StruckAt[],
  section: SectionAt,
  beatAt: (sec: number) => number,
): (beat: number) => number {
  // How long each note was written for, in beats: the phrases are the rests
  // between the notes, so a length that is not the written one invents rests.
  const written: BeatNote[] = notes.map(({ beat, note, gain, atSec, durSec }) => ({
    ...{ beat: beat - section.beat, beats: beatAt(atSec + durSec) - beatAt(atSec), note },
    ...{ velocity: gain },
  }))
  const arcs = arcsOf(written, section.beatsPerBar)
  if (arcs.length === 0) return () => 0.5
  // The lift runs from -1 at the end of a phrase to 1 at its fullest note.
  return (beat) => (liftAt(arcs, beat - section.beat) + 1) / 2
}

/** Whether a note is written inside a section. */
const inSection = ({ beat }: StruckAt, { beat: from, beats }: SectionAt): boolean =>
  beat >= from - NEAR && beat < from + beats - NEAR

/** The sections these notes lie in, for a caller that wants only those. */
export const sectionsOver = (
  notes: readonly StruckAt[],
  sections: readonly SectionAt[],
): SectionAt[] => sections.filter((section) => notes.some((note) => inSection(note, section)))
