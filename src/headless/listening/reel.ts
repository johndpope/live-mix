// Which seconds of a sound a person is asked about, and those seconds as one
// short file. A place has one question, since a yes to two at once says
// nothing of either. It begins a little before what it asks about: what is
// wrong somewhere is heard against what came just before it.

import { type PlanarAudio } from '../../core/render/encode'
import { type Timeline } from '../piece/timeline'
import { type Moment, type ProblemCode, type RemarkCode, type Report } from '../report'
import { barAt, barsOf, beatOfBar, type Stretch } from '../report/moments'
import { rounded } from '../report/say'
import { answeredIn, saidAt, type SaidTo, timesOf } from './answered'
import { sectionsAt } from './claims'
import { besideSounds, excerpt, lineUp } from './line-up'
import { type Claim, questionOf } from './questions'

/** A sound that a reel is cut from: how long it is, and its bars where it has any. */
export interface Source {
  readonly seconds: number
  readonly timeline?: Timeline
}

/** A claim at one of its times, and what a person is asked about it there. */
export interface Ask {
  readonly claim: Claim
  readonly at: Moment
  /** When its turn comes: 0 for the worst time of a claim. */
  readonly turn: number
  readonly question: string
}

/** A stretch in which something is asked about: a claim, at a time that is heard there. */
export interface AskedPlace extends Stretch, Omit<Ask, 'turn'> {}

/** Something that is heard somewhere and is not asked about. */
export interface LeftOut {
  readonly claim: Claim
  /** When it is heard worst. */
  readonly at: Moment
  /** The number of the place that is in the way of one of its own. Absent where it is only the seconds that are full. */
  readonly number?: number
  /** It is heard in that place as well. */
  readonly isHeard?: true
  /** What it can be asked for by. Absent where that would ask about the same as before. */
  readonly name?: string
}

/**
 * Something that is not asked about because the person answered it before: a claim
 * at each of its times, or at one of them. That has no name: the claim is asked
 * about as well, at another time.
 */
export interface Answered extends Pick<LeftOut, 'claim' | 'name'> {
  /** That time, or when all of it is heard worst. Absent for what is true of all of the sound. */
  readonly at?: Moment
  /** The version they said it of. */
  readonly of: string
}

/** What a reel asks about. The first of the places is number 1. */
export interface Choice {
  readonly asked: readonly AskedPlace[]
  readonly left: readonly LeftOut[]
  /** What is true of all of the sound, or of all that a part of it plays. */
  readonly ofAll: readonly Claim[]
  /** What they said no to. Where they answered each time of a claim, it is in none of the others. */
  readonly denied: readonly Answered[]
  /** What they said yes to, or called wrong by its code, and that is there as it was. */
  readonly heard: readonly Answered[]
}

/** What a reel is asked to be. */
export interface Wanted {
  /** How long it is, about. */
  readonly seconds: number
  /** What to ask about, each by one of its names (`namesOf`), at the times that have it. All that is said unless given. */
  readonly only?: readonly string[]
  /**
   * What the person said no to before, and what they said yes to that is there as it
   * was. That is not asked about, and another place like one that they said no to
   * comes once there is nothing else left to ask.
   */
  readonly saidTo?: SaidTo
}

/** Which of the times of what a report says are asked about. */
type Asking = Pick<Wanted, 'only' | 'saidTo'>

/** How many places there are at the most and how long each is, in seconds. */
export interface Size {
  readonly count: number
  readonly length: number
  /** How long one is where the sound ends before that. */
  readonly least: number
}

/** Just before a beat of a piece, where a place begins well. */
interface Beginning {
  readonly sec: number
  readonly isBar: boolean
}

/** A sound that is over by then is heard whole, and no reel is cut from it. */
export const SHORT_SEC = 10
/** How long a place lasts, in seconds. In less nobody knows what they heard, and in more not which of it is meant. */
const SHORTEST = 3
const LONGEST = 5
/**
 * How much is heard before what is asked about, in seconds: about so much, so
 * much at the least, and so much at the most. The last beat of a bar of two
 * seconds comes one and a half after its line, and a place begins up to a
 * tenth before that.
 */
const LEAD_SEC = 1
const LEAST_LEAD_SEC = 0.3
const MOST_LEAD_SEC = 1.6
/** How much of what is asked about has to be heard, in seconds, where it lasts as long as that. */
const ENOUGH_SEC = 2
/** A place begins this long before a beat at the least, so that it is let in before anything is struck. */
const LET_IN_SEC = 0.02
/** Everything is cut on whole tenths of a second, but for the end of a sound: a place that comes this near to it goes on to it. */
const TENTH = 0.1
/** What a sum of tenths can be off by. */
const OFF = 1e-6

/** What is said of all that plays from there on, so that nothing else comes before it. */
const FROM_THERE: readonly (ProblemCode | RemarkCode)[] = ['same_again']

export const downToATenth = (seconds: number): number => Math.floor(seconds * 10 + OFF) / 10

/** The most places of a length that so many seconds have room for. */
export function mostPlaces(seconds: number, length = SHORTEST): number {
  let count = 1
  while ((count + 1) * length + besideSounds(count + 1) < seconds + OFF) count += 1
  return count
}

/** Every length a place can have, the longest first. */
const LENGTHS: readonly number[] = Array.from(
  { length: Math.round((LONGEST - SHORTEST) / TENTH) + 1 },
  (_, n) => rounded(LONGEST - n * TENTH),
)

/**
 * The sizes that a reel of so many seconds can have, the best first: the one at
 * which most things are asked about, then the one with most of their times, and
 * then the one with the longest places. `own` of the places, those of a blind
 * one, are there whatever is asked, and then all are as long as each other.
 */
export function sizesFor(
  asks: readonly Ask[],
  source: Source,
  seconds: number,
  own = 0,
): readonly Size[] {
  // Where so few seconds have no room for its own at any length, those are as short as they can be.
  const long = LENGTHS.filter((length) => mostPlaces(seconds, length) >= own)
  return (long.length > 0 ? long : [SHORTEST])
    .map((length) => {
      const size = { length, least: own > 0 ? length : SHORTEST }
      const count = Math.max(0, mostPlaces(seconds, length) - own)
      const places = placesFor(asks, source, { ...size, count })
      const things = new Set(places.map(({ claim }) => claim)).size
      return { ...size, count: own + places.length, things }
    })
    .sort((a, b) => b.things - a.things || b.count - a.count)
}

/** Every claim at each of its times that is asked for, but for those that the person answered. One that is true of all of a sound has none. */
export function asksOf(
  claims: readonly Claim[],
  report: Report,
  { only, saidTo }: Asking = {},
): Ask[] {
  const most = Math.max(0, ...claims.map(({ at = [] }) => at.length))
  return claims.flatMap((claim) =>
    (claim.at ?? []).filter(isWantedAt(claim, only)).flatMap((at, time) => {
      const question = questionOf(claim, at, report)
      const said = saidTo?.(claim, at)
      return question === undefined || said?.isHere
        ? []
        : [{ claim, at, turn: said ? most + time : time, question }]
    }),
  )
}

/** What is true of all of a sound, and is asked about at no time of it. */
export const ofAllIn = (claims: readonly Claim[], report: Report): Claim[] =>
  claims.filter((claim) => asksOf([claim], report).length === 0)

/** The parts a claim is about, and the sections. Of a part that is covered and what covers it only the first is meant. */
export function meantBy(claim: Claim): {
  readonly parts: readonly string[]
  readonly sections: readonly string[]
} {
  const { code, parts = [], at = [] } = claim
  const named = 'sections' in claim ? (claim.sections ?? []) : []
  return {
    parts: code === 'hidden_part' ? parts.slice(0, 1) : parts,
    sections: [...new Set([...named, ...sectionsAt(at)])],
  }
}

/**
 * What a claim can be asked for by at one of its times, the shortest first: its
 * code alone, and that with a part after it, with the section, or with both.
 * Without a time it is each section that the report names.
 */
export function namesAt(claim: Claim, at?: Moment): string[] {
  const { code } = claim
  const { parts, sections: all } = meantBy(claim)
  const sections = at ? all.filter((section) => section === at.section) : all
  return [
    code,
    ...parts.map((part) => `${code} ${part}`),
    ...sections.map((section) => `${code} ${section}`),
    ...parts.flatMap((part) => sections.map((section) => `${code} ${part} ${section}`)),
  ]
}

/** The same at any of its times. In a section that a report names and has no time of there is nothing to ask. */
export const namesOf = (claim: Claim): string[] => [
  ...new Set(timesOf(claim).flatMap((at) => namesAt(claim, at))),
]

/** The shortest name of a claim that none of some others has, by the first of these times that has one. Undefined where they have all of its names. */
export function nameBeside(
  claim: Claim,
  others: readonly Claim[],
  times = timesOf(claim),
): string | undefined {
  const theirs = new Set(others.flatMap(namesOf))
  return times.flatMap((at) => namesAt(claim, at)).find((name) => !theirs.has(name))
}

/** Whether a claim is asked for at one of its times. The name of a section is that of what is in there alone. */
const isWantedAt =
  (claim: Claim, only: readonly string[] | undefined) =>
  (at: Moment | undefined): boolean =>
    only === undefined || namesAt(claim, at).some((name) => only.includes(name))

/** Whether it is among those that are asked for: any is, where none are named. */
export const isWanted =
  (only: readonly string[] | undefined) =>
  (claim: Claim): boolean =>
    timesOf(claim).some(isWantedAt(claim, only))

/** All that a report says, and what came near to that. */
export const claimsIn = ({ problems, remarks, close = [] }: Report): readonly Claim[] => [
  ...problems,
  ...remarks,
  ...close,
]

/**
 * What they answered before, as far as it counts. Where a call names something and
 * they answered each time that has the name, it is asked about all the same.
 */
export function saidToThat(report: Report, { only, saidTo }: Asking): SaidTo | undefined {
  if (!only || !saidTo) return saidTo
  const left = claimsIn(report).flatMap((claim) =>
    timesOf(claim)
      .filter((at) => !saidTo(claim, at)?.isHere)
      .flatMap((at) => namesAt(claim, at)),
  )
  const again = only.filter((name) => !left.includes(name))
  return (claim, at) =>
    namesAt(claim, at).some((name) => again.includes(name)) ? undefined : saidTo(claim, at)
}

/**
 * What to ask a person about a sound, by what its report says: the worst time
 * of each problem, then of each remark, then of what came near, and then their
 * second times, for as long as the seconds last. Where there is less to ask
 * about the places are longer.
 */
export function choose(report: Report, source: Source, wanted: Wanted): Choice {
  const { seconds, only } = wanted
  const saidTo = saidToThat(report, wanted)
  const all = claimsIn(report)
  const open = all.filter((claim) => !saidTo || answeredIn(claim, saidTo) === undefined)
  const said = all.filter(isWanted(only))
  const closed = said.filter((claim) => !open.includes(claim))
  const asks = asksOf(said, report, { only, saidTo })
  const [size] = sizesFor(asks, source, seconds)
  const asked = placesFor(asks, source, size)
  const cutsOf = cutsIn(source, size)
  const isFree = (cut: Stretch): boolean => !asked.some((place) => overlaps(cut, place))
  const left = said.flatMap((claim): LeftOut[] => {
    const its = asks.filter((ask) => ask.claim === claim)
    if (its.length === 0 || asked.some((place) => place.claim === claim)) return []
    const [worst] = its
    const others = [...asked.map((place) => place.claim), ...closed]
    const times = its.map(({ at }) => at)
    const name = nameBeside(claim, others, times)
    const out = { claim, at: worst.at, ...(name !== undefined && { name }) }
    const heardIn = asked.findIndex((place) => isHeardIn(worst.at, place))
    if (heardIn >= 0) return [{ ...out, number: heardIn + 1, isHeard: true }]
    // Where it is only the seconds that are full, there is room for it once less is asked for.
    if (its.flatMap(cutsOf).some(isFree)) return [{ name: namesAt(claim, worst.at).at(-1), ...out }]
    const [first] = cutsOf(worst)
    return [{ ...out, number: asked.findIndex((place) => overlaps(first, place)) + 1 }]
  })
  const answered = (isYes: boolean): readonly Answered[] =>
    said.flatMap((claim) => {
      const all = saidTo
        ? saidAt(claim, saidTo).filter(({ at }) => isWantedAt(claim, only)(at))
        : []
      const its = all.filter((each) => Boolean(each.isYes) === isYes)
      if (open.includes(claim)) return its.map(({ at, of }) => ({ claim, at, of }))
      const times = its.map(({ at }) => at)
      const [at = claim.at?.[0]] = times
      return its.slice(0, 1).map(({ of }) => ({
        ...{ claim, at, of, name: nameBeside(claim, open, times) },
      }))
    })
  return {
    ...{ asked, left, denied: answered(false), heard: answered(true) },
    ofAll: ofAllIn(said, report).filter((claim) => open.includes(claim)),
  }
}

/** The places of a size in which something is asked about, none of which has anything of another or of what is `taken`. */
export function placesFor(
  asks: readonly Ask[],
  source: Source,
  size: Size,
  taken: readonly Stretch[] = [],
): AskedPlace[] {
  const cutsOf = cutsIn(source, size)
  const places: AskedPlace[] = []
  const turns = [...new Set(asks.map(({ turn }) => turn))].sort((a, b) => a - b)
  for (const turn of turns) {
    const before = new Set(places.map(({ claim }) => claim))
    const inTurn = asks.filter((ask) => ask.turn === turn)
    // What lay where another was asked about comes before what is asked about again.
    for (const ask of [
      ...inTurn.filter(({ claim }) => !before.has(claim)),
      ...inTurn.filter(({ claim }) => before.has(claim)),
    ]) {
      if (places.length === size.count) return places
      const cut = cutsOf(ask).find(
        (each) => ![...taken, ...places].some((other) => overlaps(each, other)),
      )
      const { claim, at, question } = ask
      if (cut) places.push({ ...cut, claim, at, question })
    }
  }
  return places
}

/** Just before each beat of a piece: a place that begins there has a beat for an ear to stand on. */
export const beginningsIn = ({ timeline }: Source): Beginning[] =>
  timeline === undefined
    ? []
    : barsOf(timeline).flatMap((bar) => {
        const line = beatOfBar(bar)
        return Array.from({ length: Math.ceil(bar.place.section.beatsPerBar) }, (_, beat) => ({
          sec: downToATenth(timeline.secondsAt(line + beat) - LET_IN_SEC),
          isBar: beat === 0,
        }))
      })

/** Every stretch of a sound that can be cut out to ask about something, the best first. */
function cutsIn(source: Source, { length, least }: Omit<Size, 'count'>): (ask: Ask) => Stretch[] {
  const beginnings = beginningsIn(source)
  return (ask) =>
    startsFor(ask, length, beginnings).map((start) => cutFrom(start, length, source, least))
}

/** Where a place of this length can begin that asks about something, the best first: with a bar, with a beat, and where neither is near without one. */
function startsFor(
  { claim: { code }, at: { seconds, lasts = 0 } }: Ask,
  length: number,
  beginnings: readonly Beginning[],
): number[] {
  if (FROM_THERE.includes(code)) {
    return [beginnings.filter(({ sec }) => sec < seconds).at(-1)?.sec ?? seconds - TENTH]
  }
  const most = Math.min(MOST_LEAD_SEC, length - Math.min(ENOUGH_SEC, lasts))
  const near = beginnings
    .filter(({ sec }) => seconds - sec > LEAST_LEAD_SEC - OFF && seconds - sec < most + OFF)
    .sort((a, b) => Math.abs(seconds - a.sec - LEAD_SEC) - Math.abs(seconds - b.sec - LEAD_SEC))
  return [
    ...near.filter(({ isBar }) => isBar).map(({ sec }) => sec),
    ...near.filter(({ isBar }) => !isBar).map(({ sec }) => sec),
    ...[seconds - LEAD_SEC, seconds - LEAST_LEAD_SEC],
  ]
}

/** A stretch of a sound from there on. Where the sound ends sooner it is shorter, but for `least`: there it begins sooner. */
export function cutFrom(
  start: number,
  length: number,
  { seconds }: Pick<Source, 'seconds'>,
  least = length,
): Stretch {
  const startSec = rounded(Math.max(0, Math.min(start, downToATenth(seconds - least))))
  const ends = rounded(startSec + length)
  return { startSec, endSec: ends > seconds - TENTH ? seconds : ends }
}

/** A place as a time of its sound. It is of the bar that it begins just before. */
export const momentIn = ({ startSec, endSec }: Stretch, { timeline }: Source): Moment => ({
  ...heardFrom({ startSec, endSec }),
  ...(timeline && barAt(startSec + LET_IN_SEC + TENTH, timeline)),
})

/** The seconds of a sound that are heard in a place. */
export const heardFrom = ({ startSec, endSec }: Stretch): Pick<Moment, 'seconds' | 'lasts'> => ({
  ...{ seconds: startSec, lasts: rounded(endSec - startSec) },
})

export const overlaps = (one: Stretch, other: Stretch): boolean =>
  one.startSec < other.endSec && other.startSec < one.endSec

/** Whether a second of a moment is heard in a place, or all of it where it is shorter. */
const isHeardIn = ({ seconds, lasts = 0 }: Moment, { startSec, endSec }: Stretch): boolean =>
  Math.min(endSec, seconds + lasts) - Math.max(startSec, seconds) > Math.min(1, lasts) - OFF

/** Some stretches of a sound as one file, each after as many ticks as its number. Each is heard as it is in the sound. */
export const cutOut = (audio: PlanarAudio, cuts: readonly Stretch[]): PlanarAudio =>
  lineUp(cuts.map(({ startSec, endSec }) => excerpt(audio, startSec, endSec))).audio
