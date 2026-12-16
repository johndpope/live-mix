// Which seconds of a sound a person is asked about, and those seconds as one
// short file. A place has one question, since a yes to two at once says
// nothing of either. It begins a little before what it asks about: what is
// wrong somewhere is heard against what came just before it.

import { type PlanarAudio } from '../../core/render/encode'
import { type Timeline } from '../piece/timeline'
import { type Moment, type ProblemCode, type RemarkCode, type Report } from '../report'
import { barAt, barsOf, type Stretch } from '../report/moments'
import { rounded } from '../report/say'
import { besideSounds, excerpt, lineUp } from './line-up'
import { type Claim, questionOf } from './questions'

/** A sound that a reel is cut from: how long it is, and its bars where it has any. */
export interface Source {
  readonly seconds: number
  readonly timeline?: Timeline
}

/** A stretch of it, with where that is in it. */
export interface Cut extends Stretch {
  readonly at: Moment
}

/** A claim at one of its times, and what a person is asked about it there. */
export interface Ask {
  readonly claim: Claim
  readonly at: Moment
  /** Which of its times that is: 0 for the worst. */
  readonly turn: number
  readonly question: string
}

/** A stretch in which something is asked about. */
export interface AskedPlace extends Cut, Pick<Ask, 'claim' | 'question'> {}

/** Something that is heard somewhere and is not asked about. */
export interface LeftOut {
  readonly claim: Claim
  /** When it is heard worst. */
  readonly at: Moment
  /** The number of the place in which it is heard as well. Absent where there was no room for it. */
  readonly number?: number
}

/** What a reel asks about. The first of the places is number 1. */
export interface Choice {
  readonly asked: readonly AskedPlace[]
  readonly left: readonly LeftOut[]
  /** What is true of all of the sound, and is heard in every place. */
  readonly ofAll: readonly Claim[]
}

/** How long a place lasts, in seconds. In less nobody knows what they heard, and in more not which of it is meant. */
const SHORTEST = 3
const LONGEST = 5
/** How much is heard before what is asked about: this at the least, this where nothing begins near it, and this where there is no room for either. */
const LEAD_SEC = 0.3
const USUAL_LEAD_SEC = 1
const SHORT_LEAD_SEC = 0.1
/** How much of it is heard: all of it, but no more than this has to be, and no less than this with what comes after it. */
const ENOUGH_SEC = 2
const LEAST_SEC = 1
/** A place on a bar line begins this long before it at the least, so that it is let in before anything is struck. */
const LET_IN_SEC = 0.02
/** Everything is cut on whole tenths of a second, but for the end of a sound: a place that comes this near to it goes on to it. */
const TENTH = 0.1
/** What a sum of tenths can be off by. */
const OFF = 1e-6

/** What is only heard as a silence after a sound, so that some of that has to come before it. */
const AFTER_SOUND: readonly (ProblemCode | RemarkCode)[] = ['empty_section', 'silence_inside']
/** What is said of all that plays from there on, so that nothing else comes before it. */
const FROM_THERE: readonly (ProblemCode | RemarkCode)[] = ['same_again']

export const downToATenth = (seconds: number): number => Math.floor(seconds * 10 + OFF) / 10

/** The most places that so many seconds have room for. */
export function mostPlaces(seconds: number): number {
  let count = 1
  while ((count + 1) * SHORTEST + besideSounds(count + 1) <= seconds) count += 1
  return count
}

/** How long each of so many places lasts, for the whole to last about so many seconds. */
const lengthOf = (count: number, seconds: number): number =>
  Math.min(LONGEST, Math.max(SHORTEST, downToATenth((seconds - besideSounds(count)) / count)))

/**
 * How many places there are in so many seconds, and how long each is: fewer
 * and longer ones where there is less to ask about. `own` of them are there
 * whatever is asked.
 */
export function sizeFor(
  asks: readonly Ask[],
  source: Source,
  seconds: number,
  own = 0,
): { readonly count: number; readonly length: number } {
  let count = Math.max(own, mostPlaces(seconds))
  const isFull = (): boolean => {
    const asked = placesFor(asks, source, { count: count - own, length: lengthOf(count, seconds) })
    return asked.length === count - own
  }
  while (!isFull()) count -= 1
  return { count, length: lengthOf(count, seconds) }
}

/** Every claim at each of its times. One that is true of all of a sound has none. */
export const asksOf = (claims: readonly Claim[], report: Report): Ask[] =>
  claims.flatMap((claim) =>
    (claim.at ?? []).flatMap((at, turn) => {
      const question = questionOf(claim, at, report)
      return question === undefined ? [] : [{ claim, at, turn, question }]
    }),
  )

/** What is true of all of a sound, and is asked about at no time of it. */
export const ofAllIn = (claims: readonly Claim[], report: Report): Claim[] =>
  claims.filter((claim) => asksOf([claim], report).length === 0)

/** Whether a claim is among those that are asked for: any is, where no codes are named. */
export const isWanted =
  (only: readonly string[] | undefined) =>
  ({ code }: Claim): boolean =>
    only === undefined || only.includes(code)

/**
 * What to ask a person about a sound, by what its report says: the worst time
 * of each problem, then of each remark, then of what came near, and then their
 * second times, for as long as the seconds last. Where there is less to ask
 * about the places are longer.
 */
export function choose(
  report: Report,
  source: Source,
  { seconds, only }: { readonly seconds: number; readonly only?: readonly string[] },
): Choice {
  const said: readonly Claim[] = [
    ...report.problems,
    ...report.remarks,
    ...(report.close ?? []),
  ].filter(isWanted(only))
  const asks = asksOf(said, report)
  const asked = placesFor(asks, source, sizeFor(asks, source, seconds))
  return {
    asked,
    left: asks
      .filter(({ claim, turn }) => turn === 0 && !asked.some((place) => place.claim === claim))
      .map(({ claim, at }) => {
        const index = asked.findIndex((place) => isHeardIn(at, place))
        return { claim, at, ...(index >= 0 && { number: index + 1 }) }
      }),
    ofAll: ofAllIn(said, report),
  }
}

/** So many places at the most, each this long, none of which has anything of another or of what is `taken`. */
export function placesFor(
  asks: readonly Ask[],
  source: Source,
  {
    count,
    length,
    taken = [],
  }: { readonly count: number; readonly length: number; readonly taken?: readonly Stretch[] },
): AskedPlace[] {
  const beginnings = beginningsIn(source, length)
  const places: AskedPlace[] = []
  for (let turn = 0; asks.some((ask) => ask.turn === turn); turn += 1) {
    const before = new Set(places.map(({ claim }) => claim))
    const inTurn = asks.filter((ask) => ask.turn === turn)
    // What lay where another was asked about comes before what is asked about again.
    for (const ask of [
      ...inTurn.filter(({ claim }) => !before.has(claim)),
      ...inTurn.filter(({ claim }) => before.has(claim)),
    ]) {
      if (places.length === count) return places
      const cut = startsFor(ask, length, beginnings)
        .map((start) => cutFrom(start, length, source))
        .find((each) => ![...taken, ...places].some((other) => overlaps(each, other)))
      if (cut) places.push({ ...cut, claim: ask.claim, question: ask.question })
    }
  }
  return places
}

/**
 * Where a place of this length can begin with a beat for an ear to stand on:
 * just before each bar, and before each beat of a bar that is longer than the place.
 */
export function beginningsIn({ timeline }: Source, length: number): number[] {
  if (!timeline) return []
  const lines = barsOf(timeline).flatMap(({ startSec, endSec, number, place }) => {
    if (endSec - startSec <= length) return [startSec]
    const { beatsPerBar } = place.section
    const beat = place.beat + (number - place.bar) * beatsPerBar
    return Array.from({ length: Math.ceil(beatsPerBar) }, (_, n) => timeline.secondsAt(beat + n))
  })
  return lines.map((sec) => downToATenth(sec - LET_IN_SEC))
}

/** Where a place of this length can begin that asks about something, the best first. */
function startsFor(
  { claim: { code }, at: { seconds, lasts = 0 } }: Ask,
  length: number,
  beginnings: readonly number[],
): number[] {
  const needed = Math.min(ENOUGH_SEC, Math.max(LEAST_SEC, lasts))
  const near = beginnings.filter(
    (start) => start <= seconds && start + length > seconds + needed - OFF,
  )
  const isBefore = (start: number): boolean => seconds - start > LEAD_SEC - OFF
  // The beat before, the beat that is meant, and where neither will do without one.
  const starts = [
    ...near.filter(isBefore).slice(-1),
    ...near.slice(-1),
    seconds - USUAL_LEAD_SEC,
    seconds - SHORT_LEAD_SEC,
  ]
  if (AFTER_SOUND.includes(code)) return starts.filter(isBefore)
  return FROM_THERE.includes(code) ? starts.filter((start) => !isBefore(start)) : starts
}

/** A stretch of a sound from there on, or as near to there as it has room for. */
export function cutFrom(start: number, length: number, { seconds, timeline }: Source): Cut {
  const startSec = rounded(Math.max(0, Math.min(start, downToATenth(seconds - length))))
  const ends = rounded(startSec + length)
  const endSec = ends > seconds - TENTH ? seconds : ends
  return {
    ...{ startSec, endSec },
    at: {
      ...{ seconds: startSec, lasts: rounded(endSec - startSec) },
      // It is of the bar that it begins just before.
      ...(timeline && barAt(startSec + LET_IN_SEC + TENTH, timeline)),
    },
  }
}

export const overlaps = (one: Stretch, other: Stretch): boolean =>
  one.startSec < other.endSec && other.startSec < one.endSec

/** Whether a second of a moment is heard in a place, or all of it where it is shorter. */
const isHeardIn = ({ seconds, lasts = 0 }: Moment, { startSec, endSec }: Stretch): boolean =>
  seconds >= startSec && seconds + Math.min(1, lasts) < endSec + OFF

/** Some stretches of a sound as one file, each after as many ticks as its number. Each is heard as it is in the sound. */
export const cutOut = (audio: PlanarAudio, cuts: readonly Stretch[]): PlanarAudio =>
  lineUp(cuts.map(({ startSec, endSec }) => excerpt(audio, startSec, endSec))).audio
