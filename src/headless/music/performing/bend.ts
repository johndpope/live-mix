// The clock a piece is played against. Written music gives one tempo to a
// section, or a straight ramp from one to another, and nothing a player does
// is straight. Inside a phrase the tempo pulls forward towards the note the
// phrase is going to and gives that back at its end, and at the very end of a
// piece it falls away like a runner coming to a stop.
//
// One clock for the whole piece. Each part bending time by itself would leave
// them drifting apart, and whatever else is fitted to the clock, a pedal, a
// control that moves, a recording laid beside the notes, has to be bent with
// them.

import { type Arc, arcsOf, liftAt } from '../arcs'
import { type BeatNote } from '../types'
import { type PieceAt, type PlayerAt, type SectionAt, type StruckAt } from './types'

/** A point of the clock: from this beat of the piece on, the tempo is this much of what is written. */
export type Bend = readonly [beat: number, factor: number]

/**
 * How far the tempo pulls forward at the fullest of a phrase, as a share of
 * itself, where `bend` is 1.
 *
 * Measured over 88 recorded performances (Vienna 4x22, CC BY 4.0), the tempo
 * across a four-bar window ran about 12% either side of a performance's own
 * middle: slow at the edges of the window and quicker inside it in three of
 * the four pieces. Listeners, asked to set the amount themselves, have been
 * found to prefer about two fifths of what players actually did, which puts
 * the figure here. Measured rubato in a slow piece runs wider still, and a
 * piece that wants that asks for more `bend`.
 */
const PULLS = 0.06
/**
 * How far the clock slows on the last beat of a phrase, as a share of itself,
 * where `bend` is 1. Measured: the beat of a melody note that a rest of a beat
 * or more followed took 32.6% longer than the beat of a note inside the line
 * (n = 68). Others have measured 28 to 71% and found listeners prefer about
 * 14%, which this reaches at a little under half of `bend`.
 */
const ENDS = 0.326
/**
 * How much more of that a long phrase takes than a short one. A phrase of one
 * bar is held in one gesture and hardly bends; four bars bend fully.
 */
const SHORTEST_BARS = 1
const FULLY_BARS = 4
/** Points drawn for each phrase: enough that the curve is smooth where the clock reads between them. */
const POINTS = 12
/** The tempo is never further from what is written than this, whatever is asked for. */
const SLOWEST = 0.4
const FASTEST = 1.45

const NEAR = 1e-6

/**
 * The clock for a whole piece: the tempo at a beat as a share of what the
 * section says. Empty where nothing is bent, and the piece then keeps the
 * tempo it is written at.
 */
export function bendTempo(
  parts: readonly (PlayerAt & { readonly notes: readonly StruckAt[] })[],
  { sections, performing }: PieceAt,
): Bend[] {
  const lines = parts.map(({ notes }) => notes)
  const bend = performing.amount * performing.bend
  const close = performing.amount * performing.close
  if (bend <= 0 && close <= 0) return []
  const points: Bend[] = []
  const last = sections[sections.length - 1]
  // Where the piece itself ends. The phrase that ends there is left to the
  // closing, which slows further than the end of a phrase does and would
  // otherwise be slowed on top of.
  const ends = last ? last.beat + last.beats : 0
  for (const section of sections) {
    // A loop plays in it and keeps one tempo, so nothing of it is bent.
    if (bend <= 0 || section.steady) continue
    const notes = notesIn(lines, section)
    if (notes.length === 0) continue
    const arcs = arcsOf(notes, section.beatsPerBar)
    for (const arc of arcs) {
      if (arc.alone) continue
      points.push(...archOf(arc, section, bend, ends))
    }
  }
  const whole = sections.reduce((beats, { beats: its }) => beats + its, 0)
  const curve = points.length > 0 ? merged(points) : []
  return close > 0 && whole > 0 ? [...closing(curve, sections, close)] : curve
}

/** The notes of every line that lie in a section, counted from the section's own first beat. */
function notesIn(
  lines: readonly (readonly StruckAt[])[],
  { beat: start, beats }: SectionAt,
): BeatNote[] {
  const inside: BeatNote[] = []
  for (const line of lines) {
    for (const note of line) {
      const beat = note.beat - start
      if (beat < -NEAR || beat >= beats - NEAR) continue
      inside.push({ beat, beats: 1 / 4, note: note.note, velocity: note.gain })
    }
  }
  return inside
}

/**
 * One phrase's pull: forward towards where it is fullest and back at its ends.
 * Over the phrase it comes to nothing, so the phrase takes the time it is
 * written to take and the piece keeps its tempo. Only the closing slowing adds
 * time.
 */
function archOf(arc: Arc, section: SectionAt, bend: number, ends: number): Bend[] {
  const { from, to } = arc
  const beats = to - from
  if (beats < NEAR) return []
  const bars = beats / section.beatsPerBar
  const grown =
    (Math.min(FULLY_BARS, Math.max(SHORTEST_BARS, bars)) - SHORTEST_BARS) /
    (FULLY_BARS - SHORTEST_BARS)
  const deep = bend * PULLS * grown
  if (deep < NEAR) return []
  const lifts = Array.from({ length: POINTS + 1 }, (_, i) => {
    const beat = from + (beats * i) / POINTS
    return liftAt([arc], Math.min(beat, to - NEAR))
  })
  // What the phrase would cost in time, so that the pull gives back what it took.
  const costs = lifts.map((lift) => 1 / (1 + deep * lift))
  const mean = costs.reduce((sum, cost) => sum + cost, 0) / costs.length
  const arch = (beat: number): number =>
    (1 + deep * liftAt([arc], Math.min(beat, to - NEAR))) * mean
  const points = lifts.map((lift, i) => {
    const factor = (1 + deep * lift) * mean
    const beat = section.beat + from + (beats * i) / POINTS
    return [beat, held(factor)] as const
  })
  const closes = Math.abs(section.beat + to - ends) < NEAR
  return closes ? points : [...points, ...ending(arc, section, bend, arch)]
}

/**
 * The last beat of a phrase, held back. Unlike the pull, this is not given
 * back: a phrase that ends takes longer than it is written to take, which is
 * what a player does and what a listener hears as the end of a line.
 */
function ending(
  arc: Arc,
  section: SectionAt,
  bend: number,
  arch: (beat: number) => number,
): Bend[] {
  const slower = 1 / (1 + ENDS * bend)
  const over = Math.min(1, (arc.to - arc.from) / 2)
  if (over < NEAR || slower > 1 - NEAR) return []
  const from = arc.to - over
  return [
    [section.beat + from, held(arch(from))] as const,
    [section.beat + arc.to, held(arch(arc.to) * slower)] as const,
  ]
}

/**
 * The slowing at the very end, which is the one bending that makes a piece
 * longer than it is written.
 *
 * The curve is the one Friberg and Sundberg fitted to 24 measured ritardandi,
 * v(x) = [1 + (vEnd^q - 1) x]^(1/q), where x is how far through the slowing
 * the music has come. They found q = 2.8 and vEnd = 0.43 over their twelve
 * players, and the fit held to within two per cent. At q = 3 the curve is a
 * body brought to a stop at an even rate of braking, which is what a runner
 * does and, measured, close to what a player does.
 */
const STOPS = 3
const LEFT_AT_END = 0.43

function closing(
  curve: readonly Bend[],
  sections: readonly SectionAt[],
  close: number,
): Bend[] {
  const last = sections[sections.length - 1]
  if (!last) return [...curve]
  const end = last.beat + last.beats
  // Over the last six beats, which is as far back as the slowing reached when
  // it was measured beat by beat, and never over more than a quarter of the piece.
  const whole = end - sections[0].beat
  const over = Math.min(6, whole / 4)
  if (over < NEAR) return [...curve]
  const from = end - over
  /** How much of the tempo is left at the end, from the measured fit where the slowing is full. */
  const left = 1 - (1 - LEFT_AT_END) * Math.min(1, close)
  const slowed = Array.from({ length: POINTS + 1 }, (_, i) => {
    const share = i / POINTS
    const factor = Math.max(left, (1 + (left ** STOPS - 1) * share) ** (1 / STOPS))
    return [from + over * share, factor] as const
  })
  const before = curve.filter(([beat]) => beat < from - NEAR)
  // The pull of the phrase the closing begins inside is carried through it at
  // the value it had where the closing begins. Coming to a stop is one gesture
  // and not two, so the phrase does not go on bending underneath it.
  const under = factorAt(curve, from)
  return [...before, ...slowed.map(([beat, factor]) => [beat, held(under * factor)] as const)]
}

/** The tempo of a curve at a beat, read straight between the points it has. 1 where it has none. */
export function factorAt(curve: readonly Bend[], beat: number): number {
  if (curve.length === 0) return 1
  if (beat <= curve[0][0]) return curve[0][1]
  const next = curve.findIndex(([at]) => at > beat)
  if (next <= 0) return curve[curve.length - 1][1]
  const [was, from] = curve[next - 1]
  const [is, to] = curve[next]
  return is - was < NEAR ? to : from + ((to - from) * (beat - was)) / (is - was)
}

/** Points of several phrases as one curve, in the order of the piece, with none twice. */
function merged(points: readonly Bend[]): Bend[] {
  const byBeat = new Map<number, number>()
  for (const [beat, factor] of [...points].sort(([a], [b]) => a - b)) {
    const was = byBeat.get(beat)
    // Where two phrases meet, the slower of the two stands: neither is hurried by the other.
    byBeat.set(beat, was === undefined ? factor : Math.min(was, factor))
  }
  return [...byBeat].sort(([a], [b]) => a - b)
}

/** A tempo that is never further from what is written than a player would go. */
const held = (factor: number): number => Math.min(FASTEST, Math.max(SLOWEST, factor))
