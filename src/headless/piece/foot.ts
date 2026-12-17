// What a foot does with the sustain pedal while a part plays: where the
// dampers of its strings are from each second of the piece on. It is made of
// what the document says, of the harmony, and of the strokes as they are
// played, since a foot goes with the hands and not with the beat.
//
// The pedal comes up with the stroke it is changed on and goes down again
// after it. So what is struck there rings on, and what rang before is damped.

import { seededUnit } from '../../core/clips/chance'
import { momentOf } from '../music'
import { type PiecePart } from './format'
import { turnsIn } from './harmony'
import { pedalIn, type UsedPedal } from './pedal'
import { type HeldNote, type PlayedNote } from './perform'
import { type PlacedSection, type Timeline } from './timeline'

/** Where the dampers are from a second of the piece on, until the next point. */
export interface FootPoint {
  readonly atSec: number
  /** How far they are off the strings: 0 for on them, 1 for all the way. */
  readonly depth: number
  /** No foot is on the pedal, and an instrument with one of its own is as it comes. */
  readonly idle?: true
}

/**
 * How long after a stroke the pedal goes down again: the median of what was
 * recorded of pianists together with their pedals, where half of all changes
 * lie between 27 and 135 ms.
 */
const LAG_SEC = 0.07
/**
 * It is a tenth of a second on its way, and the dampers leave the strings late
 * on it: what sounded before has had time to be damped by then.
 */
const DOWN_SEC = 0.1
const LETS_GO = 0.8
/** How much sooner and later the loosest foot is at most. Half of the time it is sooner, by little. */
const SOONER_SEC = 0.015
const LATER_SEC = 0.065
/** A pedal that goes with the harmony is never changed twice in less than this. */
export const NEAREST_SEC = 0.5
/** But for that it is changed once in so many bars at least. */
const MOST_BARS = 2
const NEAR = 1e-6

/** Something the foot is to do on a beat of the piece. */
interface Step {
  readonly beat: number
  readonly depth: number
  /** The pedal comes up first, and goes down again this long after. */
  readonly lag?: number
  /** Whose idea it was: the document's own marks are kept to whatever sounds. */
  readonly by: 'hand' | 'rule' | 'chords'
  /** The harmony stays what it was, so nothing asks for it but what is struck from there on. */
  readonly stays?: boolean
  readonly idle?: true
}

/** The same once it is known when that is: with the stroke on its beat, and when that beat is due. */
interface TimedStep extends Step {
  readonly atSec: number
  readonly dueSec: number
}

/** Where the dampers of a part are all through a piece. Nothing for one that uses no pedal. */
export function footOf(
  part: PiecePart,
  timeline: Timeline,
  notes: readonly PlayedNote[],
  held: readonly HeldNote[],
  seed: number,
): FootPoint[] {
  const { places, loop, seconds } = timeline
  if (!places.some(({ section }) => pedalIn(part, section))) return []
  const steps = inTime(stepsOf(part, timeline, notes, seed), timeline, notes)
  const sounds = [...notes, ...held].map(({ atSec, durSec }) => [atSec, atSec + durSec] as const)
  if (!loop) return withoutRepeats(pointsOf(spaced(steps), sounds))
  if (steps.length === 0) return [{ atSec: 0, depth: pedalIn(part, places[0].section)?.depth ?? 0 }]
  // A round comes after one that is the same, and goes on into another.
  const rounds = (from: number, to: number): number[] =>
    Array.from({ length: to - from + 1 }, (_, i) => (from + i) * seconds)
  const points = pointsOf(
    spaced(
      rounds(-1, 1).flatMap((lap) =>
        steps.map((step) => ({ ...step, atSec: step.atSec + lap, dueSec: step.dueSec + lap })),
      ),
    ),
    rounds(-2, 2).flatMap((lap) => sounds.map(([from, to]) => [from + lap, to + lap] as const)),
  )
  const first = points.filter(({ atSec }) => atSec <= NEAR).at(-1) ?? points[0]
  const inside = points.filter(({ atSec }) => atSec > NEAR && atSec < seconds - NEAR)
  return withoutRepeats([{ ...first, atSec: 0 }, ...inside])
}

// --- What it is to do ---------------------------------------------------------------

/** What the foot is to do from the start of a piece to its end, or in one round of it. */
function stepsOf(
  part: PiecePart,
  { places, loop, pickup, isAnew }: Timeline,
  notes: readonly PlayedNote[],
  seed: number,
): Step[] {
  const steps: Step[] = []
  /** How it was used in the section before. */
  let before: UsedPedal | undefined
  const visit = (place: PlacedSection): void => {
    const { section, beat: start, round } = place
    const pedal = pedalIn(part, section)
    const lagOf = (beat: number): number => {
      const drawn = seededUnit(
        seed,
        ...['pedal', part.name, section.name, round, momentOf(beat - start)],
      )
      const side = 2 * drawn - 1
      return LAG_SEC + part.feel.loose * side * (side < 0 ? SOONER_SEC : LATER_SEC)
    }
    const changeAt = (beat: number, depth: number, by: Step['by'], stays = false): void => {
      steps.push({ beat, depth, by, stays, lag: lagOf(beat) })
    }
    const isFirst = place.index === 0 && !loop
    const from = isFirst ? -pickup : start
    if (!pedal) {
      if (before) steps.push({ beat: start, depth: 0, by: 'rule', idle: true })
    } else if (typeof pedal.change === 'object') {
      const [first] = pedal.change
      // A first mark that only puts it down says that it was up until there.
      const isUp = first.depth > 0 && !first.lifts
      if (before && isUp) steps.push({ beat: start, depth: 0, by: 'hand' })
      for (const { beat, depth, lifts } of pedal.change) {
        if (beat > place.beats + NEAR) continue
        if (lifts) changeAt(start + beat, depth, 'hand')
        else steps.push({ beat: start + beat, depth, by: 'hand' })
      }
    } else if (pedal.change === 'down') {
      const isAfterEnd = isAnew && place.index === 0
      const goesOn = !isAfterEnd && before?.change === 'down' && before.depth === pedal.depth
      // Nothing rings before a piece begins, so there is nothing to damp.
      if (isFirst) steps.push({ beat: from, depth: pedal.depth, by: 'rule' })
      else if (!goesOn) changeAt(start, pedal.depth, 'rule')
    } else {
      const by = pedal.change === 'chords' ? 'chords' : 'rule'
      if (from < start) changeAt(from, pedal.depth, by)
      for (const { beat, stays } of changesIn(pedal.change, place, notes)) {
        changeAt(beat, pedal.depth, by, stays)
      }
    }
    before = pedal
  }
  places.forEach(visit)
  if (!loop) return steps
  // A round goes on from what the one before it ended with.
  steps.length = 0
  places.forEach(visit)
  return steps
}

/** The beats of the piece on which the pedal is changed in a section, by a rule. */
function changesIn(
  change: 'chords' | 'bars' | number,
  place: PlacedSection,
  notes: readonly PlayedNote[],
): Pick<Step, 'beat' | 'stays'>[] {
  const { beat: start, beats, section } = place
  const { beatsPerBar } = section
  const each = change === 'bars' ? beatsPerBar : change
  if (each !== 'chords') {
    return Array.from({ length: Math.ceil(beats / each - NEAR) }, (_, i) => ({
      beat: start + i * each,
    }))
  }
  const turns = turnsIn(place, notes).map(({ beat, symbol }, i, all) => ({
    beat,
    stays: symbol !== undefined && symbol === all[i - 1]?.symbol,
  }))
  const all = [{ beat: start, stays: false }, ...turns.filter(({ beat }) => beat > start + NEAR)]
  // One that stands for long is taken anew on the last bar line that is near enough.
  return all.flatMap((turn, i) => {
    const next = all[i + 1]?.beat ?? start + beats
    const filled = [turn]
    const most = MOST_BARS * beatsPerBar
    let again = start + Math.floor((turn.beat - start + most) / beatsPerBar + NEAR) * beatsPerBar
    for (; again < next - NEAR; again += most) filled.push({ beat: again, stays: true })
    return filled
  })
}

// --- When it does it ----------------------------------------------------------------

/** Each step at the time of the stroke it belongs to, and on its beat where nothing is struck there. */
function inTime(
  steps: readonly Step[],
  timeline: Timeline,
  notes: readonly PlayedNote[],
): TimedStep[] {
  const struck = new Map<number, number>()
  for (const { beat, atSec } of notes) {
    const moment = momentOf(beat)
    // In a piece that loops a hand can be on the other side of its end.
    const laps = timeline.loop
      ? Math.round((timeline.secondsAt(beat) - atSec) / timeline.seconds)
      : 0
    const sec = atSec + laps * timeline.seconds
    struck.set(moment, Math.min(struck.get(moment) ?? Infinity, sec))
  }
  let last = -Infinity
  return steps.map((step) => {
    const dueSec = timeline.secondsAt(step.beat)
    last = Math.max(last, struck.get(momentOf(step.beat)) ?? dueSec)
    return { ...step, atSec: last, dueSec }
  })
}

/**
 * The steps without those that follow the harmony where it goes too fast: what
 * stands longer is kept. That goes by the beats, or a row of chords would lose
 * some of its changes for a hand that is a hair early.
 */
function spaced(steps: readonly TimedStep[]): TimedStep[] {
  const isNear = (a: TimedStep | undefined, b: TimedStep | undefined): boolean =>
    a?.by === 'chords' && b?.by === 'chords' && b.dueSec - a.dueSec < NEAREST_SEC - NEAR
  // The same chord again so soon is no other one.
  const turns: TimedStep[] = []
  for (const step of steps) if (!step.stays || !isNear(turns.at(-1), step)) turns.push(step)
  const kept: TimedStep[] = []
  turns.forEach((step, i) => {
    if (isNear(kept.at(-1), step)) {
      if (isNear(step, turns[i + 1])) return
      kept.pop()
    }
    kept.push(step)
  })
  return kept
}

/** Where the dampers are for those steps. `sounds` is from when to when each key is down. */
function pointsOf(
  steps: readonly TimedStep[],
  sounds: readonly (readonly [from: number, to: number])[],
): FootPoint[] {
  const inOrder = [...sounds].sort(([a], [b]) => a - b)
  /** Of the keys that go down before the next step: how many, when the last of them does, and until when any is down. */
  let [struck, last, until] = [0, -Infinity, -Infinity]
  return steps.flatMap(({ atSec, depth, lag, by, stays, idle }, i): FootPoint[] => {
    if (lag === undefined) return [{ atSec, depth, ...(idle && { idle }) }]
    const up = { atSec, depth: 0 }
    const next = steps[i + 1]?.atSec ?? Infinity
    const goes = atSec + lag + LETS_GO * DOWN_SEC
    for (; struck < inOrder.length && inOrder[struck][0] < next - NEAR; struck += 1) {
      last = inOrder[struck][0]
      until = Math.max(until, inOrder[struck][1])
    }
    // A harmony that is there already ends nothing. What is struck in it begins anew.
    if (stays && last <= atSec - NEAR) return []
    // A part that rests takes its foot off, unless it is told to leave it there.
    const holds = by === 'hand' || until > atSec + NEAR
    return goes < next && holds ? [up, { atSec: goes, depth }] : [up]
  })
}

/** The points without those at which nothing changes. */
function withoutRepeats(points: readonly FootPoint[]): FootPoint[] {
  const kept: FootPoint[] = []
  for (const point of points) {
    const before = kept.at(-1)
    // Of two at one time the later one stands.
    if (before && point.atSec <= before.atSec + NEAR) kept.pop()
    const stands = kept.at(-1)
    if (stands?.depth === point.depth && stands.idle === point.idle) continue
    kept.push(point)
  }
  return kept
}
