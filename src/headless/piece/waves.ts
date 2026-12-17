// What bends and what goes round, drawn with straight ways between points. A
// control goes straight from each of its points to the next one, in octaves or
// in dB where it is heard in them. So a curve and the wave of an LFO are drawn
// with as few points as keep them within a hundredth of how far they go, which
// is an eighth of a dB in a tremolo of 12: a piece can hold thousands of
// rounds. An edge takes a few thousandths of a second, since what is somewhere
// else at once clicks, and it is over in time.

import { type Breakpoint, segmentValue } from '../../core/automation/ParamLane'
import { type Curve, type Wave } from './format'

/** A place on one way, or in one round: how much of its time is over, and how far it is. */
type Corner = readonly [time: number, at: number]

/**
 * Half a cosine in five straight ways and a square in four: the fewest that
 * stay within a hundredth. Their corners lie a little beside the curve, so
 * that the ways between them are off by as much to both sides.
 */
const HALF_COSINE: readonly Corner[] = [
  [0, 0],
  [0.1335, 0.036],
  [0.3105, 0.2122],
  [0.6895, 0.7878],
  [0.8665, 0.964],
  [1, 1],
]
const SQUARE: readonly Corner[] = [
  [0, 0],
  [0.2322, 0.0447],
  [0.5043, 0.245],
  [0.7703, 0.5842],
  [1, 1],
]
const turned = (corners: readonly Corner[]): Corner[] =>
  corners.map(([time, at]): Corner => [1 - time, 1 - at]).reverse()

const CORNERS: Readonly<Record<Exclude<Curve, 'steps'>, readonly Corner[]>> = {
  straight: [
    [0, 0],
    [1, 1],
  ],
  'ease-in': SQUARE,
  'ease-out': turned(SQUARE),
  ease: HALF_COSINE,
}

/** Each wave that is the same in every round. Where it is in two places at one time it has an edge. */
const ROUNDS: Readonly<Record<Exclude<Wave, 'random' | 'drift'>, readonly Corner[]>> = {
  sine: [
    ...HALF_COSINE.map(([time, at]): Corner => [time / 2, at]),
    ...HALF_COSINE.slice(1).map(([time, at]): Corner => [(1 + time) / 2, 1 - at]),
  ],
  triangle: [
    [0, 0],
    [0.5, 1],
    [1, 0],
  ],
  up: [
    [0, 0],
    [1, 1],
  ],
  down: [
    [0, 1],
    [1, 0],
  ],
  square: [
    [0, 0],
    [0.5, 0],
    [0.5, 1],
    [1, 1],
  ],
}

/** Whether a wave is another one each time: where it goes is drawn by chance. */
export const isDrawn = (wave: Wave): boolean => !Object.hasOwn(ROUNDS, wave)

/** How many points a round of a wave takes. */
export function pointsARound(wave: Wave): number {
  if (wave === 'random') return 2
  if (wave === 'drift') return HALF_COSINE.length - 1
  // The end of one round is the start of the next, but for those with an edge there.
  const corners = ROUNDS[wave]
  return corners.length - (corners[0][1] === corners[corners.length - 1][1] ? 1 : 0)
}

/** What lies so much of the way from one value to another, in what is heard. */
function along(from: number, to: number, share: number, curve: Breakpoint['curve']): number {
  // Both ends to the last bit: the one a control can go to at the most is among them.
  if (share === 1) return to
  return curve === 'exponential' ? from * (to / from) ** share : from + (to - from) * share
}

/** Where points in the order of time have something at a second: what `ParamLane` has there, found at once among many. */
export function valueIn(points: readonly Breakpoint[], sec: number): number {
  let low = 0
  let high = points.length - 1
  if (sec <= points[0].timeSec) return points[0].value
  if (sec >= points[high].timeSec) return points[high].value
  while (high - low > 1) {
    const middle = (low + high) >> 1
    if (points[middle].timeSec <= sec) low = middle
    else high = middle
  }
  return segmentValue(points[low], points[high], sec)
}

// --- From one value to the next --------------------------------------------------------

/** A point that says how it goes on from there. */
export interface Turning extends Breakpoint {
  readonly by?: Curve
}

/** The same points, with those between them that their curves take. An edge takes `edgeSec`. */
export function onCurves(points: readonly Turning[], edgeSec: number): Breakpoint[] {
  return points.flatMap(({ by = 'straight', ...point }, index) => {
    const next = points[index + 1]
    if (!next || next.value === point.value) return [point]
    if (by === 'steps') {
      const until = next.timeSec - edgeSec
      return until > point.timeSec ? [point, { ...point, timeSec: until }] : [point]
    }
    return CORNERS[by].slice(0, -1).map(([time, at]) => ({
      ...point,
      timeSec: point.timeSec + (next.timeSec - point.timeSec) * time,
      value: along(point.value, next.value, at, point.curve),
    }))
  })
}

// --- Round after round -------------------------------------------------------------------

/** From when to when a wave goes, and where its rounds lie in that time: number 2.5 is the middle of the third. */
export interface Rounds {
  readonly fromSec: number
  readonly toSec: number
  readonly secondsAt: (round: number) => number
  readonly roundAt: (sec: number) => number
}

/**
 * What a wave takes from chance, 0 to 1, for each of its rounds, and what is
 * drawn for them by the one it goes over into: itself where it has to end as it
 * began. Left out where nothing comes that it has to meet.
 */
export interface Chance {
  readonly of: (round: number) => number
  readonly next?: (round: number) => number
}

/** Two rounds this near each other are the same moment, whatever sum they came from. */
const SAME = 1e-9
/** How far a straight way may be off where it is looked at, because the tempo changes under it. At its worst it is off by twice as much. */
const BENT = 0.0005
/** A long way is looked at this often, in seconds: it can go over many beats that somebody bends. A shorter one is looked at in its middle. */
const LOOKED_AT_SEC = 0.1

/**
 * A wave as points between 0 and 1, from `fromSec` to `toSec`. What is
 * drawn there is straight in seconds, so where the tempo changes within one
 * way that has more points, and the wave stays with its beats.
 */
export function waveOver(
  wave: Wave,
  { fromSec, toSec, secondsAt, roundAt }: Rounds,
  chance: Chance,
  edgeSec: number,
): Breakpoint[] {
  const [first, last] = [fromSec, toSec].map((sec) => Math.round(roundAt(sec) / SAME) * SAME)
  const corners = cornersOf(wave, first, last, chance)
  const points: Breakpoint[] = [{ timeSec: fromSec, value: 0 }]
  const add = (timeSec: number, value: number): void => {
    if (timeSec > points[points.length - 1].timeSec) points.push({ timeSec, value })
  }
  /** Whether what goes straight in rounds from one corner to another does so in seconds as well. */
  const isStraight = (from: Corner, fromAt: number, to: Corner, toAt: number): boolean => {
    const looks = Math.max(2, Math.ceil((toAt - fromAt) / LOOKED_AT_SEC))
    for (let n = 1; n < looks; n += 1) {
      const at = secondsAt(from[0] + ((to[0] - from[0]) * n) / looks)
      const off = (at - fromAt) / (toAt - fromAt) - n / looks
      if (Math.abs(off * (to[1] - from[1])) > BENT) return false
    }
    return true
  }
  /** Goes there, by way of the middle where that is not one straight way. */
  const go = (from: Corner, fromAt: number, to: Corner, toAt: number): void => {
    if (isStraight(from, fromAt, to, toAt)) {
      add(toAt, to[1])
      return
    }
    const middle: Corner = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
    const at = secondsAt(middle[0])
    go(from, fromAt, middle, at)
    go(middle, at, to, toAt)
  }
  corners.forEach((corner, index) => {
    const before = corners[index - 1]
    const after = corners[index + 1]
    // It begins at the last of those that are there at its start: on an edge that is where the edge goes to.
    if (corner[0] <= first + SAME) {
      points[0] = { timeSec: fromSec, value: corner[1] }
      return
    }
    const sec = corner[0] >= last - SAME ? toSec : secondsAt(corner[0])
    const from = points[points.length - 1]
    if (before?.[0] === corner[0]) {
      add(sec, corner[1])
      return
    }
    const start: Corner = [before ? Math.max(first, before[0]) : first, from.value]
    // On into an edge it goes for as long as that leaves it.
    if (after?.[0] === corner[0] && corner[0] < last - SAME) {
      const until = sec - edgeSec
      if (until <= from.timeSec) return
      const share = (roundAt(until) - start[0]) / (corner[0] - start[0])
      const turn: Corner = [roundAt(until), start[1] + (corner[1] - start[1]) * share]
      go(start, from.timeSec, turn, until)
    } else go(start, from.timeSec, corner, sec)
  })
  return points
}

/** The corners of a wave from one round to another, those it is cut at among them. */
function cornersOf(wave: Wave, first: number, last: number, chance: Chance): Corner[] {
  if (wave === 'drift') return glides(first, last, chance)
  const all: Corner[] = []
  for (let round = Math.floor(first); round < last; round += 1) {
    const its: readonly Corner[] =
      wave === 'random' ? [0, 1].map((time): Corner => [time, chance.of(round)]) : ROUNDS[wave]
    for (const [time, at] of its) {
      const before = all[all.length - 1]
      const corner: Corner = [round + time, at]
      if (before?.[0] === corner[0] && before[1] === at) continue
      // Where it begins or ends inside a way, it is where that has come to.
      if (before && before[0] < first && corner[0] > first) all.push(cutAt(first, before, corner))
      if (before && before[0] < last && corner[0] > last) {
        all.push(cutAt(last, all[all.length - 1], corner))
        return all
      }
      all.push(corner)
    }
  }
  return all.length > 0 ? all : [[first, chance.of(Math.floor(first))]]
}

/** Where a straight way between two corners is at a round. */
const cutAt = (round: number, [from, a]: Corner, [to, b]: Corner): Corner => [
  round,
  a + ((b - a) * (round - from)) / (to - from),
]

/**
 * From one draw to the next, beginning with the first. Where it goes over into
 * another it comes to where that begins, and a draw that would leave less than
 * half a round to that is passed over, or the way there would be a sharp one.
 * Otherwise it goes on to the draw after its end, and is cut short on the way.
 */
function glides(first: number, last: number, { of, next }: Chance): Corner[] {
  const start = Math.floor(first)
  const draws: Corner[] = [[first, of(start)]]
  const second = Math.ceil(first + 0.5 - SAME)
  const end = next ? last - 0.5 + SAME : Math.max(second, Math.ceil(last - SAME))
  for (let round = second; round <= end; round += 1) draws.push([round, of(round)])
  if (next) {
    const there = next(start)
    // With nothing on the way back to where it began it would stand still.
    if (draws.length === 1 && there === of(start)) draws.push([(first + last) / 2, of(start + 1)])
    draws.push([last, there])
  }
  const corners = draws.flatMap(([to, b], index) => {
    if (index === 0) return [[to, b] as const]
    const [from, a] = draws[index - 1]
    return HALF_COSINE.slice(1).map(([time, at]): Corner => [
      from + (to - from) * time,
      a + (b - a) * at,
    ])
  })
  const over = corners.findIndex(([round]) => round > last + SAME)
  if (over < 0) return corners
  return [...corners.slice(0, over), cutAt(last, corners[over - 1], corners[over])]
}

// --- The edges of a level --------------------------------------------------------------

/** How many times as loud a level gets on one straight way of an edge at the most: 12 dB. */
const LOUDER = 4

/**
 * A level that is somewhere else within `edgeSec`, with points on the way
 * there that lie evenly in gain. In dB nearly all of a long way comes in its
 * loudest moment, which clicks as if it had come at once.
 */
export function edgesInGain(points: readonly Breakpoint[], edgeSec: number): Breakpoint[] {
  return points.flatMap((point, index) => {
    const next = points[index + 1] ?? point
    const sec = next.timeSec - point.timeSec
    const [low, high] = [point.value, next.value].sort((a, b) => a - b)
    const ways = Math.ceil(Math.log(high / low) / Math.log(LOUDER))
    if (sec > edgeSec + SAME || ways < 2) return [point]
    const between = Array.from({ length: ways - 1 }, (_, n): Breakpoint => {
      const value = high / LOUDER ** (next.value > point.value ? ways - 1 - n : n + 1)
      const share = Math.abs(value - point.value) / (high - low)
      return { ...point, timeSec: point.timeSec + sec * share, value }
    })
    return [point, ...between]
  })
}

// --- Between two ends -------------------------------------------------------------------

/** How far a straight way may be off where its ends go somewhere, as a share of the widest there is between them. */
const CROSSED = 0.0015

/**
 * What goes to and fro between two ends as a wave does, each of which may go
 * somewhere itself. `grown` is how much of its width it has: at 0 it stands in
 * the middle of the two.
 */
export function toAndFro(
  one: readonly Breakpoint[],
  other: readonly Breakpoint[],
  wave: readonly Breakpoint[],
  grown: readonly Breakpoint[],
): Breakpoint[] {
  const { curve } = one[0]
  const isStill = [one, other, grown].every((line) =>
    line.every(({ value }) => value === line[0].value),
  )
  if (isStill && grown[0].value === 1) {
    // From corner to corner it is straight, as the wave is.
    const [from, to] = [one[0].value, other[0].value]
    if (from === to) return [...one]
    return wave.map(({ timeSec, value }) => ({
      timeSec,
      value: along(from, to, value, curve),
      curve,
    }))
  }
  const lines = [one, other, wave, grown]
  const times = [...new Set(lines.flatMap((line) => line.map(({ timeSec }) => timeSec)))]
    .filter((sec) => sec >= one[0].timeSec && sec <= one[one.length - 1].timeSec)
    .sort((a, b) => a - b)
  const heard = curve === 'exponential' ? Math.log : (value: number): number => value
  const widest = times.reduce((most, sec) => {
    return Math.max(most, Math.abs(heard(valueIn(other, sec)) - heard(valueIn(one, sec))))
  }, 0)
  if (widest === 0) return [...one]
  const at = (sec: number): Breakpoint => {
    const share = 0.5 + (valueIn(wave, sec) - 0.5) * valueIn(grown, sec)
    return {
      timeSec: sec,
      value: along(valueIn(one, sec), valueIn(other, sec), share, curve),
      curve,
    }
  }
  const points = [at(times[0])]
  /** Goes on from the last point to another, by way of their middle where the way there is not straight. */
  const go = (to: Breakpoint): void => {
    const from = points[points.length - 1]
    const [start, end] = [heard(from.value), heard(to.value)]
    const secAt = (gone: number): number => from.timeSec + (to.timeSec - from.timeSec) * gone
    // Where the wave, its two ends and its width all go somewhere, it can be off beside its middle alone.
    const isBent = [0.5, 0.25, 0.75].some((gone) => {
      const off = heard(at(secAt(gone)).value) - start - (end - start) * gone
      return Math.abs(off) > CROSSED * widest
    })
    if (isBent) {
      go(at(secAt(0.5)))
      go(to)
    } else points.push(to)
  }
  for (const sec of times.slice(1)) go(at(sec))
  return points
}
