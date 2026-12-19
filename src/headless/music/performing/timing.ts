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
//
// Some instruments have a say in that. Where one slides from a key that is still
// held, nothing is held into the next note, so that each is struck by itself. And
// where one takes a few hundredths of a second for a chord, it is given all of it
// in that time.

import { type Performing, type PlayerAt, type StruckAt } from './types'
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
 * the second where none does.
 *
 * Measured: the other two thirds of abutting notes were let go a median 275 ms
 * early, and over a whole performance a note sounded about 0.5 to 0.6 of its
 * written length. That is the pedal doing most of the work, since the hand
 * leaves the key and the string rings on. So a note that a foot holds is let go
 * as far as the measuring found.
 *
 * The second figure is chosen, and nothing was measured of it: the releases
 * that were counted are of notes played with a pedal in use, and they were not
 * told apart by whether the dampers were down at the time. One that nothing
 * holds therefore stays mild, shortening it as far leaves a hole where the
 * pianist left none.
 *
 * What a piece ends on is not let go early. In the middle of 22 performances of
 * each of the four pieces that sounded, with the pedal, from 0.94 to 3.17 times
 * as long as it was written at the tempo of its last four beats.
 */
const PEDALLED_OF = 0.55
const LAST_OF = 0.82
/** And this much of it at least, however much of that is asked for. */
const LEAST_OF = 0.25
/**
 * And however long it is, no sooner than this before its end, in seconds, where
 * `length` is 1. Measured over the 88 performances: the key went up a median
 * 0.42 s before the end of a note that was written to sound 0.7 to 1.2 s, and
 * 0.46 s before that of one of 1.2 to 2 s and of one of 2 to 3 s alike. Longer
 * notes were too few to go by.
 */
const SOONEST_SEC = 0.5
/**
 * A foot holds a note where it does so until this long before its end, in
 * seconds. The pedal is changed with the stroke that comes there.
 */
const UNTIL_SEC = 0.03
/** What is not to be held into the next note is let go so long before that is struck, in seconds. */
const CLEAR_SEC = 0.001
/** No note is moved by more than this share of the way to the next stroke. */
const ROOM = 0.4
/** All of a stroke is struck within this share of the time that its instrument takes for one chord. */
const OF_A_CHORD = 0.6
/** The shortest a note can be, in seconds. */
const SHORTEST_SEC = 0.001

const NEAR = 1e-6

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

/** What a part strikes next: the beat of the piece it is written on, and the second its first note is struck at. */
export interface Next {
  readonly beat: number
  readonly atSec: number
}

/**
 * The strokes as they are really struck: the notes under the line behind it,
 * each stroke rolled from its lowest note to its highest, and nothing moved so
 * far that it reaches the stroke after it, or that it comes too late for the
 * chord it is of. A key that is written twice in a stroke goes down once.
 *
 * `next` answers what the part strikes after a beat, in whichever section that
 * is, and `chordSec` is how long its instrument takes for one chord.
 */
export function struck<T extends StruckAt>(
  strokes: readonly Stroke<T>[],
  performing: Performing,
  {
    next,
    chordSec = Infinity,
  }: { readonly next: (beat: number) => Next; readonly chordSec?: number },
): Stroke<T>[] {
  const lead = performing.amount * performing.lead
  const spread = performing.amount * performing.spread
  if (lead <= 0 && spread <= 0) return [...strokes]
  return strokes.map((stroke) => {
    const under = stroke.notes.length - 1
    if (under <= 0) return stroke
    const given = stroke.notes.map(({ atSec }) => atSec)
    const own = Math.min(...given)
    // What rolls a chord already is of the time that its instrument has for one.
    const left = OF_A_CHORD * chordSec - (Math.max(...given) - own)
    const room = Math.max(0, Math.min(ROOM * (next(stroke.beat).atSec - own), left))
    // How far the rest lies behind the line, which is below nothing where the
    // line is struck no harder than they are, and above it where it is softer.
    const behind = (lead * leadMsOf(overOf(stroke))) / 1000
    const widest = Math.min(room, (spread * spreadMsOf(stroke.notes.length)) / 1000)
    const after = Math.min(room, Math.max(0, behind))
    const first = Math.min(room, Math.max(0, -behind))
    const apart = Math.max(0, widest - after)
    const times = given.map((atSec, place) => {
      // The lowest note of what stands under the line goes down first, the highest last.
      const share = under > 1 ? Math.min(place, under) / under : place
      return atSec + (place === stroke.carries ? first : after + apart * share)
    })
    const line = stroke.notes[stroke.carries]?.note
    const notes = stroke.notes.map((note) => {
      // A key that is written twice goes down with the line where it is that, and else with the first of the two.
      const its = times.filter((_, place) => stroke.notes[place].note === note.note)
      const atSec = note.note === line ? times[stroke.carries] : Math.min(...its)
      return { ...note, atSec, durSec: Math.max(SHORTEST_SEC, note.durSec - (atSec - note.atSec)) }
    })
    return { ...stroke, notes }
  })
}

/** What is known of what a hand holds and lets go. */
interface Holding {
  /** What the part strikes after a beat, in whichever section that is. */
  readonly next: (beat: number) => Next
  /** The piece ends with these. */
  readonly ends?: boolean
  /** As they are known of whoever plays. */
  readonly joins?: PlayerAt['joins']
  readonly pedals?: PlayerAt['pedals']
}

/**
 * The strokes with the lengths a hand really gives them: a note held into the
 * one that follows it where the line goes on, and let go early where it ends.
 * One that its document holds for less than its time is let go early as well,
 * however soon the next one comes: it is short on purpose. A note that is
 * written to ring far past the next stroke is left alone: it is held on
 * purpose. So is the last one where the piece `ends` with these.
 *
 * Where the instrument `joins` what is held to the next note, each ends as that
 * is struck. One that its document holds on over it, by however little, is meant
 * to be joined there. It ends as what follows where it is written to end is
 * struck, so the strings of a strum are let go before the next chord.
 */
export function lengths<T extends StruckAt & { readonly held: number }>(
  strokes: readonly Stroke<T>[],
  performing: Performing,
  { next, ends = false, joins = false, pedals }: Holding,
): Stroke<T>[] {
  const length = performing.amount * performing.length
  if (length <= 0) return [...strokes]
  const over = (length * OVERLAP_MS) / 1000
  return strokes.map((stroke, index) => {
    const follows = strokes[index + 1]
    if (!follows && ends) return stroke
    const begins = follows ? Math.min(...follows.notes.map(({ atSec }) => atSec)) : Infinity
    const after = next(stroke.beat)
    const notes = stroke.notes.map((note) => {
      const until = note.atSec + note.durSec
      /** What is struck on the beat that it is written to end on, or first after that. */
      let then = after
      while (then.beat < note.beat + note.held - NEAR) then = next(then.beat)
      const most = joins ? then.atSec - CLEAR_SEC - note.atSec : Infinity
      // It already rings past the next stroke, so it is held on purpose and is not let go for that.
      const isHeld = joins ? then !== after : until > begins + over
      const isShort = note.held < (note.beats ?? note.held) - NEAR
      const goesOn = !isShort && begins - until <= over
      const lasts = isHeld
        ? note.durSec
        : goesOn
          ? begins + over - note.atSec
          : letGo(note, length, pedals)
      return { ...note, durSec: Math.max(SHORTEST_SEC, Math.min(lasts, most)) }
    })
    return { ...stroke, notes }
  })
}

/** How long a note is held that is let go early: for less of it where a foot goes on holding it. */
function letGo({ atSec, durSec }: StruckAt, length: number, pedals: Holding['pedals']): number {
  const held = (share: number): number =>
    Math.max(durSec * Math.max(LEAST_OF, 1 - length * (1 - share)), durSec - length * SOONEST_SEC)
  const soon = held(PEDALLED_OF)
  return pedals?.(atSec + soon, atSec + durSec - UNTIL_SEC) ? soon : held(LAST_OF)
}
