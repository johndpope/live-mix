// When a thing that is said of a sound is heard in it. Whatever finds
// something names every stretch in which it holds. A report keeps the worst
// of them, so that a person can go there and hear it.

import { HOP_SEC } from '../piece/series'
import { type PlacedSection, type Timeline } from '../piece/timeline'
import { clock, rounded } from './say'
import { type Moment, type Problem, type ProblemCode, type Remark } from './types'

/** Something that came near to being a problem. */
export interface Close {
  readonly code: ProblemCode
  /** What was measured, and from where on it would be a problem. */
  readonly said: string
  readonly at?: readonly Moment[]
  readonly parts?: readonly string[]
}

/** A stretch of a sound, in seconds. */
export interface Stretch {
  readonly startSec: number
  readonly endSec: number
}

/** A stretch in which what is said holds. */
export interface Spot extends Stretch {
  /** How plainly it is heard there, beside the other stretches of the same claim. */
  readonly weight: number
  /** Where in the stretch that is plainest, when it is known. */
  readonly worst?: Stretch
  /** The beat of the piece, for what is struck on one. */
  readonly beat?: number
}

/** What is said of a sound, with every stretch in which it holds: none for what is true of all of it. */
export interface Found<Its> {
  readonly its: Its
  readonly where: readonly Spot[]
}

/** Something that is wrong with a sound, or that came near to it. */
export type Wrong = (Found<Problem> & { readonly near?: undefined }) | NearlyWrong
export type NearlyWrong = Found<Close> & { readonly near: true }

/** All that is said of a sound, with every stretch of it. */
export interface Claims {
  readonly problems: readonly Found<Problem>[]
  readonly remarks: readonly Found<Remark>[]
  readonly close: readonly Found<Close>[]
}

/** A bar of a piece, wherever it is played. */
export interface Bar extends Stretch {
  /** Its number in the piece, from 1. */
  readonly number: number
  readonly place: PlacedSection
}

/** How many times of one claim a report keeps. */
const KEPT = 3
/** Where a sound has no bars, two times of one claim lie this far apart, in seconds: nearer an ear takes them for one. */
const APART_SEC = 2
/** How much of an end is listened to, in seconds. */
const END_SEC = 2
/** Just after a bar begins, in seconds: a bar line belongs to the bar after it, whatever sum it came from. */
const AFTER_SEC = 1e-3
/** What such a sum can be off by, in the tenths of a second that times are told in. */
const OFF = 1e-3

/** Every bar of a piece, one after another. */
export function barsOf(timeline: Timeline): Bar[] {
  return timeline.places.flatMap((place) => {
    const { section, bar, beat } = place
    return Array.from({ length: section.bars }, (_, n) => ({
      ...{ number: bar + n, place },
      startSec: timeline.secondsAt(beat + n * section.beatsPerBar),
      endSec: timeline.secondsAt(beat + (n + 1) * section.beatsPerBar - 1e-6),
    }))
  })
}

/** The section a beat of the piece is in. None for a pickup before the first, and for what rings on after the last. */
export const placeOf = (beat: number, { places }: Timeline): PlacedSection | undefined =>
  places.find((place) => beat >= place.beat && beat < place.beat + place.beats)

/**
 * Those of some units in which a claim holds, by how far each is `over` its
 * limit. Where it only holds for all of them together, the one that comes
 * nearest to it.
 */
export function holding<Unit>(units: readonly Unit[], over: (unit: Unit) => number): Unit[] {
  const holds = units.filter((unit) => over(unit) > 0)
  if (holds.length > 0 || units.length === 0) return holds
  return [units.reduce((one, each) => (over(each) > over(one) ? each : one))]
}

/** A tenth of a second from a peak on, in a sound of so many seconds. */
export const tenthFrom = (atSec: number, seconds: number, weight: number): Spot => ({
  ...{ startSec: atSec, endSec: Math.min(seconds, atSec + HOP_SEC), weight },
})

/** The end of what is heard until this second. */
export const endAt = (sec: number): Spot => ({
  ...{ startSec: Math.max(0, sec - END_SEC), endSec: sec, weight: 1 },
})

/** What touches or runs into the next, in the same section, as one, with where in it the claim holds most. */
export function joined(
  units: readonly (Stretch & { readonly place?: PlacedSection; readonly weight: number })[],
): Spot[] {
  const runs: (Spot & { readonly place?: PlacedSection })[] = []
  for (const { startSec, endSec, place, weight } of units) {
    const last = runs.at(-1)
    if (!last || last.place !== place || startSec > last.endSec + AFTER_SEC) {
      runs.push({ startSec, endSec, place, weight, worst: { startSec, endSec } })
      continue
    }
    const more = weight > last.weight ? { weight, worst: { startSec, endSec } } : {}
    runs[runs.length - 1] = { ...last, endSec: Math.max(last.endSec, endSec), ...more }
  }
  return runs.map(({ startSec, endSec, weight, worst }) => ({ startSec, endSec, weight, worst }))
}

/** The beat of a piece on which something is struck at a second: to a quarter of one, and in the bar that is played then. */
export function strikesOn(sec: number, timeline: Timeline): number {
  const beat = timeline.beatAt(sec)
  const { beatsPerBar } = placeOf(beat, timeline)?.section ?? {}
  if (beatsPerBar === undefined) return beat
  const inBar = timeline.barAt(beat).beat - 1
  return beat - inBar + Math.min(Math.round(inBar * 4), Math.ceil(beatsPerBar * 4) - 1) / 4
}

/** The worst times of a claim, the worst first, no two in one bar. Without a timeline the sound has no bars. */
export function worstOf(where: readonly Spot[], timeline?: Timeline): Moment[] {
  const times: Moment[] = []
  const inTurn = [...where].sort((a, b) => b.weight - a.weight || a.startSec - b.startSec)
  for (const spot of inTurn) {
    const moment = momentOf(spot, timeline)
    if (times.some((other) => isOnePlace(moment, other))) continue
    if (times.push(moment) === KEPT) break
  }
  return times
}

const isOnePlace = (one: Moment, other: Moment): boolean =>
  one.bar === undefined && other.bar === undefined
    ? Math.abs(one.seconds - other.seconds) < APART_SEC
    : one.bar === other.bar

/**
 * A stretch as a report keeps it: in tenths of a second, as everything is
 * measured, and of those the ones that lie inside it. Where none does it is
 * the one it begins in.
 */
function momentOf({ startSec, endSec, worst, beat }: Spot, timeline: Timeline | undefined): Moment {
  const { startSec: from, endSec: to } = worst ?? { startSec, endSec }
  const inside = [Math.ceil(from * 10 - OFF), Math.floor(to * 10 + OFF)]
  // Nothing begins where it ends: the last samples of a sound are in the last of its tenths.
  const begins = Math.min(Math.floor(from * 10 + OFF), Math.ceil(to * 10 - OFF) - 1)
  const [first, last] = inside[1] > inside[0] ? inside : [begins, begins + 1]
  return {
    ...{ seconds: rounded(first / 10), lasts: rounded((last - first) / 10) },
    ...(timeline ? barAt(from + AFTER_SEC, timeline, beat) : {}),
  }
}

/** The section and the bar that are played at a second, or on a beat of the piece when that is known. */
export function barAt(
  sec: number,
  timeline: Timeline,
  beat?: number,
): Pick<Moment, 'section' | 'bar' | 'beat'> {
  const at = beat ?? timeline.beatAt(sec)
  const place = placeOf(at, timeline)
  if (!place) return {}
  const inBar = timeline.barAt(at)
  return {
    ...{ section: place.section.name, bar: inBar.bar },
    ...(beat === undefined ? {} : { beat: rounded(inBar.beat, 2) }),
  }
}

/** What is said, with its worst times where it has any. */
export function withTimes<Its extends Problem | Remark | Close>(
  { its, where }: Found<Its>,
  timeline?: Timeline,
): Its {
  return where.length === 0 ? its : { ...its, at: worstOf(where, timeline) }
}

/** A time as it is told: `0:43 (bar 17)`, or `3.4 s` in a short sound that has no bars. */
export function timeSaid({ seconds, bar }: Moment): string {
  if (bar !== undefined) return `${clock(seconds)} (bar ${bar})`
  // A whole second is no place in a short sound.
  return rounded(seconds) < 60 ? `${seconds.toFixed(1)} s` : clock(seconds)
}

/** When a problem is heard worst, to be said after it. Nothing where it has no time. */
export const whenSaid = (at: readonly Moment[] = []): string =>
  at.length === 0 ? '' : `, ${at.length > 1 ? 'worst ' : ''}at ${timeSaid(at[0])}`
