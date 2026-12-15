// How hard each note is struck, beside what the phrase already does to it. A
// phrase that grows to its fullest note and a first beat that weighs more are
// in the piece already. What is left is this: the line that carries a part
// stands over what is under it, the notes under one stroke are not all alike,
// and a note high in the keyboard sounds over a low one.
//
// Nothing here is ever struck harder than the document wrote it. The note that
// carries a stroke keeps the loudness the document asked for and the rest stand
// under it, so a dynamic is never undone and a note that is already as hard as
// a note can be struck never runs into the ceiling. A thick chord does come out
// a little quieter together than its written notes would add up to, and a line
// that an ear follows keeps its level all the same.
//
// The figures come from 88 recorded performances of four pieces by 22
// pianists on a measuring grand (Vienna 4x22, CC BY 4.0), 12,301 strokes,
// read in decibels at 0.35 dB to the velocity unit.

import { type PerformedNote, type Performing } from './types'
import { carrying, type Stroke, underOf } from './voices'

/**
 * How many decibels the line that carries a part stands over what is under it
 * at the fullest stroke of a part, where `voice` is 1, and at its quietest.
 *
 * Measured: the melody stood 16.7 velocity units over the rest of its chord
 * on average, about 5.8 dB, but far from evenly: the middle half ran 10.5 to
 * 22.5 units, and in a part of the chords the melody was the quieter note.
 * So a hand leans harder where the phrase is full and hardly leans at its
 * edges, and now and then not at all. Raising the line by one fixed amount on
 * every stroke is one of the things that gives a machine away.
 */
const OVER_DB = 9
const UNDER_DB = -1
/**
 * How many decibels the notes under the line fall from the lowest of them to
 * the highest. Not measured: the corpus gives the melody's advantage over the
 * rest of a chord but not how the rest stands among itself. This much is small
 * enough to be heard as a hand leaning on the bass of a chord and no more.
 */
const INNER_DB = 2.5
/**
 * How many decibels the line falls for each octave it sits lower, where
 * `contour` is 1. The KTH rule High Loud, from Friberg's measurements of played
 * music: 3 dB to the octave. It stands between one stroke and the next, over
 * the line the part carries, and not between the notes of one stroke: that a
 * melody is the top note is already in how far it stands over the rest.
 */
const HIGHER_DB = 3
/** As far as it is counted, in semitones: two octaves, which is as far as a line usually goes. */
const REACHES = 24
/** The softest a note is struck: 1 of 127. */
const SOFTEST = 1 / 127

/** A gain turned by so many decibels, never past 1 nor under the softest there is. */
export const byDb = (gain: number, db: number): number =>
  Math.min(1, Math.max(SOFTEST, gain * 10 ** (db / 20)))

/** The strokes with each note struck as a hand strikes it. */
export function touched<T extends PerformedNote>(
  strokes: readonly Stroke<T>[],
  performing: Performing,
): Stroke<T>[] {
  const voice = performing.amount * performing.voice
  const contour = performing.amount * performing.contour
  if (voice <= 0 && contour <= 0) return [...strokes]
  const full = fullness(strokes)
  // The highest note any line of this part reaches, which nothing is cut against.
  const top = Math.max(...strokes.map((stroke) => carrying(stroke)?.note ?? 0))
  return strokes.map((stroke) => {
    const lean = voice > 0 ? leanOf(voice, full(stroke)) : 0
    const low = contour > 0 ? highOf(stroke, top, contour) : 0
    const notes = stroke.notes.map((note, place) => ({
      ...note,
      gain: byDb(note.gain, dbOf(place, stroke, lean) + low),
    }))
    return { ...stroke, notes }
  })
}

/**
 * How far a stroke stands towards the fullest of its part, from 0 at the
 * quietest to 1 at the loudest, read off the carrying note's own loudness.
 * The phrase and the bar are already in that loudness when this is read, so
 * it says where in the phrase the stroke lies without reading the phrase
 * again.
 */
function fullness<T extends PerformedNote>(
  strokes: readonly Stroke<T>[],
): (stroke: Stroke<T>) => number {
  const gains = strokes.map((stroke) => stroke.notes[stroke.carries]?.gain ?? 0)
  const [least, most] = [Math.min(...gains), Math.max(...gains)]
  if (!(most - least > 0)) return () => 0.5
  return (stroke) => ((stroke.notes[stroke.carries]?.gain ?? 0) - least) / (most - least)
}

/** How many decibels the line stands over the rest of its stroke, at that fullness. */
const leanOf = (voice: number, full: number): number =>
  voice * (UNDER_DB + (OVER_DB - UNDER_DB) * full)

/**
 * How many decibels one note of a stroke stands from the rest. The line that
 * carries it stands over them, and under the line the lowest note stands over
 * the ones above it: a hand leans on the bass of a chord and lets the middle go.
 *
 * It is written as a cut and never a lift, because a note that is already
 * struck as hard as a note can be struck cannot be struck harder: raising the
 * line of a loud chord would run into the ceiling and leave the chord flat
 * where a player leans hardest. The whole stroke is brought back to the
 * loudness it was written at afterwards, so cutting the rest and lifting the
 * line come to the same thing everywhere else.
 */
function dbOf<T extends PerformedNote>(place: number, stroke: Stroke<T>, lean: number): number {
  if (stroke.carries < 0 || underOf(stroke) === 0) return 0
  if (place === stroke.carries) return 0
  // How far from the line it stands, in notes: 1 for the one next to it.
  const away = Math.abs(stroke.carries - place)
  const furthest = Math.max(...stroke.notes.map((_, i) => Math.abs(stroke.carries - i)))
  // The note next to the line is the softest of them, and the one furthest away is the loudest.
  const share = furthest > 1 ? (furthest - away) / (furthest - 1) : 0
  const inner = INNER_DB * Math.min(1, Math.abs(lean) / OVER_DB) * share
  return -lean - inner
}

/**
 * How many decibels a whole stroke is cut for carrying its line low: 3 to the
 * octave under the highest the part's line reaches, counted no further than two
 * octaves. A line that climbs towards its highest note comes out brighter and
 * fuller as it goes, which is what a hand does without meaning to.
 */
function highOf<T extends PerformedNote>(stroke: Stroke<T>, top: number, contour: number): number {
  const note = carrying(stroke)?.note
  if (note === undefined) return 0
  const under = Math.min(REACHES, Math.max(0, top - note))
  return (-HIGHER_DB * contour * under) / 12
}
