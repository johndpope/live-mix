// When a thing that is said of a sound is heard in it. Whatever finds
// something names every stretch in which it holds. A report keeps the worst
// of them, so that a person can go there and hear it.

import { HOP_SEC } from '../piece/series'
import { LOOSEST_SEC } from '../piece/strikes'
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
  /** The beat of the piece, for what is struck on one. */
  readonly beat?: number
  /** The parts that are meant there, where it is not all of those that are named. */
  readonly parts?: readonly string[]
  /** The notes that are wrong there, and the chord that one by itself is heard over. */
  readonly notes?: readonly string[]
  readonly over?: string
}

/** A stretch with the bar it is in, where that is known. */
export interface InBar extends Spot, Partial<Pick<Bar, 'number' | 'place'>> {}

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

/** Which bar of its section a bar of a piece is, from 0. */
export const inItsSection = ({ number, place }: Pick<Bar, 'number' | 'place'>): number =>
  number - place.bar

/** The beat of the piece that a bar of it begins on. */
export const beatOfBar = (bar: Pick<Bar, 'number' | 'place'>): number =>
  bar.place.beat + inItsSection(bar) * bar.place.section.beatsPerBar

/** How many times of one claim a report keeps. */
export const KEPT = 3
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

/**
 * What runs into the next, or is in the bar before it, in the same section, as
 * one stretch: as heavy as the heaviest of it, since that is where it is worst.
 */
export function joined(units: readonly InBar[]): Spot[] {
  const runs: InBar[] = []
  for (const unit of units) {
    const last = runs.at(-1)
    if (!last || last.place !== unit.place || !goesOnIn(last, unit)) {
      runs.push(unit)
      continue
    }
    const endSec = Math.max(last.endSec, unit.endSec)
    const weight = Math.max(last.weight, unit.weight)
    runs[runs.length - 1] = { ...last, number: unit.number, endSec, weight }
  }
  return runs.map(({ startSec, endSec, weight, beat }) => ({
    ...{ startSec, endSec, weight },
    ...(beat === undefined ? {} : { beat }),
  }))
}

const goesOnIn = ({ endSec, number }: InBar, next: InBar): boolean =>
  next.startSec <= endSec + AFTER_SEC || (number !== undefined && next.number === number + 1)

/** When something is heard that is struck, and the beat of the piece that it is struck on. */
interface Struck extends Pick<Stretch, 'startSec'> {
  readonly beat: number
}

/**
 * On which beat of a piece something is struck at a second: to a quarter of
 * one, in the bar that is played then. What comes no longer before a bar than
 * the loosest part strays was struck for that one, and is heard with it. (A
 * hand that performs holds notes back, and is never ahead of what is written.)
 */
export function strikesOn(startSec: number, timeline: Timeline): Struck {
  const beat = timeline.beatAt(startSec)
  const [now, soon] = [beat, timeline.beatAt(startSec + LOOSEST_SEC)].map((at) =>
    timeline.barAt(at),
  )
  // Where that is less far into its bar a bar line lies between the two, be it that of the next round.
  const next = soon.beat < now.beat ? barNumbered(soon.bar, timeline) : undefined
  if (next) return { startSec: timeline.secondsAt(next.beat), beat: next.beat }
  const bar = barNumbered(now.bar, timeline)
  if (!bar) return { startSec, beat }
  // From where the bar begins. A sum that starts from the second can come out a hair before the piece does.
  const quarters = Math.min(Math.round((now.beat - 1) * 4), Math.ceil(bar.beats * 4) - 1)
  return { startSec, beat: bar.beat + quarters / 4 }
}

/** The beat of a piece that a bar of it begins on, and how many it has. None for a pickup, and for what rings on after the last. */
function barNumbered(
  number: number,
  { places }: Timeline,
): { readonly beat: number; readonly beats: number } | undefined {
  const place = places.find(({ bar, section }) => number >= bar && number < bar + section.bars)
  if (!place) return undefined
  return { beat: beatOfBar({ number, place }), beats: place.section.beatsPerBar }
}

/**
 * The worst times of a claim, no two in one bar: the worst of all, then the worst
 * of each other section, since nobody who hears the one has heard the next, and
 * then what is left. Without a timeline a sound has no bars and no sections.
 */
export function worstOf(where: readonly Spot[], timeline?: Timeline): Moment[] {
  const all = [...where]
    .sort((a, b) => b.weight - a.weight || a.startSec - b.startSec)
    .map((spot) => momentOf(spot, timeline))
  const sections = all.map(({ section }) => section)
  const firsts = all.filter(
    ({ section }, index) =>
      index === 0 || (section !== undefined && sections.indexOf(section) === index),
  )
  const times: Moment[] = []
  for (const moment of [...firsts, ...all]) {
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
function momentOf(
  { startSec, endSec, beat, parts, notes, over }: Spot,
  timeline: Timeline | undefined,
): Moment {
  const inside = [Math.ceil(startSec * 10 - OFF), Math.floor(endSec * 10 + OFF)]
  // Nothing begins where it ends: the last samples of a sound are in the last of its tenths.
  const begins = Math.min(Math.floor(startSec * 10 + OFF), Math.ceil(endSec * 10 - OFF) - 1)
  const [first, last] = inside[1] > inside[0] ? inside : [begins, begins + 1]
  return {
    ...{ seconds: rounded(first / 10), lasts: rounded((last - first) / 10) },
    ...(timeline ? barAt(startSec + AFTER_SEC, timeline, beat) : {}),
    ...(parts && { parts }),
    ...(notes && { notes }),
    ...(over !== undefined && { over }),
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

/**
 * What is said of a sound of so many seconds, with what of its times lies in
 * them. A piece ends with its last sound, and its last section can go on after
 * that.
 */
export const heardIn = <Its>({ its, where }: Found<Its>, seconds: number): Found<Its> => ({
  its,
  where: where
    .filter(({ startSec }) => startSec < seconds)
    .map((spot) => ({ ...spot, endSec: Math.min(spot.endSec, seconds) })),
})

/** What is said, with its worst times where it has any. */
export function withTimes<Its extends Problem | Remark | Close>(
  { its, where }: Found<Its>,
  timeline?: Timeline,
): Its {
  return where.length === 0 ? its : { ...its, at: worstOf(where, timeline) }
}

/**
 * The same of a remark or of what is wrong with a part, with every section that it
 * is heard in, one after another: there can be more of those than it has times. What
 * comes too often is said of a section, and of no other thing in there.
 */
export function withSections<Its extends Problem | Remark>(
  found: Found<Its>,
  timeline?: Timeline,
): Its {
  const its = withTimes(found, timeline)
  if (its.sections || its.code === 'same_again') return its
  const sections = [...found.where]
    .sort((a, b) => a.startSec - b.startSec)
    .flatMap((spot) => momentOf(spot, timeline).section ?? [])
  return sections.length === 0 ? its : { ...its, sections: [...new Set(sections)] }
}

/** A time as it is told: `0:43 (bar 17)`, or `3.4 s` in a short sound that has no bars. */
export function timeSaid({ seconds, bar }: Moment): string {
  if (bar !== undefined) return `${clock(seconds)} (bar ${bar})`
  // A whole second is no place in a short sound.
  return rounded(seconds) < 60 ? `${seconds.toFixed(1)} s` : clock(seconds)
}

/** The section and the bar that a time is in, as far as it has them. */
const whereIn = ({ section, bar }: Moment): string[] => [
  ...(section === undefined ? [] : [section]),
  ...(bar === undefined ? [] : [`bar ${bar}`]),
]

/**
 * When something that is said of a sound is so, with the section it is in: `0:43 (B,
 * bar 17)`. On another day that is found sooner than a second is. An end is found by
 * its time alone.
 */
export const placeAt = (at: Moment, code?: string): string =>
  at.section === undefined || isOfItsEnd(code)
    ? timeOf(code, at)
    : `${clock(at.seconds)} (${whereIn(at).join(', ')})`

/** The same as it stands within brackets: `0:43, B, bar 17`. */
export function placeWithin(at: Moment, code?: string): string {
  const where = isOfItsEnd(code) ? [] : whereIn(at)
  return where.length === 0 ? timeOf(code, at) : [clock(at.seconds), ...where].join(', ')
}

/** What is said of the end of a sound. */
const OF_ITS_END: readonly (Problem['code'] | Remark['code'])[] = ['cut_ending', 'sudden_end']

export const isOfItsEnd = (code?: string): boolean => OF_ITS_END.some((its) => its === code)

/**
 * When something that is said of a sound is so. What is wrong with its end is
 * so at its end, however long one listens for that. A time has the bar that it
 * begins in, which is not the one that the end is in.
 */
export function timeOf(code: string | undefined, at: Moment): string {
  if (!isOfItsEnd(code)) return timeSaid(at)
  const seconds = at.seconds + (at.lasts ?? 0)
  return at.bar === undefined ? timeSaid({ seconds }) : clock(seconds)
}

/** When a problem is heard worst, to be said after it. Nothing where it has no time. */
export const whenSaid = ({ code, at = [] }: Pick<Problem, 'code' | 'at'>): string =>
  at.length === 0 ? '' : `, ${at.length > 1 ? 'worst ' : ''}at ${timeOf(code, at[0])}`
