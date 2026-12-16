// How hard each note is struck. Three things say it, and a hand does them
// without being told: where the line that carries the part goes, where its
// phrase goes, and what lies under the line. What a document writes for a note
// is what a hand sets out from, and stands wherever it says more than a hand
// would have done.
//
// Everything here is counted in units of which a full strike has 127, because
// that is what a document writes a note's strength in and what the
// measurements below were taken in. 25 of them are a doubling of the speed of a
// piano's hammer. How much louder that is on a sound is the sound's business.
//
// The figures come from 88 recorded performances of four pieces by 22 pianists
// on a measuring grand (Vienna 4x22, CC BY 4.0). Struck by these rules from
// their notes alone, the four come as near to a pianist as another pianist
// does: `docs/performing.md` has the table.

import { type Arc, arcsOf, liftAt } from '../arcs'
import { VELOCITY } from '../types'
import { type Performing, type StruckAt } from './types'
import { type Carrier, carrying, type Stroke } from './voices'

/** Units to a full strike. */
export const UNITS = 127
/** What a note has that nobody wrote a strength for. */
const PLAIN = VELOCITY.plain

/**
 * How many units harder a line is struck for each semitone that it goes up,
 * where `contour` is 1. Fitted to the melodies of the four pieces, each time
 * without one of them: 1.7, which leaves the one that was left out followed at
 * a correlation of 0.79, 0.77, 0.48 and 0.42.
 */
const HIGHER = 1.7
/**
 * The same for a line that carries from below. A bass is no tune. This is what
 * was measured of the notes under a melody, which are nearly as hard high up as
 * low down.
 */
const DEEPER = 0.28
/** As far as it is counted, in semitones: two octaves, which is as far as a line goes. */
const REACHES = 24
/**
 * A quick leap counts for less than a climb. What counts whole is where the line
 * is, over a quarter of a bar to each side. Of how far one note stands from
 * there this share is counted, and no further than so many semitones.
 */
const AROUND_BARS = 0.25
const LEAPS = 0.6
const FURTHEST_LEAP = 4
/**
 * How many units a phrase goes up and down where `shape` is 1: half of that at
 * the 0.5 which a part has where its document says nothing. Beside the climb of the line
 * the four pieces ask for 3 to 5 units there. It is a little more here, since
 * a line that goes nowhere has only this.
 */
const FULLER = 16
/**
 * How many units what lies under the line is struck softer, where `voice` is
 * 1, and how many more for each semitone that it lies further down. It is as
 * much for a note that is struck with the line as for one between two of its
 * notes.
 */
const UNDER = 14
/** What lies under the line goes with where the line is over half a bar to each side, and not with one note of it. */
const WITH_BARS = 0.5
/** How much less than the rest the line strays: a pianist who plays a piece again strays by 3 units in it, and by 4.5 over all notes. */
const STEADIER = 0.4
/** What is written goes somewhere by itself from so many units on, over what comes and goes within a bar. */
const WRITTEN_OUT = 3
/** How many widths away a note no longer counts for where the line is. */
const FAR = 3.5

const NEAR = 1e-6

/** Where strokes are played, and how far a phrase goes there. */
export interface Played {
  /** The beat of the piece that the section begins on. */
  readonly beat: number
  readonly beatsPerBar: number
  readonly beatAt: (sec: number) => number
  /** From 0 to 1. */
  readonly shape: number
  readonly carrier: Carrier
}

/** A note of the line. */
interface OfLine {
  /** In beats from the start of the section. */
  readonly beat: number
  readonly beats: number
  readonly note: number
  /** How hard the document says, in units. */
  readonly said: number
  /** How long it is where the line is, in beats: until its next note, and no longer than a bar. */
  readonly lasts: number
}

/** The strokes with each note struck as a hand strikes it. */
export function touched<T extends StruckAt>(
  strokes: readonly Stroke<T>[],
  performing: Performing,
  played: Played,
): Stroke<T>[] {
  const { amount } = performing
  const goes: Goes = {
    climb: amount * performing.contour * (played.carrier === 'bottom' ? DEEPER : HIGHER),
    fuller: amount * played.shape * FULLER,
  }
  const voice = amount * performing.voice
  const line = lineOf(strokes, played)
  if (line.length === 0 || (goes.climb <= 0 && goes.fuller <= 0 && voice <= 0)) return [...strokes]
  const said = line.map((each) => each.said)
  const added = addedTo(line, goes, played.beatsPerBar)
  const width = WITH_BARS * played.beatsPerBar
  // A line that is already as hard as can be goes nowhere, and what is under it does not either.
  const leant = said.map((units, n) => lean(units, added[n]) - units)
  const [saidNear, leantNear] = [said, leant].map((values) => meanNear(line, values, width))
  const steady = 1 - STEADIER * Math.min(1, amount)
  /** The note of the line that is struck in the stroke, or was last. */
  let last = 0
  return strokes.map((stroke) => {
    const beat = stroke.beat - played.beat
    while (last + 1 < line.length && line[last + 1].beat <= beat + NEAR) last++
    const own = line[last]
    const over = stroke.carries < 0 ? saidNear(beat) : own.said
    const notes = stroke.notes.map((note, place) => {
      const written = saidOf(note)
      const strays = UNITS * note.gain - written
      if (place === stroke.carries)
        return { ...note, gain: gainOf(written, added[last] + steady * strays) }
      const wanted = voice * (UNDER + DEEPER * Math.min(REACHES, Math.abs(own.note - note.note)))
      // One that nobody wrote a strength for goes with what is written over it.
      const isPlain = (note.said ?? note.gain) === PLAIN
      const from = isPlain ? saidNear(beat) : written
      // What is written further off than a hand would put it is meant, and nothing is added to that.
      const missing = isPlain ? wanted : Math.max(0, wanted - Math.abs(over - written))
      return { ...note, gain: gainOf(from, leantNear(beat) - missing + strays) }
    })
    return { ...stroke, notes }
  })
}

/** How hard the document says a note is struck, in units. */
const saidOf = ({ said, gain }: StruckAt): number => UNITS * (said ?? gain)

const gainOf = (written: number, units: number): number => lean(written, units) / UNITS

/**
 * What is written with so many units on it. The nearer it comes to a full
 * strike or to none the less of them it takes, so that nothing runs into
 * either, and what is written louder stays the louder.
 */
function lean(written: number, units: number): number {
  const room = units > 0 ? UNITS - written : written - 1
  if (room <= 0) return Math.min(UNITS, Math.max(1, written))
  return written + Math.sign(units) * room * Math.tanh(Math.abs(units) / room)
}

/** The notes that carry these strokes, one after another. */
function lineOf(
  strokes: readonly Stroke<StruckAt>[],
  { beat: from, beatsPerBar, beatAt }: Played,
): OfLine[] {
  const notes = strokes.flatMap((stroke) => {
    const note = carrying(stroke)
    if (!note) return []
    const beats = note.beats ?? beatAt(note.atSec + note.durSec) - beatAt(note.atSec)
    return [{ beat: note.beat - from, beats, note: note.note, said: saidOf(note) }]
  })
  return notes.map((note, n) => {
    const next = notes[n + 1]
    const until = next ? next.beat - note.beat : beatsPerBar / 2
    return { ...note, lasts: Math.min(until, beatsPerBar) }
  })
}

/** How far a line goes up and down by itself. */
interface Goes {
  /** Units for each semitone higher. */
  readonly climb: number
  /** Units from the middle of a phrase to where it is fullest. */
  readonly fuller: number
}

/**
 * How many units harder each note of a line is struck than it is written. They
 * come to nothing over the whole of it, so that a section stays as loud as it is
 * written. A phrase that somebody wrote out from soft to loud has less of it, down to
 * nothing at all.
 */
function addedTo(line: readonly OfLine[], { climb, fuller }: Goes, beatsPerBar: number): number[] {
  const heights = heightsOf(line, beatsPerBar)
  const top = Math.max(...heights)
  const arcs = arcsOf(
    line.map(({ beat, beats, note, said }) => ({ beat, beats, note, velocity: said / UNITS })),
    beatsPerBar,
    beatsPerBar,
  )
  const asked = line.map(
    ({ beat }, n) => fuller * liftIn(arcs, beat) - climb * Math.min(REACHES, top - heights[n]),
  )
  const middle = meanOf(line, asked)
  return arcs.flatMap(({ from, to }) => {
    const its = line.flatMap(({ beat }, n) => (beat >= from && beat < to ? [n] : []))
    const phrase = its.map((n) => line[n])
    const over = (values: readonly number[]): number =>
      goesBy(
        phrase,
        its.map((n) => values[n]),
        beatsPerBar,
        to,
      )
    const written = Math.max(0, over(line.map(({ said }) => said)) - WRITTEN_OUT)
    const left = written > 0 ? Math.max(0, 1 - written / Math.max(1, over(asked))) : 1
    return its.map((n) => left * (asked[n] - middle))
  })
}

/** How high a line is at each of its notes, in semitones, where a leap that comes back at once counts for less. */
function heightsOf(line: readonly OfLine[], beatsPerBar: number): number[] {
  const around = meanNear(
    line,
    line.map(({ note }) => note),
    AROUND_BARS * beatsPerBar,
  )
  return line.map(({ beat, note }) => {
    const where = around(beat)
    return where + LEAPS * Math.min(FURTHEST_LEAP, Math.max(-FURTHEST_LEAP, note - where))
  })
}

/**
 * How full a phrase is at a beat, from -1 to 1. One note that follows a phrase
 * with no rest between them is where that phrase comes home, however long it is.
 */
function liftIn(arcs: readonly Arc[], beat: number): number {
  const n = arcs.findIndex(({ from, to }) => beat >= from && beat < to)
  if (n < 0 || !arcs[n].alone) return liftAt(arcs, beat)
  const before = arcs[n - 1]
  if (!before || before.alone || arcs[n].from - before.to > NEAR) return 0
  return liftAt([before], before.to, before.from)
}

/**
 * How far a phrase goes from its least to its most, once what comes and goes
 * within a bar is taken out of it: an accent on every first beat goes nowhere.
 */
function goesBy(
  phrase: readonly OfLine[],
  values: readonly number[],
  beatsPerBar: number,
  to: number,
): number {
  const from = phrase[0].beat
  const means = phrase.map(({ beat }) => {
    const start = Math.max(from, Math.min(beat - beatsPerBar / 2, to - beatsPerBar))
    const end = start + beatsPerBar
    const inside = phrase.map((each) => ({
      ...each,
      lasts: Math.max(0, Math.min(end, each.beat + each.lasts) - Math.max(start, each.beat)),
    }))
    return meanOf(inside, values)
  })
  return Math.max(...means) - Math.min(...means)
}

/** What these values come to in the middle, each counted for as long as its note is where the line is. */
function meanOf(line: readonly Pick<OfLine, 'lasts'>[], values: readonly number[]): number {
  const all = line.reduce((sum, { lasts }) => sum + lasts, 0)
  if (all <= 0) return values[0]
  return line.reduce((sum, { lasts }, n) => sum + lasts * values[n], 0) / all
}

/** What the values of a line are around a beat, the nearer notes counted for more. `width` is in beats. */
function meanNear(
  line: readonly OfLine[],
  values: readonly number[],
  width: number,
): (beat: number) => number {
  return (beat) => {
    let [sum, all] = [0, 0]
    const first = firstFrom(line, beat - FAR * width)
    for (let n = first; n < line.length && line[n].beat <= beat + FAR * width; n++) {
      const weight = line[n].lasts * Math.exp(-0.5 * ((beat - line[n].beat) / width) ** 2)
      sum += weight * values[n]
      all += weight
    }
    // Far from any other it is what the last one was, which is held.
    return all > 0 ? sum / all : values[Math.max(0, first - 1)]
  }
}

/** The place of the first note of a line that begins at this beat or later. */
function firstFrom(line: readonly OfLine[], beat: number): number {
  let [low, high] = [0, line.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (line[middle].beat < beat) low = middle + 1
    else high = middle
  }
  return low
}
