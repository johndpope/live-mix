// The notes that a piece has in its document, as far as they are written one
// by one, and notes as a list that can stand where any other way to write
// them stood.

import { type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader } from '../fields'
import { type BeatNote, readNoteList, readNotes, VELOCITY } from '../music'
import { readVelocity } from '../piece/play-fields'
import { mapIn } from '../report/heard'
import { isPlayed, type WrittenSection } from './document'

/** Two numbers this near are one, in beats. */
export const NEAR = 1e-3

/** One thing that a part plays, with its notes. */
export interface WrittenNotes {
  readonly notes: readonly BeatNote[]
  /** The share of its time that each of them lasts, as the document has it, where it says so. */
  readonly hold?: JsonValue
}

/** What a part plays in a section: each thing that sounds together there. */
export function togetherIn(section: WrittenSection, part: string): readonly JsonValue[] {
  if (!isPlayed(section, part)) return []
  const play = section.play[part]
  if (!Array.isArray(play)) return [play]
  // A list of lists is one thing: the notes themselves.
  return play.every((each) => Array.isArray(each)) ? [{ notes: play }] : play
}

/** The notes of one thing that a part plays. Nothing where it is played in any other way than by its notes. */
export function writtenIn(
  document: JsonObject,
  { shape }: WrittenSection,
  play: JsonValue,
): WrittenNotes | undefined {
  // A text can be the name of a motif too, and then it is no notes, whatever it reads as.
  if (typeof play === 'string' && Object.hasOwn(mapIn(document, 'motifs'), play)) return undefined
  const map: JsonObject = typeof play === 'string' ? { notes: play } : asMap(play)
  const { notes, hold } = map
  if (notes === undefined) return undefined
  const velocity = hardnessIn(map)
  const { value, issues } =
    typeof notes === 'string' ? readNotes(notes, shape, { velocity }) : readNoteList(notes, shape)
  if (issues.some(({ kind }) => kind === 'wrong')) return undefined
  return { notes: value, ...(hold === undefined ? {} : { hold }) }
}

/** A value as a map: an empty one where it is none. */
export const asMap = (value: JsonValue): JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}

/** How hard something is played, where it says so. */
export const hardnessIn = (play: JsonObject): number | undefined =>
  readVelocity(play, '', new FieldReader())

/** A note as a list of notes has it. How hard it is played is left out where nothing was said of it. */
export const exactly = ({ beat, beats, note, velocity }: BeatNote): JsonValue => [
  ...[beat, beats, note],
  ...(velocity === VELOCITY.plain ? [] : [Math.max(1, Math.round(velocity * 127))]),
]
