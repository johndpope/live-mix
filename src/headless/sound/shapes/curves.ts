// How long a stretch of sound is, and how a thing moves while it lasts. A
// handle written as a list of points becomes a curve once, and whoever makes
// the sound asks the curve where it is every few dozen frames: an ear hears no
// finer steps in how fast a wind blows.
//
// Everything asks for a share of the way, 0 to 1, and not for a time, so a
// move fits a layer however long the layer turns out to be.

import { type Chance } from './noise'

/** A stretch of sound: its rate, its length, and whether its end meets its start. */
export interface Span {
  readonly rate: number
  readonly frames: number
  /** It goes round: what comes after the last frame is the first. */
  readonly round: boolean
}

/** What something is at a share of the way through, 0 to 1. */
export type Over = (share: number) => number

/** An amount that stands still, or one that moves. */
export type Moving = number | Over

/** Where `moving` is at a share of the way. */
export function valueAt(moving: Moving, share: number): number {
  return typeof moving === 'number' ? moving : moving(share)
}

export interface CurveOptions {
  /** The last point is followed by the first. */
  round?: boolean
  /** Equal steps are equal ratios, as they are for a pitch, and not equal amounts. */
  ratio?: boolean
}

/**
 * A curve through evenly spaced points. In a loop the first comes again after
 * the last, whether or not it was written a second time at the end.
 */
export function curve(
  points: number | readonly number[],
  { round = false, ratio = false }: CurveOptions = {},
): Over {
  const written = typeof points === 'number' ? [points] : points
  const closed = round && written.length > 2 && written[0] === written[written.length - 1]
  const list = closed ? written.slice(0, -1) : written
  const last = list.length - 1
  if (last <= 0) return () => list[0]
  return (share) => {
    const place = round
      ? (share - Math.floor(share)) * list.length
      : Math.min(1, Math.max(0, share)) * last
    const before = Math.min(last, Math.floor(place))
    const after = round ? (before + 1) % list.length : Math.min(last, before + 1)
    const along = place - before
    const [from, to] = [list[before], list[after]]
    return ratio ? from * (to / from) ** along : from + (to - from) * along
  }
}

/** How far `x` is on the way from one value to another: 0 up to the first, 1 from the second on. */
export const along = (x: number, from: number, to: number): number =>
  Math.min(1, Math.max(0, (x - from) / (to - from)))

/**
 * A slow wandering between -1 and 1 that swings about `hz` times a second and
 * never twice alike: the weather of a wind, the hand of somebody who pours.
 */
export function wander(chance: Chance, span: Span, hz: number): Over {
  const seconds = span.frames / span.rate
  // Two swings of unlike length on one another: one alone turns at even times.
  const slow = swing(chance, seconds * hz * 2, span.round)
  const quick = swing(chance, seconds * hz * 5.3, span.round)
  return (share) => 0.72 * slow(share) + 0.28 * quick(share)
}

function swing(chance: Chance, knots: number, round: boolean): Over {
  const count = Math.max(round ? 2 : 1, Math.round(knots))
  const heights = new Float64Array(count + 1)
  for (let i = 0; i <= count; i += 1) heights[i] = chance() * 2 - 1
  if (round) heights[count] = heights[0]
  return (share) => {
    const place = Math.min(1, Math.max(0, share)) * count
    const before = Math.min(count - 1, Math.floor(place))
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * (place - before))
    return heights[before] + (heights[before + 1] - heights[before]) * eased
  }
}

/** `hz` as it has to be for a whole number of cycles to fit a loop. A sound that ends is left as it is. */
export function wholeCycles(hz: number, { rate, frames, round }: Span): number {
  if (!round) return hz
  const seconds = frames / rate
  return Math.max(1, Math.round(hz * seconds)) / seconds
}
