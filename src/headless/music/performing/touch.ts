// How hard each note is struck, beside what the phrase already does to it. A
// phrase that grows to its fullest note and a first beat that weighs more are
// in the piece already. What is left is this: the line that carries a part
// stands over what is under it, the notes under one stroke are not all alike,
// and a note high in the keyboard sounds over a low one.
//
// Everything here is counted in velocity units, 127 of them to a full strike,
// because that is the unit a document writes a note's `gain` in and the unit
// the measurements below were taken in. How many decibels a unit is worth is
// the instrument's business and nobody else's: an instrument made from
// recordings of a real one is struck with (velocity / 127) to the power 1.5,
// so 16 units over the middle of its range is about 3 dB of it, while the
// same 16 units on a synth whose level follows its gain is about 2 dB.
//
// Nothing here is ever struck harder than the document wrote it. The note that
// carries a stroke keeps the loudness the document asked for and the rest stand
// under it, so a dynamic is never undone and a note that is already as hard as
// a note can be struck never runs into the ceiling. A thick chord does come out
// a little quieter together than its written notes would add up to, and a line
// that an ear follows keeps its level all the same.
//
// The figures come from 88 recorded performances of four pieces by 22
// pianists on a measuring grand (Vienna 4x22, CC BY 4.0), 12,301 strokes.

import { type Performing, type StruckAt } from './types'
import { carrying, type Stroke, underOf } from './voices'

/**
 * How many velocity units the line that carries a part stands over what is
 * under it at the fullest stroke of a part, where `voice` is 1, and at its
 * quietest.
 *
 * Measured: the melody stood 16.7 velocity units over the rest of its chord on
 * average, but far from evenly: the middle half ran 10.5 to 22.5 units, and in
 * 2 to 16% of the chords the melody was the quieter note. So a hand leans
 * harder where the phrase is full and hardly leans at its edges, and now and
 * then stands under what it plays over. Raising the line by one fixed amount
 * on every stroke is one of the things that gives a machine away.
 */
const OVER = 16.7
const UNDER = -2
/**
 * How many velocity units the notes under the line fall from the lowest of
 * them to the highest. Not measured: the corpus gives the melody's advantage
 * over the rest of a chord but not how the rest stands among itself. This much
 * is small enough to be heard as a hand leaning on the bass of a chord and no
 * more.
 */
const INNER = 4
/**
 * What the line is struck with for each octave it carries below the highest
 * the part's line reaches, counted no further than two octaves. The KTH rule
 * High Loud, from Friberg's measurements of played music, is 3 dB to the
 * octave, which is this share of the velocity on an instrument made from
 * recordings. It stands between one stroke and the next, over the line the
 * part carries, and not between the notes of one stroke: that a melody is the
 * top note is already in how far it stands over the rest.
 */
const HIGHER = 0.794
/** As far as it is counted, in semitones: two octaves, which is as far as a line usually goes. */
const REACHES = 24
/** Velocity units to a full strike, and the softest a note is struck: 1 of them. */
export const UNITS = 127
const SOFTEST = 1 / UNITS

/** A note struck so many velocity units softer, never past full nor under the softest there is. */
export const byUnits = (gain: number, units: number): number =>
  Math.min(1, Math.max(SOFTEST, gain + units / UNITS))

/** The strokes with each note struck as a hand strikes it. */
export function touched<T extends StruckAt>(
  strokes: readonly Stroke<T>[],
  performing: Performing,
  full: (beat: number) => number,
): Stroke<T>[] {
  const voice = performing.amount * performing.voice
  const contour = performing.amount * performing.contour
  if (voice <= 0 && contour <= 0) return [...strokes]
  // The highest note any line of this part reaches, which nothing is cut against.
  const top = Math.max(...strokes.map((stroke) => carrying(stroke)?.note ?? 0))
  return strokes.map((stroke) => {
    const lean = voice > 0 ? leanOf(voice, full(stroke.beat)) : 0
    const low = contour > 0 ? lowOf(stroke, top, contour) : 1
    const notes = stroke.notes.map((note, place) => ({
      ...note,
      gain: byUnits(note.gain * low, unitsOf(place, stroke, lean)),
    }))
    return { ...stroke, notes }
  })
}

/** How many velocity units the line stands over the rest of its stroke, at that fullness. */
const leanOf = (voice: number, full: number): number => voice * (UNDER + (OVER - UNDER) * full)

/**
 * How many velocity units one note of a stroke stands from the rest. The line that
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
function unitsOf<T extends StruckAt>(place: number, stroke: Stroke<T>, lean: number): number {
  if (stroke.carries < 0 || underOf(stroke) === 0) return 0
  if (place === stroke.carries) return 0
  // How far from the line it stands, in notes: 1 for the one next to it.
  const away = Math.abs(stroke.carries - place)
  const furthest = Math.max(...stroke.notes.map((_, i) => Math.abs(stroke.carries - i)))
  // The note next to the line is the softest of them, and the one furthest away is the loudest.
  const share = furthest > 1 ? (furthest - away) / (furthest - 1) : 0
  const inner = INNER * Math.min(1, Math.abs(lean) / OVER) * share
  return -lean - inner
}

/**
 * What a whole stroke is struck with for carrying its line low: this share of
 * the velocity for each octave under the highest the part's line reaches,
 * counted no further than two octaves. A line that climbs towards its highest
 * note comes out brighter and fuller as it goes, which is what a hand does
 * without meaning to.
 */
function lowOf<T extends StruckAt>(stroke: Stroke<T>, top: number, contour: number): number {
  const note = carrying(stroke)?.note
  if (note === undefined) return 1
  const under = Math.min(REACHES, Math.max(0, top - note))
  return HIGHER ** ((contour * under) / 12)
}
