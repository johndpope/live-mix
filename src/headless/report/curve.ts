// A level as something moves it: points of a beat and a level, between which
// it goes in a straight line. A change to it is made in some bars of a section
// alone, and what was written for the others stays.

import { type JsonValue } from '../../core/json'
import { type Move } from '../piece/format'
import { FADES } from './covered'
import { rounded } from './say'

/** Of two points on one beat the last stands, and what comes before them goes to the first. */
export type Curve = readonly Point[]
type Point = readonly [beat: number, db: number]
export type Span = readonly [from: number, to: number]

/** What a level is held to: no lower than something, or no higher. */
export interface Limit {
  readonly db: number
  readonly way: 'least' | 'most'
}

/** A stretch in which a level comes in or dies away, with what it goes through on all of that way, also beside its section. */
export interface Faded {
  readonly span: Span
  readonly levels: readonly number[]
}

/** Points nearer to a line than this lie on it, in dB. */
const ON_THE_LINE = 0.01

/** Where a level is over so many beats, of a section or of the whole piece. Where nothing moves it that is 0 all along. */
export function curveOf(
  { values, beats: stands }: Pick<Move, 'values' | 'beats'> = { values: [0] },
  beats: number,
): Curve {
  const evenly = beats / Math.max(1, values.length - 1)
  return values.map((value, index) => [stands?.[index] ?? index * evenly, value])
}

/**
 * What a curve over the whole piece does in a stretch of it, counted from the
 * start of that. It goes straight in seconds, and a beat is not as long in
 * every section, so where it is at both ends is asked in seconds.
 */
export function stretchOf(
  curve: Curve,
  [from, to]: Span,
  secondsAt: (beat: number) => number,
): Curve {
  const inTime = curve.map(([beat, db]): Point => [secondsAt(beat), db])
  const within = curve.filter(([beat]) => beat > from && beat < to)
  return [
    [0, around(inTime, secondsAt(from))[1]],
    ...within.map(([beat, db]): Point => [beat - from, db]),
    [to - from, around(inTime, secondsAt(to))[0]],
  ]
}

/**
 * A curve that is held to a limit in some stretches of its section, and is as
 * it was beside them. Where it is on its way to the limit it is held until it
 * gets there, or it would fall back after a stretch and come up a second time.
 * In a stretch in which it comes in or dies away it goes on doing that, and is
 * only brought up to the limit.
 */
export function heldTo(
  curve: Curve,
  limit: Limit,
  stretches: readonly Span[],
  beats: number,
  fades: readonly Faded[] = [],
): Curve {
  const { db, way } = limit
  const hold = (value: number): number =>
    way === 'least' ? Math.max(db, value) : Math.min(db, value)
  const held = stretches.map(([from, to]): Span => [
    -reachedFrom(turnedRound(curve), -from, limit),
    reachedFrom(curve, to, limit),
  ])
  const faded = fades.map(({ span, levels }) => ({
    span,
    up: broughtUp([...valuesIn(curve, span), ...levels], db),
  }))
  const spans = [...held, ...fades.map(({ span }) => span)]
  const stops = new Set([0, beats, ...curve.map(([beat]) => beat), ...spans.flat()])
  const inTurn = [...stops].sort((a, b) => a - b)
  return withoutRests(
    inTurn.slice(1).flatMap((to, index): Point[] => {
      const from = inTurn[index]
      const [first, last] = [around(curve, from)[1], around(curve, to)[0]]
      const isIn = (span: Span): boolean => from >= span[0] && to <= span[1]
      const up = faded.find(({ span }) => isIn(span))?.up
      if (up || !held.some(isIn)) {
        return [
          [from, up ? up(first) : first],
          [to, up ? up(last) : last],
        ]
      }
      const crosses = (first - db) * (last - db) < 0
      const at = from + ((db - first) / (last - first)) * (to - from)
      return [[from, hold(first)], ...(crosses ? [[at, db] as const] : []), [to, hold(last)]]
    }),
  )
}

/**
 * What each level becomes of some that come in or die away, once the highest of
 * them is brought up to a limit: the lowest stays, and those between go along.
 */
export function broughtUp(levels: readonly number[], db: number): (level: number) => number {
  const [low, high] = [Math.min(...levels), Math.max(...levels)]
  if (high >= db) return (level) => level
  // It is its group that goes that way, and it stands still itself.
  if (high - low < ON_THE_LINE) return () => db
  return (level) => low + ((level - low) * (db - low)) / (high - low)
}

/**
 * The beat at which a curve comes to a limit, where from some beat on it does
 * nothing but go there. Otherwise that beat, and also where it goes far back on
 * it by itself: what it does from there on is something else.
 */
function reachedFrom(curve: Curve, start: number, { db, way }: Limit): number {
  const missing = (value: number): number => (way === 'least' ? db - value : value - db)
  const [before, after] = around(curve, start).map(missing)
  if (after - before >= FADES) return start
  let [from, left] = [start, after]
  for (const [beat, value] of curve.filter(([at]) => at > start)) {
    if (left <= 0) break
    const then = missing(value)
    if (then >= left) return start
    from += ((beat - from) * Math.min(left, left - then)) / (left - then)
    left = then
  }
  return left <= 0 ? from : start
}

/** A curve from its end to its beginning, at beats that count down. */
const turnedRound = (curve: Curve): Curve => curve.map(([beat, db]): Point => [-beat, db]).reverse()

/** What a curve comes to just before a beat, and what it is from there on. */
function around(curve: Curve, beat: number): readonly [before: number, after: number] {
  const here = curve.filter(([at]) => at === beat)
  if (here.length > 0) return [here[0][1], here[here.length - 1][1]]
  const last = curve.filter(([at]) => at < beat).at(-1)
  const next = curve.find(([at]) => at > beat)
  const value = last && next ? between(last, next, beat) : ((last ?? next)?.[1] ?? 0)
  return [value, value]
}

/** What a curve goes through in a stretch of its section. */
const valuesIn = (curve: Curve, [from, to]: Span): number[] => [
  around(curve, from)[1],
  ...curve.filter(([beat]) => beat > from && beat < to).map(([, db]) => db),
  around(curve, to)[0],
]

const between = ([from, first]: Point, [to, last]: Point, beat: number): number =>
  first + ((last - first) * (beat - from)) / (to - from)

/** The points of a curve but for those that it would go through without them. */
function withoutRests(points: readonly Point[]): Point[] {
  const kept: Point[] = []
  for (const point of points) {
    while (kept.length > 0 && isOnTheWay(kept.at(-2), kept[kept.length - 1], point)) kept.pop()
    kept.push(point)
  }
  return kept
}

function isOnTheWay(before: Point | undefined, point: Point, next: Point): boolean {
  const isSame = (other: Point): boolean =>
    other[0] === point[0] && Math.abs(other[1] - point[1]) < ON_THE_LINE
  if (isSame(next)) return true
  if (!before || before[0] === next[0]) return false
  return Math.abs(between(before, next, point[0]) - point[1]) < ON_THE_LINE
}

/** A curve as a document has it, and one number where it stands still. */
export function writtenAs(curve: Curve): JsonValue {
  const [[, first]] = curve
  if (curve.every(([, db]) => Math.abs(db - first) < ON_THE_LINE)) return rounded(first)
  return curve.map(([beat, db]) => [rounded(beat, 2), rounded(db)])
}
