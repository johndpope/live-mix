// What a row of cuts does that nobody meant. A piece lasts as long as it was
// played. Where its place in the row is longer, nothing is heard until the next
// one begins, and a phrase that is laid like that is full of holes. And a piece
// that is cut a little before a stroke has the end of what came before it first,
// and the stroke itself too late, a second time where the last piece had it.

import { type FieldReader, inside } from '../fields'
import { NEAR } from '../music/bars'
import { amount, counted, quoted } from '../say'
import { type PartSound, type Piece, type PiecePart } from './format'
import { type Cut, lengthOf, type PlayedCut, type PlayedRow, rowsOf } from './play-cut'
import { writtenAs } from './spans'
import { keepsBeat } from './tight'
import { type PlacedSection, type Timeline } from './timeline'

/** Nothing is heard for so long at the least, in seconds. A shorter hole is over before it is one. */
const SILENT_SEC = 0.01
/** What is as long as a beat is a rest, and no piece that ends too soon. So is what comes after a hit, which fills less than this share of its place. */
const REST_BEATS = 1
const FILLS = 0.5
/** How long a piece rings on after it was cut: of a loop, and of a recording with no beat, in seconds. */
const RINGS_SEC = { loop: 0.03, free: 0.15 } as const
/** A piece begins with the stroke that it is cut this near to, in seconds. One that comes so much later was meant too. */
const CUT_BY_SEC = 0.025
const MEANT_SEC = 0.06
/** The parts of a beat that the places and the rests of a loop are written in, and how near to those they are, in beats. */
const WRITTEN = [4, 3] as const
const HAIR = 0.004

/** A piece of a row, with the section it is in. */
interface InRow {
  readonly cut: Cut
  readonly place: PlacedSection
  /** How long nothing is heard after it, or how long before its stroke it begins, in ms. */
  readonly ms: number
}

/** A piece that begins before a stroke that the one before it has played, at that place in the recording. */
interface Twice extends InRow {
  readonly stroke: number
  /** Whether it is the last that the one before has. Where it is not, this one goes back to it, and the other is to go on. */
  readonly isLast: boolean
}

/** Says of every part once what is missing in its rows of cuts, and what is in them twice. */
export function tellHoles(piece: Piece, timeline: Timeline, reader: FieldReader): void {
  for (const part of piece.parts) {
    if (part.sound.plays.kind !== 'recording') continue
    const seen = new Set<string>()
    const holes: InRow[] = []
    const twice: Twice[] = []
    let count = 0
    for (const place of timeline.places) {
      if (seen.has(place.section.name)) continue
      seen.add(place.section.name)
      const rows = rowsOf(part, place, timeline, piece.seed)
      for (const row of rows) {
        count += row.cuts.length
        holes.push(...holesIn(row, rows, part, place))
        twice.push(...twiceIn(row, part, place))
      }
    }
    const path = inside('parts', part.name)
    if (holes.length > 0) reader.mended(path, holesSaid(holes, count, part.sound))
    if (twice.length > 0) reader.mended(path, twiceSaid(twice))
  }
}

/** The pieces of a row after which nothing is heard until the next begins, where neither a rest nor a longer place was written. */
function holesIn(
  { pieces, cuts }: PlayedRow,
  rows: readonly PlayedRow[],
  part: PiecePart,
  place: PlacedSection,
): InRow[] {
  const fastest = Math.max(...place.section.tempo)
  const all = rows.flatMap((row) => row.cuts)
  return cuts.slice(0, -1).flatMap((cut, n) => {
    const [is, then, next] = [pieces[n], pieces[n + 1], cuts[n + 1]]
    const lasts = (lengthOf(cut.cut) * fastest) / 60
    const beats = is.beats ?? Math.ceil(lasts - NEAR)
    // Where the next begins later than its place ends a rest is written. Where it goes back in the recording the piece is a hit of its own.
    if (then.beat > is.beat + beats + NEAR || then.from <= is.from) return []
    const less = beats - lasts
    if (less >= REST_BEATS || lasts < FILLS * beats) return []
    if (cut.cut.loop && less > NEAR && isWritten(less)) return []
    const over = cut.atSec + cut.durSec
    const silent = next.atSec - over - ringOf(cut.cut, part.sound)
    const isHeard = all.some(
      (each) => each !== cut && each.atSec < over && each.atSec + each.durSec > next.atSec,
    )
    return silent < SILENT_SEC || isHeard ? [] : [{ cut, place, ms: 1000 * silent }]
  })
}

/** Whether so many beats are what somebody writes: a half, a quarter or a third. A piece of a loop with so many too few has a rest after it. */
const isWritten = (beats: number): boolean =>
  WRITTEN.some((parts) => Math.abs(beats - Math.round(beats * parts) / parts) < HAIR)

/** How many seconds one of what the places of a cut are measured in lasts, as it is played. */
const unitOf = (cut: PlayedCut): number => lengthOf({ ...cut, from: 0, to: 1 })

/** The strokes of a recording from one place in it on, in the measure of a cut: in the round of a loop that begins there. */
function strokesFrom(from: number, { loop }: PlayedCut, { plays }: PartSound): number[] {
  if (plays.kind !== 'recording') return []
  const onsets = plays.onsetsSec ?? []
  if (!loop) return onsets.filter((at) => at >= from)
  const { beats } = loop.plan
  const by = beats / (loop.of ?? plays.seconds)
  return onsets
    .map((at) => at * by)
    .filter((at) => at < beats)
    .map((at) => at + Math.ceil((from - at) / beats) * beats)
    .sort((a, b) => a - b)
}

/** How long a piece rings on after it was cut: up to the next stroke of its recording, or the end of that. */
function ringOf(cut: PlayedCut, sound: PartSound): number {
  const { from, to, loop } = cut
  if (to < from || sound.plays.kind !== 'recording') return 0
  const unit = unitOf(cut)
  const [next = Infinity] = strokesFrom(to - CUT_BY_SEC / unit, cut, sound)
  const ends = Math.min(next, loop ? Infinity : sound.plays.seconds)
  const most = Math.min(lengthOf(cut), RINGS_SEC[loop ? 'loop' : 'free'])
  return Math.max(0, Math.min(most, (ends - to) * unit))
}

/**
 * The pieces of a row that begin a little before a stroke and with none, where the one before them has that already.
 * One that does not go on in the recording is struck again, and a loop that is cut on a part of its beat has its own
 * late strokes there.
 */
function twiceIn({ cuts }: PlayedRow, { sound }: PiecePart, place: PlacedSection): Twice[] {
  return cuts.slice(1).flatMap((each, n) => {
    const { cut } = each
    const was = cuts[n].cut
    if (cut.from <= was.from || (cut.loop && isWritten(cut.from))) return []
    const unit = unitOf(cut)
    const near = CUT_BY_SEC / unit
    const [stroke = Infinity] = strokesFrom(cut.from - near, cut, sound)
    const before = (stroke - cut.from) * unit
    if (before <= CUT_BY_SEC || before > MEANT_SEC || cut.to <= stroke) return []
    const [last, end] = [was.to - near, stroke + near]
    if (stroke < was.from - near || stroke >= last) return []
    const isLast = !strokesFrom(end, was, sound).some((at) => at < last)
    return [{ cut: each, place, stroke, isLast, ms: 1000 * before }]
  })
}

// --- What is said of them ------------------------------------------------------------

/** A piece as its text has it, with the beat and the bar it begins on. */
function pieceSaid({ cut: { cut, beat }, place }: InRow): string {
  const { name, beatsPerBar } = place.section
  const [bar, on] = [
    Math.floor((beat - place.beat) / beatsPerBar),
    (beat - place.beat) % beatsPerBar,
  ]
  const at = amount(Math.round(100 * (on + 1)) / 100)
  return `${quoted(writtenAs(cut, cut.loop !== undefined))} on beat ${at} of bar ${bar + 1} in ${quoted(name)}`
}

function holesSaid(holes: readonly InRow[], count: number, sound: PartSound): string {
  // Of those that are as long the first is told.
  const [longest] = [...holes].sort((a, b) => Math.round(b.ms) - Math.round(a.ms))
  const [end, most] = holes.length === 1 ? ['ends', ''] : ['end', ', the longest of them']
  const { from, to } = longest.cut.cut
  const isBack = to < from
  const later = keepsBeat(sound)
    ? '"tight": 1 beside the cut draws each out to the next, and so does a later end'
    : 'A later end closes that'
  // What is played backwards is over at the earlier of its two places, and no stroke of it is laid anywhere.
  const beside = isBack ? 'A piece that goes further back closes that' : later
  return `${holes.length} of its ${counted(count, 'piece')} ${end} before the next one begins, and nothing is heard until then: for ${Math.round(longest.ms)} ms after ${pieceSaid(longest)}${most}. ${beside} where the recording has no other stroke before that. A rest that is meant is written: the beats that the piece lasts, and then r`
}

function twiceSaid(twice: readonly Twice[]): string {
  const [first] = twice
  const at = `${amount(Math.round(100 * first.stroke) / 100)}${first.cut.cut.loop ? '' : 's'}`
  const more = twice.length > 1 ? `. ${counted(twice.length - 1, 'more piece')} like it` : ''
  const once = first.isLast ? `, and the one before is without it when it ends at ${at}` : ''
  return `${pieceSaid(first)} begins ${Math.round(first.ms)} ms before the stroke at ${at}, which the piece before it has already played: it is played twice, and the second time late. Cut from ${at} on it is in time${once}${more}`
}
