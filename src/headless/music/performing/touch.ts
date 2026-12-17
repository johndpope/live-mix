// How hard each note is struck. Three things say it, and a hand does them
// without being told: where the line that carries the part goes, where its
// phrase goes, and what lies under the line. What a document writes for a note
// is what a hand sets out from. A phrase that is written to go further than a
// hand would take it is left as it is written, and so is a note that is written
// further under the line than a hand would put it.
//
// Everything here is counted in units of which a full strike has 127, because
// that is what a document writes a note's strength in and what the
// measurements below were taken in. 25 of them are a doubling of the speed of a
// piano's hammer. How much louder that is on a sound is the sound's business.
//
// The figures come from 88 recorded performances of four pieces by 22 pianists
// on a measuring grand (Vienna 4x22, CC BY 4.0). Struck by these rules from
// their notes alone, the four come nearly as near to a pianist as another
// pianist does: `docs/performing.md` has the table.

import { type Arc, arcsOf, liftAt } from '../arcs'
import { VELOCITY } from '../types'
import { type InLine, lasting, meanNear } from './around'
import { type Counted, countedFrom } from './onward'
import { type Performing, type SectionAt, type StruckAt } from './types'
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
/**
 * What lies under the line goes with where the line is over a quarter of a bar
 * to each side, and not with one note of it. Over half a bar comes nearer to the
 * pianists, by a tenth of a unit where `shape` is 0.5 and by 0.7 where it is 1.
 * But then the fullest note of a phrase stands alone: its chord has not come up
 * with it.
 */
const WITH_BARS = 0.25
/** How much less than the rest the line strays: a pianist who plays a piece again strays by 3 units in it, and by 4.5 over all notes. */
const STEADIER = 0.4
/** What is written goes somewhere by itself from so many units on, over what comes and goes within a bar. */
const WRITTEN_OUT = 3

const NEAR = 1e-6

/** What a part strikes in one section. */
export interface InSection<T extends StruckAt = StruckAt> {
  readonly section: SectionAt
  readonly strokes: readonly Stroke<T>[]
}

/** How a part is played in all of its sections. */
export interface Played {
  readonly beatAt: (sec: number) => number
  /** How far a phrase goes, from 0 to 1. */
  readonly shape: number
  readonly carrier: Carrier
  /** How many beats the piece has, where it goes round. */
  readonly round?: number
}

/** A note of the line, its beat counted from the start of the section. */
interface OfLine extends InLine {
  readonly beats: number
  readonly note: number
  /** How hard the document says, in units. */
  readonly said: number
}

/**
 * The strokes of each section with each note struck as a hand strikes it. The
 * sections are all of the piece in the order they are played, those in which
 * the part strikes nothing among them.
 */
export function touched<T extends StruckAt>(
  all: readonly InSection<T>[],
  performing: Performing,
  { beatAt, shape, carrier, round }: Played,
): Stroke<T>[][] {
  const { amount } = performing
  const goes: Goes = {
    climb: amount * performing.contour * (carrier === 'bottom' ? DEEPER : HIGHER),
    fuller: amount * shape * FULLER,
  }
  const voice = amount * performing.voice
  if (goes.climb <= 0 && goes.fuller <= 0 && voice <= 0) {
    return all.map(({ strokes }) => [...strokes])
  }
  const lines = all.map((one) => askedOf(lineOf(one, beatAt), goes, one.section.beatsPerBar))
  const from = countedFrom(
    lines.map(({ line, asked }, n) => countedIn(line, asked, all[n].section.beat)),
    round,
  )
  return all.map((one, n) => leantOn(one, voice, amount, lines[n], from[n]))
}

/**
 * The strokes of a section with its line struck as the hand asks for, and what
 * lies under it by that. `from` answers what the line is counted from at a
 * beat of the piece.
 */
function leantOn<T extends StruckAt>(
  { section, strokes }: InSection<T>,
  voice: number,
  amount: number,
  asks: Asks,
  from: (beat: number) => number,
): Stroke<T>[] {
  const { line } = asks
  if (line.length === 0) return [...strokes]
  const said = line.map((each) => each.said)
  const added = addedTo(asks, (beat) => from(section.beat + beat), section.beatsPerBar)
  const width = WITH_BARS * section.beatsPerBar
  // A line that is already as hard as can be goes nowhere, and what is under it does not either.
  const leant = said.map((units, n) => lean(units, added[n]) - units)
  const [saidNear, leantNear] = [said, leant].map((values) => meanNear(line, values, width))
  const steady = 1 - STEADIER * Math.min(1, amount)
  /** The note of the line that is struck in the stroke, or was last. */
  let last = 0
  return strokes.map((stroke) => {
    const beat = stroke.beat - section.beat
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
 * either. Of two notes that get as many the one that is written louder stays the
 * louder.
 */
function lean(written: number, units: number): number {
  const room = units > 0 ? UNITS - written : written - 1
  if (room <= 0) return Math.min(UNITS, Math.max(1, written))
  return written + Math.sign(units) * room * Math.tanh(Math.abs(units) / room)
}

/** The notes that carry these strokes, one after another. */
function lineOf({ section, strokes }: InSection, beatAt: Played['beatAt']): OfLine[] {
  const notes = strokes.flatMap((stroke) => {
    const note = carrying(stroke)
    if (!note) return []
    const beats = note.beats ?? beatAt(note.atSec + note.durSec) - beatAt(note.atSec)
    return [{ beat: note.beat - section.beat, beats, note: note.note, said: saidOf(note) }]
  })
  return lasting(notes, section.beatsPerBar)
}

/** How far a line goes up and down by itself. */
interface Goes {
  /** Units for each semitone higher. */
  readonly climb: number
  /** Units from the middle of a phrase to where it is fullest. */
  readonly fuller: number
}

/** The line of a section with its phrases, and what a hand asks of each of its notes. */
interface Asks {
  readonly line: readonly OfLine[]
  readonly arcs: readonly Arc[]
  /** How hard, in units, all of them counted from one place, which is the same in every section. */
  readonly asked: readonly number[]
}

function askedOf(line: readonly OfLine[], { climb, fuller }: Goes, beatsPerBar: number): Asks {
  const heights = heightsOf(line, beatsPerBar)
  const lowest = Math.max(...heights) - REACHES
  const arcs = arcsOf(
    line.map(({ beat, beats, note, said }) => ({ beat, beats, note, velocity: said / UNITS })),
    beatsPerBar,
    beatsPerBar,
  )
  const asked = line.map(
    ({ beat }, n) => fuller * liftIn(arcs, beat) + climb * Math.max(lowest, heights[n]),
  )
  return { line, arcs, asked }
}

/**
 * What the line of a section is counted from by itself, and where it comes in
 * and goes out: from what is asked of it in the middle, so that all that is
 * added to it comes to nothing. `start` is the beat that the section begins on.
 */
function countedIn(
  line: readonly OfLine[],
  asked: readonly number[],
  start: number,
): Counted | undefined {
  if (line.length === 0) return undefined
  const middles = line.map(({ beat, lasts }) => beat + lasts / 2)
  return {
    ...{ from: meanOf(line, asked), at: start + meanOf(line, middles) },
    ...{ first: asked[0], last: asked[asked.length - 1] },
  }
}

/**
 * How many units harder each note of a line is struck than it is written: by
 * what is asked of it over what the line is counted from there. They come to
 * nothing over the whole of a section that stands alone, so that its line stays
 * as loud as it is written. A phrase that somebody wrote out from soft to loud
 * has less of them the further it goes, and none where that is `WRITTEN_OUT`
 * further than all of them would take it.
 */
function addedTo(
  { line, arcs, asked: all }: Asks,
  countedAt: (beat: number) => number,
  beatsPerBar: number,
): number[] {
  const asked = line.map(({ beat }, n) => all[n] - countedAt(beat))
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
    return its.map((n) => left * asked[n])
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
function meanOf(line: readonly Pick<InLine, 'lasts'>[], values: readonly number[]): number {
  const all = line.reduce((sum, { lasts }) => sum + lasts, 0)
  if (all <= 0) return values[0]
  return line.reduce((sum, { lasts }, n) => sum + lasts * values[n], 0) / all
}
