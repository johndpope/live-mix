// The clock a piece is played against. Written music gives one tempo to a
// section, or a straight ramp from one to another, and nothing a player does
// is straight. Inside a phrase the tempo pulls forward towards the note the
// phrase is going to and gives that back. The last beat of the phrase is held,
// and the first note of the next one is in tempo again at once. At the very end
// of a piece it falls away like a runner coming to a stop.
//
// One clock for the whole piece. Each part bending time by itself would leave
// them drifting apart, and whatever else is fitted to the clock, a pedal, a
// control that moves, a recording laid beside the notes, has to be bent with
// them. So somebody leads and the others go with that one: the tune where there
// is one, and where it rests whoever plays on. Who is asked to bend nothing
// leads nobody and goes with the others. Somebody else may keep time for
// everybody, a drum or a part that plays like a machine. Nothing is bent there,
// because a band does not slow down over its drummer.
//
// Set beside 88 recorded performances of four pieces by 22 pianists (Vienna
// 4x22, CC BY 4.0), this comes nearer to when they play than an even beat does.
// `docs/performing.md` has the figures.

import { type Arc, arcsOf, liftAt } from '../arcs'
import { type BeatNote } from '../types'
import { handed } from './hands'
import { type PieceAt, type PlayerAt, type SectionAt, type StruckAt } from './types'
import { carrierOf, carrying, strokesOf } from './voices'

/** A point of the clock: from this beat of the piece on, the tempo is this much of what is written. */
export type Bend = readonly [beat: number, factor: number]

/** Somebody who plays, with all that is struck. */
export interface Playing extends PlayerAt {
  readonly notes: readonly StruckAt[]
}

/**
 * How far the tempo pulls forward at the fullest of a phrase, as a share of
 * itself, where `bend` is 1.
 *
 * Measured over the same 88 performances, the tempo across a four-bar window
 * ran about 12% either side of a performance's own middle: slow at the edges of
 * the window and quicker inside it in three of the four pieces. Listeners,
 * asked to set the amount themselves, have been found to prefer about two
 * fifths of what players actually did, which puts the figure here. Measured
 * rubato in a slow piece runs wider still, and a piece that wants that asks for
 * more `bend`.
 */
const PULLS = 0.06
/**
 * How far the clock slows on the last beat of a phrase, as a share of itself,
 * where `bend` is 1. Measured: the beat of a melody note that a rest of a beat
 * or more followed took 32.6% longer than the beat of a note inside the line
 * (n = 68). The tempo here is down by that only at the very end of the beat, so
 * the whole of it takes about a fifth longer. Others have measured 28 to 71%
 * and found listeners prefer about 14%, which this reaches at two thirds of
 * `bend`.
 */
const ENDS = 0.326
/** The beats that are held back at the end of a phrase. */
const OVER = 1
/**
 * A phrase of one bar is one gesture and does not bend, and neither does a piece of one. One of four bends
 * fully. Its last beat is held sooner than that: at the end of two bars the
 * pianists held it two thirds as long as at the end of four.
 */
const SHORTEST_BARS = 1
const FULLY_BARS = 4
const HELD_BARS = 2.5
/** Points drawn for each phrase: enough that the curve is smooth where the clock reads between them. */
const POINTS = 12
/** The tempo is never further from what is written than this, whatever is asked for. */
const SLOWEST = 0.4
const FASTEST = 1.45
/** A pickup of so many beats is played while the phrase before it is held. It leads to the next one, which begins on its bar line. */
const PICKUP = 1

/**
 * The slowing at the very end. The curve is the one Friberg and Sundberg fitted
 * to 24 measured ritardandi, v(x) = [1 + (vEnd^q - 1) x]^(1/q), where x is how
 * far through the slowing the music has come. They found q = 2.8 and vEnd =
 * 0.43 over their twelve players, and the fit held to within two per cent. At
 * q = 3 the curve is a body brought to a stop at an even rate of braking, which
 * is what a runner does and, measured, close to what a player does.
 */
const STOPS = 3
const LEFT_AT_END = 0.43
/** It reaches so many beats back, as it did where it was measured beat by beat, and never over more than this share of the piece. */
const BRAKES = 6
const BRAKES_MOST = 3 / 8
/** The stop is so many beats after the last note is struck. What is held after it is held in tempo. */
const AFTER_LAST = 0.5

/** They lie behind everything else: nobody goes with them, and nobody keeps time by them. */
const BEHIND: readonly string[] = ['drone', 'effect', 'texture']
/** Who is listened to first. Whoever is named in neither list comes between them. */
const TUNES: readonly string[] = ['voice', 'lead']
const UNDER: readonly string[] = ['pad']

const NEAR = 1e-6

/**
 * The clock for a whole piece: the tempo at a beat as a share of what the
 * section says. Empty where nothing is bent, and the piece then keeps the
 * tempo it is written at.
 */
export function bendTempo(
  players: readonly Playing[],
  { sections, loop, beatAt }: Pick<PieceAt, 'sections' | 'loop' | 'beatAt'>,
): Bend[] {
  const band = players.filter(({ role }) => !BEHIND.includes(role)).map(asOfBand)
  if (sections.length === 0 || band.every(({ bend, close }) => bend <= 0 && close <= 0)) return []
  const kept = keptBy(band, sections)
  const stop = loop ? undefined : stopOf(band, sections, kept)
  const points: Bend[] = []
  for (const section of sections) {
    const phrases = phrasesOf(band, section, beatAt)
    for (const phrase of phrases) {
      if (!isKept(kept, phrase)) points.push(...bent(phrase, section, stop?.from ?? Infinity))
    }
  }
  return stop ? [...points, ...stopping(stop, factorAt(points, stop.from))] : points
}

// --- Who plays how --------------------------------------------------------------------

/** One of those who play together. */
interface OfBand {
  readonly player: Playing
  /** It keeps time and gives none: a kit, and a part that nobody performs. */
  readonly keeps: boolean
  readonly isKit: boolean
  /** How far it bends a phrase and slows at the end, of what was measured. */
  readonly bend: number
  readonly close: number
}

function asOfBand(player: Playing): OfBand {
  const performing = handed(player)
  const isKit = player.drums || performing?.hand === 'drums'
  if (!performing || isKit) return { player, keeps: true, isKit, bend: 0, close: 0 }
  const { amount, bend, close } = performing
  return { player, keeps: amount <= 0, isKit, bend: amount * bend, close: amount * close }
}

/** Some beats of the piece. */
interface Stretch {
  readonly from: number
  readonly to: number
}

/**
 * Where somebody keeps time: from one of its strokes to the next, wherever they
 * lie no more than a bar apart. So a single crash keeps none, and neither does a
 * chord that is struck once in two bars. A loop keeps it in the whole of its
 * section.
 */
function keptBy(band: readonly OfBand[], sections: readonly SectionAt[]): Stretch[] {
  const kept: { from: number; to: number }[] = sections
    .filter(({ steady }) => steady)
    .map(({ beat, beats }) => ({ from: beat, to: beat + beats }))
  for (const { player, keeps } of band) {
    if (!keeps) continue
    const beats = player.notes.map(({ beat }) => beat).sort((a, b) => a - b)
    let [n, stretch] = [0, { from: -Infinity, to: -Infinity }]
    for (const beat of beats) {
      while (n + 1 < sections.length && sections[n + 1].beat <= stretch.to + NEAR) n++
      if (beat - stretch.to > sections[n].beatsPerBar + NEAR) {
        stretch = { from: beat, to: beat }
        kept.push(stretch)
      }
      stretch.to = beat
    }
  }
  return kept.filter(({ from, to }) => to - from > NEAR)
}

const isKept = (kept: readonly Stretch[], { from, to }: Stretch): boolean =>
  kept.some((each) => each.from < to - NEAR && each.to > from + NEAR)

// --- Where a phrase begins and ends -----------------------------------------------------

/** A note of whoever leads, in beats from the start of its section. */
interface Leading extends BeatNote {
  readonly bend: number
}

/** A phrase as the clock has it, in beats from the start of its section. */
interface Phrase extends Stretch {
  /** Where it is fullest. */
  readonly peak: number
  /** How far it is bent, of what was measured. */
  readonly bend: number
}

/** The phrases of a section, in beats of the piece. */
function phrasesOf(
  band: readonly OfBand[],
  section: SectionAt,
  beatAt: (sec: number) => number,
): Phrase[] {
  const { beat: start, beats, beatsPerBar } = section
  const players = band.filter(({ keeps, bend }) => !keeps && bend > 0)
  const lines = [0, 1, 2, 3].map((rank) =>
    lineOf(
      players.filter(({ player }) => rankOf(player) === rank),
      section,
      beatAt,
    ),
  )
  return phrasesBetween(0, beats, lines, beatsPerBar).map(({ from, to, peak, bend }) => ({
    ...{ from: start + from, to: start + to, peak: start + peak, bend },
  }))
}

/** Who leads before whom: the tune, what goes with it, what lies under both, and a bass at last. */
function rankOf(player: PlayerAt): number {
  if (TUNES.includes(player.role)) return 0
  if (UNDER.includes(player.role)) return 2
  return carrierOf(player) === 'bottom' ? 3 : 1
}

/** The line that these players carry together through a section. A pickup to the next one is none of it. */
function lineOf(
  players: readonly OfBand[],
  { beat: start, beats }: SectionAt,
  beatAt: (sec: number) => number,
): Leading[] {
  if (players.length === 0) return []
  const notes = players.flatMap(({ player, bend }) =>
    player.notes
      .filter(({ beat, pickup }) => !pickup && beat >= start - NEAR && beat < start + beats - NEAR)
      .map((note) => ({ ...note, bend })),
  )
  return strokesOf(notes, carrierOf(players[0].player)).flatMap((stroke) => {
    const note = carrying(stroke)
    if (!note) return []
    const lasts = note.beats ?? beatAt(note.atSec + note.durSec) - beatAt(note.atSec)
    const { bend, gain: velocity } = note
    return [{ beat: note.beat - start, beats: lasts, note: note.note, velocity, bend }]
  })
}

/**
 * The phrases between two beats of a section: those of the first of these
 * lines, and where it rests for more than a bar those of the next.
 */
function phrasesBetween(
  from: number,
  to: number,
  [line, ...others]: readonly (readonly Leading[])[],
  beatsPerBar: number,
): Phrase[] {
  if (line === undefined || to - from <= beatsPerBar + NEAR) return []
  const inside = line.filter(({ beat }) => beat >= from - NEAR && beat < to - NEAR)
  const all: Phrase[] = []
  let until = from
  for (const phrase of phrasesIn(inside, to, beatsPerBar)) {
    all.push(...phrasesBetween(until, phrase.from, others, beatsPerBar), phrase)
    until = phrase.to
  }
  return [...all, ...phrasesBetween(until, to, others, beatsPerBar)]
}

/**
 * The phrases of one line. Each goes on until the next begins. Where that is
 * more than a bar off, and at the end of the line, it goes on to the bar line
 * after its last note, of which no more than a bar counts, however long it is
 * held. One note alone leads to no other and is no phrase.
 */
function phrasesIn(line: readonly Leading[], end: number, beatsPerBar: number): Phrase[] {
  const barLine = (beat: number): number => Math.ceil(beat / beatsPerBar - NEAR) * beatsPerBar
  /** The bar line that a pickup leads to, and any other beat as it is. */
  const begins = (beat: number): number =>
    barLine(beat) - beat <= PICKUP + NEAR ? barLine(beat) : beat
  const arcs = arcsOf(line, beatsPerBar, beatsPerBar)
  let until = -Infinity
  return arcs.flatMap((arc, n) => {
    const next = arcs.at(n + 1)
    const goesOn = next !== undefined && next.from - arc.to <= beatsPerBar + NEAR
    const from = Math.max(until, begins(arc.from))
    const to = Math.min(end, goesOn ? begins(next.from) : barLine(arc.home ?? arc.to))
    until = goesOn ? to : -Infinity
    if (arc.alone || to - from < NEAR) return []
    const its = line.filter(({ beat }) => beat >= arc.from && beat < arc.to)
    const bend = its.reduce((sum, note) => sum + note.bend, 0) / its.length
    return [{ from, to, peak: Math.max(from, arc.peak), bend }]
  })
}

// --- How it is bent ---------------------------------------------------------------------

/**
 * One phrase: its pull forward towards where it is fullest and back at its
 * ends, and its last beat held. Over the phrase the pull comes to nothing, so
 * only what is held at its end adds time. The next beat is in tempo at once.
 * `stop` is where the slowing at the end of the piece begins. A phrase that goes
 * on past there is left to that.
 */
function bent({ from, to, peak, bend }: Phrase, section: SectionAt, stop: number): Bend[] {
  if (from > stop - NEAR) return []
  const bars = (to - from) / section.beatsPerBar
  const deep = bend * PULLS * grown(bars, FULLY_BARS)
  const late = bend * ENDS * grown(bars, HELD_BARS)
  if (deep < NEAR && late < NEAR) return []
  const arc: Arc = { from, to, peak }
  const lifted = (beat: number): number => 1 + deep * liftAt([arc], Math.min(beat, to - NEAR))
  // What the pull would cost in time, so that it gives back what it took.
  const middles = Array.from(
    { length: POINTS },
    (_, n) => from + ((to - from) * (n + 0.5)) / POINTS,
  )
  const cost = middles.reduce((sum, beat) => sum + 1 / lifted(beat), 0) / POINTS
  const pulled = (beat: number): number => held(lifted(beat) * cost)
  const isWhole = to <= stop + NEAR
  const until = isWhole ? to - OVER : stop
  const points = Array.from({ length: POINTS + 1 }, (_, n): Bend => {
    const beat = from + ((until - from) * n) / POINTS
    return [beat, pulled(beat)]
  })
  const ending: readonly Bend[] = isWhole
    ? [
        [to, held(pulled(to) / (1 + late))],
        [to, 1],
      ]
    : []
  return [[from, 1], ...points, ...ending]
}

/** How much of what a long phrase does one of so many bars does, 0 to 1. */
const grown = (bars: number, fully: number): number =>
  Math.min(1, Math.max(0, (bars - SHORTEST_BARS) / (fully - SHORTEST_BARS)))

/** The slowing at the end of a piece, and how much of the tempo is left where it stops. */
interface Stop extends Stretch {
  readonly left: number
}

/**
 * Where a piece slows to its end: over the beats that lead to the last note
 * that is struck, and half of one more. It does not where somebody keeps time
 * there, and not in a piece of one bar. Where the document has the tempo fall
 * there itself, that is how it ends, and nothing is taken off that.
 */
function stopOf(
  band: readonly OfBand[],
  sections: readonly SectionAt[],
  kept: readonly Stretch[],
): Stop | undefined {
  const last = band
    .filter(({ isKit }) => !isKit)
    .flatMap(({ player }) => player.notes)
    .reduce((beat, note) => Math.max(beat, note.beat), -Infinity)
  if (last === -Infinity) return undefined
  const [{ beat: start, beatsPerBar }] = sections
  const to = last + AFTER_LAST
  const from = to - Math.min(BRAKES, BRAKES_MOST * (to - start))
  const isIn = ({ beat }: { readonly beat: number }): boolean => beat >= from - NEAR
  const falls = sections.some(
    ({ beat, beats, bpm: [first, then] }) => then < first - NEAR && beat + beats > from + NEAR,
  )
  const closing = band.filter(({ keeps, player }) => !keeps && player.notes.some(isIn))
  const isShort = to - start <= SHORTEST_BARS * beatsPerBar + NEAR
  if (isShort || closing.length === 0 || isKept(kept, { from, to })) return undefined
  if (falls) return { from, to, left: 1 }
  const asked = closing.filter(({ close }) => close > 0)
  if (asked.length === 0) return undefined
  const close = asked.reduce((sum, each) => sum + each.close, 0) / asked.length
  return { from, to, left: 1 - (1 - LEFT_AT_END) * Math.min(1, close) }
}

/**
 * The slowing at the very end. The pull of the phrase it begins inside is
 * carried through it at the value it had there: coming to a stop is one gesture
 * and not two, so the phrase does not go on bending underneath it.
 */
function stopping({ from, to, left }: Stop, pulled: number): Bend[] {
  const slowed = Array.from({ length: POINTS + 1 }, (_, n): Bend => {
    const share = n / POINTS
    const factor = (1 + (left ** STOPS - 1) * share) ** (1 / STOPS)
    return [from + (to - from) * share, held(pulled * factor)]
  })
  return [...slowed, [to, 1]]
}

/** The tempo of a curve at a beat, read straight between the points it has. Where two stand on one beat it is the later. 1 where it has none. */
export function factorAt(curve: readonly Bend[], beat: number): number {
  if (curve.length === 0) return 1
  const next = curve.findIndex(([at]) => at > beat)
  if (next === 0) return curve[0][1]
  if (next < 0) return curve[curve.length - 1][1]
  const [was, from] = curve[next - 1]
  const [is, to] = curve[next]
  return from + ((to - from) * (beat - was)) / (is - was)
}

/** A tempo that is never further from what is written than a player would go. */
const held = (factor: number): number => Math.min(FASTEST, Math.max(SLOWEST, factor))
