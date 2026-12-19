// Where moves have what they move, second by second. A move goes over a
// section, at each of the places that has in the form, or over the whole piece.
// What stands on a beat is asked of the timeline, so that it stays there
// wherever a player takes his time. A section that says itself how something
// moves has the word, and what goes over the whole piece is after it where it
// would have been by then.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { seededUnit } from '../../core/clips/chance'
import { VELOCITY } from '../music'
import { type Curve, type Lfo, type Move, type MoveTarget, type Piece, type Way } from './format'
import { gainOf } from './series'
import { type PlacedSection, type Timeline } from './timeline'
import {
  type Chance,
  edgesInGain,
  onCurves,
  type Rounds,
  toAndFro,
  type Turning,
  valueIn,
  waveOver,
} from './waves'

/** Something that moves. */
export interface Moved {
  /** What tells it from everything else that does. */
  readonly name: string
  /** Its own move among those of a section or of the piece. */
  readonly moveIn: (moves: readonly Move[]) => Move | undefined
  /** What it is where nothing moves it, which its levels count from. */
  readonly base: number
  /** How it goes from one point to the next. */
  readonly curve: 'linear' | 'exponential'
  /** How long it takes to be somewhere else at once. It is under way before the beat it is there on. */
  readonly edgeSec: number
  /** It is how loud something is, as a gain. */
  readonly isGain: boolean
}

/** What a move goes over: a section at one of its places, or all of them. */
type Span = Pick<PlacedSection, 'beat' | 'beats' | 'startSec' | 'endSec'>

/** What a move is drawn with. */
interface Drawing extends Moved {
  readonly timeline: Timeline
  readonly chance: Chance
}

/** How long the shortest round is of the LFOs that move it, in seconds. Infinity where none does. */
export function shortestRound(
  { moveIn }: Moved,
  { form, moves }: Pick<Piece, 'form' | 'moves'>,
): number {
  const whole = { moves, tempo: form.flatMap(({ tempo }) => tempo) }
  return [...form, whole].reduce((least, { moves: its, tempo }) => {
    const every = moveIn(its)?.lfo?.every
    if (!every) return least
    const sec = 'beats' in every ? (every.beats * 60) / Math.max(...tempo) : every.seconds
    return Math.min(least, sec)
  }, Infinity)
}

/** Where it is over the whole piece, from its start to its end. */
export function goesThrough(
  moved: Moved,
  timeline: Timeline,
  { moves, seed }: Pick<Piece, 'moves' | 'seed'>,
): Breakpoint[] {
  const { places } = timeline
  const { base, curve, edgeSec, moveIn } = moved
  const draws =
    (...of: (string | number)[]) =>
    (round: number): number =>
      seededUnit(seed, 'lfo', moved.name, ...of, round)
  const whole = { beat: 0, beats: timeline.beats, startSec: 0, endSec: timeline.seconds }
  const long = moveIn(moves)
  const over = draws()
  // A piece that goes round has to end as it begins.
  const its = { of: over, next: timeline.loop ? over : undefined }
  const line = long && lineOver(long, whole, { ...moved, timeline, chance: its })
  const own = places.map(({ section }) => moveIn(section.moves))
  const points = places.flatMap((place, index) => {
    const { section, startSec, endSec, round } = place
    const move = own[index]
    if (move) {
      // Played once more right after itself, it goes over into that.
      const after = places[index + 1] ?? (timeline.loop ? places[0] : undefined)
      const next =
        after?.section.name === section.name ? draws(section.name, after.round) : undefined
      const chance = { of: draws(section.name, round), next }
      return lineOver(move, place, { ...moved, timeline, chance })
    }
    if (!line) {
      return [startSec, endSec - edgeSec].map((timeSec) => ({ timeSec, value: base, curve }))
    }
    // It goes on from the place before, and has a point of its own only where that had its own word.
    const [isBack, isLeft] = [own[index - 1], own[index + 1]].map((each) => each !== undefined)
    const from = index === 0 ? 0 : startSec
    const to = isLeft ? endSec - edgeSec : endSec
    const cut = (timeSec: number): Breakpoint => ({ timeSec, value: valueIn(line, timeSec), curve })
    return [
      ...(isBack ? [cut(from)] : []),
      ...line.filter(({ timeSec: sec }) => sec < to && (isBack ? sec > from : sec >= from)),
      ...(isLeft ? [cut(to)] : []),
    ]
  })
  // One that goes straight, and in sections alone, has its jumps as it always had them.
  const isPlain = !long && !own.some((move) => move?.lfo ?? move?.curves)
  return moved.isGain && !isPlain ? edgesInGain(points, edgeSec) : points
}

/** Where a move has it over a span. It is on its way to what comes after that before the span is over. */
function lineOver({ target, lfo, ...one }: Move, span: Span, drawing: Drawing): Breakpoint[] {
  const own = wayOver(one, target, span, drawing)
  if (!lfo) return own
  const { timeline, chance, edgeSec } = drawing
  const grown = [0, lfo.fade].map((beats, index) => ({
    timeSec: timeline.secondsAt(span.beat + beats),
    value: lfo.fade > 0 ? index : 1,
  }))
  const wave = waveOver(lfo.wave, roundsOver(lfo, span, drawing), chance, edgeSec)
  return toAndFro(own, wayOver(lfo.to, target, span, drawing), wave, grown)
}

/** When the rounds of an LFO are. Those in beats are asked of the timeline, and the others only where they begin. */
function roundsOver({ every, phase }: Lfo, span: Span, { timeline, edgeSec }: Drawing): Rounds {
  const { beat, startSec: fromSec, endSec } = span
  const toSec = endSec - edgeSec
  if ('beats' in every) {
    return {
      ...{ fromSec, toSec },
      secondsAt: (round) => timeline.secondsAt(beat + (round - phase) * every.beats),
      roundAt: (sec) => (timeline.beatAt(sec) - beat) / every.beats + phase,
    }
  }
  const zero = timeline.secondsAt(beat)
  return {
    ...{ fromSec, toSec },
    secondsAt: (round) => zero + (round - phase) * every.seconds,
    roundAt: (sec) => (sec - zero) / every.seconds + phase,
  }
}

/** Where some values are over a span. It waits at the first of them for the beat of that, and stays at the last. */
function wayOver(way: Way, target: MoveTarget, span: Span, drawing: Drawing): Breakpoint[] {
  const { beat, beats, startSec, endSec } = span
  const { timeline, base, curve, edgeSec } = drawing
  const placed: Turning[] = []
  // From the last to the first, since the last value of a beat is the one that stands on it.
  let after = { at: Infinity, timeSec: Infinity }
  for (const { at, value, by } of pointsOf(way, beats).reverse()) {
    const own = at === beats ? endSec - edgeSec : timeline.secondsAt(beat + at)
    const latest = at === after.at ? after.timeSec - edgeSec : after.timeSec
    const timeSec = Math.max(startSec, Math.min(own, latest))
    if (timeSec === after.timeSec) continue
    placed.unshift({ timeSec, value: heardAs(target, value, base), curve, by })
    after = { at, timeSec }
  }
  // In a pickup it is where it is on the first beat.
  if (placed[0].timeSec > startSec) placed.unshift({ ...placed[0], timeSec: startSec })
  return onCurves(placed, edgeSec)
}

/** The values of a way on the beats of what they go over, of which that has `beats`. */
export function pointsOf(
  { values, beats: stands, curves }: Way,
  beats: number,
): { at: number; value: number; by?: Curve }[] {
  const ends = stands || values.length > 1 ? values : [values[0], values[0]]
  // Of steps each stands as long as any other. What goes somewhere is there at the end.
  const spaces = curves?.includes('steps') ? ends.length : ends.length - 1
  const points = ends.map((value, index) => ({
    at: stands?.[index] ?? (index / spaces) * beats,
    ...{ value, by: curves?.[index] },
  }))
  const last = points[points.length - 1]
  if (points[0].at > 0) points.unshift({ ...points[0], at: 0 })
  if (last.at < beats) points.push({ ...last, at: beats })
  return points
}

/** A value of a move as a course has it. A level counts from where that of what it moves stands, at `base`. */
function heardAs({ kind }: MoveTarget, value: number, base: number): number {
  if (kind === 'level') return base * gainOf(value)
  return kind === 'dynamics' ? value / 127 / VELOCITY.plain : value
}
