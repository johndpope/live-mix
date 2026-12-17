// When each note of a stroke is really struck, and how long it really sounds.
//
// Two hands do not land together. The note that carries the line is struck
// first and the ones under it follow, a few hundredths of a second behind, and
// the whole stroke is rolled from its lowest note to its highest.
//
// How far ahead the line lies is not a fixed amount. Measured over 12,301
// strokes of 88 recorded performances (Vienna 4x22, CC BY 4.0), how far ahead
// the melody was struck followed how much harder it was struck, close to a
// straight line: 1.12 ms to the velocity unit it stood over the rest. A melody
// struck no harder than its chord did not lead it at all, and one struck softer
// came after it. So the lead is read off the strike the touch gave the stroke,
// and a hand that is not leaning on the line does not put it ahead either.
//
// A written length is not a sounding length. Inside a phrase one note is held
// into the next; at the end of one the last note is let go early.

import { type Performing, type StruckAt } from './types'
import { UNITS } from './touch'
import { type Stroke } from './voices'

/**
 * How many milliseconds behind the line the notes under it are struck, as
 * measured: this much for each velocity unit the line stands over them, and
 * this much on top. Fitted over 12,301 strokes of the corpus,
 * `lead_ms = 1.12 x units + 1.3` (r2 0.23, median lead 20.8 ms). At no
 * advantage the whole stroke lands together.
 */
const LEAD_MS_PER_UNIT = 1.12
const LEAD_MS_AT_LEVEL = 1.3
/**
 * From so many units on it lies no further ahead. Measured: 34 ms at 25 to 30
 * units and 39 at 30 to 35, and then 42, 44 and 41 at 35, at 40 and at 50 and more.
 */
const LEAD_UNITS_MOST = 36
/**
 * How far apart the notes of one stroke lie, lowest to highest, in
 * milliseconds, by how many notes it has. Measured medians, strokes of two,
 * three, four, and five or more; written rolls of over 400 ms were left out of
 * the count. A hand spreads a bigger chord wider, and the figures are close to
 * what others have measured of musical playing against unmusical.
 */
const SPREAD_MS = [0, 0, 16, 29, 35, 39] as const
/**
 * How many milliseconds one note is held into the next inside a phrase, where
 * `length` is 1. Measured: of the melody notes written to abut, the third that
 * were held into the next were held a median 53 ms.
 */
const OVERLAP_MS = 50
/**
 * How much of its written length the last note of a phrase sounds, where
 * `length` is 1: the first figure where a foot holds what the hand lets go,
 * the second where there is no pedal.
 *
 * Measured: the other two thirds of abutting notes were let go a median 275 ms
 * early, and over a whole performance a note sounded about 0.5 to 0.6 of its
 * written length. That is the pedal doing most of the work, since the hand
 * leaves the key and the string rings on. So a part that pedals lets go as far
 * as the measuring found, and one that does not stays mild: shortening by that
 * much with nothing to hold the sound leaves a hole where the pianist left
 * none.
 *
 * What a piece ends on is not let go early. In the middle of 22 performances of
 * each of the four pieces that sounded, with the pedal, from 0.94 to 3.17 times
 * as long as it was written at the tempo of its last four beats.
 */
const PEDALLED_OF = 0.55
const LAST_OF = 0.82
/** And this much of it at least, however much of that is asked for. */
const LEAST_OF = 0.25
/** No note is moved by more than this share of the way to the next stroke. */
const ROOM = 0.4
/** The shortest a note can be, in seconds. */
const SHORTEST_SEC = 0.001

/** How many milliseconds the rest of a stroke lies behind a line that stands this far over it. */
const leadMsOf = (units: number): number =>
  units === 0 ? 0 : LEAD_MS_PER_UNIT * Math.min(units, LEAD_UNITS_MOST) + LEAD_MS_AT_LEVEL

/** How many velocity units the carrying note of a stroke stands over the mean of the rest. */
function overOf<T extends StruckAt>(stroke: Stroke<T>): number {
  const rest = stroke.notes.filter((_, place) => place !== stroke.carries)
  if (rest.length === 0) return 0
  const mean = rest.reduce((sum, { gain }) => sum + gain, 0) / rest.length
  const own = stroke.notes[stroke.carries]?.gain ?? 0
  if (!(mean > 0) || !(own > 0)) return 0
  return (own - mean) * UNITS
}

/** How far apart the notes of a stroke of this many notes lie, in milliseconds. */
const spreadMsOf = (notes: number): number =>
  SPREAD_MS[Math.min(notes, SPREAD_MS.length - 1)] ?? SPREAD_MS[SPREAD_MS.length - 1]

/**
 * The strokes as they are really struck: the notes under the line behind it,
 * each stroke rolled from its lowest note to its highest, and nothing moved so
 * far that it reaches the stroke after it.
 */
export function struck<T extends StruckAt>(
  strokes: readonly Stroke<T>[],
  performing: Performing,
): Stroke<T>[] {
  const lead = performing.amount * performing.lead
  const spread = performing.amount * performing.spread
  if (lead <= 0 && spread <= 0) return [...strokes]
  return strokes.map((stroke, index) => {
    const under = stroke.notes.length - 1
    if (under <= 0) return stroke
    const next = strokes[index + 1]
    const own = Math.min(...stroke.notes.map(({ atSec }) => atSec))
    const until = next ? Math.min(...next.notes.map(({ atSec }) => atSec)) : Infinity
    const room = Math.max(0, ROOM * (until - own))
    // How far the rest lies behind the line, which is below nothing where the
    // line is struck no harder than they are, and above it where it is softer.
    const behind = (lead * leadMsOf(overOf(stroke))) / 1000
    const widest = Math.min(room, (spread * spreadMsOf(stroke.notes.length)) / 1000)
    const after = Math.min(room, Math.max(0, behind))
    const first = Math.min(room, Math.max(0, -behind))
    const apart = Math.max(0, widest - after)
    const notes = stroke.notes.map((note, place) => {
      // The lowest note of what stands under the line goes down first, the highest last.
      const share = under > 1 ? Math.min(place, under) / under : place
      const late = place === stroke.carries ? first : after + apart * share
      return {
        ...note,
        atSec: note.atSec + late,
        durSec: Math.max(SHORTEST_SEC, note.durSec - late),
      }
    })
    return { ...stroke, notes }
  })
}

/**
 * The strokes with the lengths a hand really gives them: a note held into the
 * one that follows it where the line goes on, and let go early where it ends.
 * A note that is written to ring far past the next stroke is left alone: it is
 * held on purpose. So is the last one where the piece `ends` with these. Where
 * they are `pedalled` a foot holds what the hand lets go.
 */
export function lengths<T extends StruckAt>(
  strokes: readonly Stroke<T>[],
  performing: Performing,
  { ends = false, pedalled = false }: { readonly ends?: boolean; readonly pedalled?: boolean } = {},
): Stroke<T>[] {
  const length = performing.amount * performing.length
  if (length <= 0) return [...strokes]
  const over = (length * OVERLAP_MS) / 1000
  const shorter = Math.max(LEAST_OF, 1 - length * (1 - (pedalled ? PEDALLED_OF : LAST_OF)))
  return strokes.map((stroke, index) => {
    const next = strokes[index + 1]
    if (!next && ends) return stroke
    const notes = stroke.notes.map((note) => {
      const until = note.atSec + note.durSec
      const begins = next ? Math.min(...next.notes.map(({ atSec }) => atSec)) : Infinity
      // It already rings past the next stroke, so it is held on purpose and nothing is done to it.
      if (until > begins + over) return note
      const goesOn = next !== undefined && begins - until <= over
      const durSec = goesOn
        ? Math.max(SHORTEST_SEC, begins + over - note.atSec)
        : Math.max(SHORTEST_SEC, note.durSec * shorter)
      return { ...note, durSec }
    })
    return { ...stroke, notes }
  })
}
