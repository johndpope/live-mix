// A group and its effects. What a compressor or a tape does depends on how
// loud the sound is that it meets, so a group comes into its effects at one
// loudness, whatever its parts come to and its level says. How much louder
// or softer they then make it would be heard before anything else they do,
// and says nothing of their character. So its parts are put together once as
// the mix has them, where they are the loudest, and go through its effects by
// themselves, as the piece sets those or as they stand wherever their controls
// go. What they change of how loud it is, is taken back in the mix. Of one
// that is slow to follow its control, as some compressors are, more or less is
// heard until it has. What they make of each band stays, and is told to whoever
// asks how well a part of the group is heard.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type PatchDevice } from '../../core/devices/patch'
import { canonicalJson, type JsonValue } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun } from '../jobs'
import { bounceOnTime } from '../render'
import { BANDS, bandsOf } from './bands'
import { scoreOf, type SetGroup, type SetPart, type Window } from './compile'
import { REST_SEC } from './chain'
import { fade } from './ends'
import { MIX, type PieceGroup } from './format'
import { type Course, type Path, valueAt, valueOver } from './lanes'
import { INTO_EFFECTS } from './levels'
import { type PreparedPiece } from './prepare'
import { dbOf, gainOf, hear, HOP_SEC, loudnessOf } from './series'
import { EDGE_SEC, fullest, heardThrough, MOST_DB, sumOf, TRIAL_SEC, TRIED_SEC } from './spaces'
import { type RenderedStretch } from './stretch-job'
import { TAIL_SEC } from './stretches'
import { valueIn } from './waves'
import { type Asked, seedFor } from './work'

/** How long a group plays before what counts of it, so that its effects are at work by then. A piece that loops is taken up as long before its start. */
const LEAD_SEC = TAIL_SEC
/** The most that is rendered of a group for each way its effects stand. */
export const GROUP_TRIAL_SEC = LEAD_SEC + TRIAL_SEC
/**
 * The most ways that are tried of one group. Where one control goes through
 * many places, each way after the first two halves a gap between two others,
 * and this many leave gaps of one size.
 */
const MOST_WAYS = 17
/**
 * Where a control goes further than this from one of its turns to the next, as
 * a share of all the way that it goes, the effects are tried on the way there
 * too, which is cut into so many steps for that. A filter that opens lets most
 * of a tone through at once, and not little by little.
 */
const FAR = 0.3
const STEPS = 4
/**
 * These are written in dB, and the effects that have them hold a gain. Halfway
 * from one value to another it is halfway between two gains, which is nearer to
 * the louder one than the middle of the two in dB is.
 */
const HELD_AS_GAINS = ['gainDb', 'makeupDb']
/**
 * How much more is made up where the effects hold a group back than where they
 * let the most of it through, in dB. That is about what a compressor takes off
 * one. What shuts it further, as a gate or a filter does, is meant to be heard.
 */
const MOST_EVENED = 6
/**
 * A band with less than this of all that goes into the effects does not say how
 * much of it they let through: what comes out there can be what they add to the
 * others.
 */
const A_TRACE = 1e-4

/** A group with what plays in it. */
export interface PlayingGroup {
  readonly group: PieceGroup
  /** Its parts as the mix has them. */
  readonly parts: readonly SetPart[]
  /** How strong they are together in each tenth of a second of the piece, before the level of the group. */
  readonly power: Float64Array
  /** The sound behind a source of theirs. */
  readonly audioOf: (source: string) => PlanarAudio | undefined
}

/** A group that is tried in its effects. */
export interface GroupTrial {
  readonly group: PieceGroup
  /** What brings its parts to its effects, in dB, before its level. */
  readonly into: number
  /** How much of them goes in where they are tried: the sum of its power, and the same in each band. */
  readonly sent: number
  readonly sentIn: Float64Array
  /** How many tenths of a second count of what comes out there. Absent: all of them, with what rings on. */
  readonly counted?: number
  /** What comes out of its effects there, for each way that they stand. */
  readonly ways: readonly Asked[]
  readonly turns: readonly Turn[]
  readonly moments: readonly Turn[]
}

/** From when on the effects of a group stand in one of their ways. They go there from the one before. */
export interface Turn {
  readonly timeSec: number
  readonly way: number
}

/** Where each control of a group that moves is at some moment. */
type Place = readonly number[]

/**
 * The ways that the effects of a group stand in while the piece plays, and from
 * when on in which: where their controls are at each moment at which one of
 * those that move turns, or the one way that the piece sets them. Those come
 * first, and how loud the group is set goes by them alone. In `moments` are the
 * turns with where they are on their way between two of them.
 */
export function waysOf(
  { name, effects }: Pick<PieceGroup, 'name' | 'effects'>,
  courses: readonly Course[],
): { ways: (readonly PatchDevice[])[]; turns: Turn[]; moments: Turn[] } {
  const moved = courses.flatMap(({ target, base, points }) =>
    target.kind === 'control' && target.of === name
      ? [{ ...target, points, at: valueOver(courses, target, base) }]
      : [],
  )
  const times = new Set(moved.flatMap(({ points }) => points.map(({ timeSec }) => timeSec)))
  const moments = [...times].sort((a, b) => a - b)
  const placeAt = (sec: number): Place => moved.map(({ at }) => steady(at(sec)))
  const passingAt = (sec: number): Place =>
    moved.map(({ control, points, at }) =>
      steady(HELD_AS_GAINS.includes(control) ? dbOf(valueIn(inGains(points), sec)) : at(sec)),
    )
  const places = (moments.length > 0 ? moments : [0]).map(placeAt)
  const isSized = moved.map(({ points: [first] }) => first.curve === 'exponential')
  const apart = apartAmong(places, isSized)
  const between = moments.flatMap((from, n) => {
    const sec = moments[n + 1] - from
    return sec > HOP_SEC && apart(places[n], places[n + 1]) > FAR
      ? Array.from({ length: STEPS - 1 }, (_, step) => from + ((step + 1) * sec) / STEPS)
      : []
  })
  const turning = triedFor(places, apart, places.slice(0, 1))
  const passing = triedFor(between.map(passingAt), apart, [...new Set(turning)])
  const ways = [...new Set([...turning, ...passing])]
  const turnsAt = (secs: readonly number[], tried: readonly Place[]): Turn[] =>
    secs.map((timeSec, n) => ({ timeSec, way: ways.indexOf(tried[n]) }))
  const turns = turnsAt(moments, turning)
  return {
    ways: ways.map((place) =>
      effects.map((device, index) => {
        const params = moved.flatMap((each, n) =>
          each.device === index ? [[each.control, place[n]] as const] : [],
        )
        return { ...device, params: { ...device.params, ...Object.fromEntries(params) } }
      }),
    ),
    turns,
    moments: [...turns, ...turnsAt(between, passing)].sort((a, b) => a.timeSec - b.timeSec),
  }
}

/** The points of a control that is written in dB, as gains. */
const inGains = (points: readonly Breakpoint[]): Breakpoint[] =>
  points.map((point) => ({ ...point, value: gainOf(point.value) }))

/** How far one place is from another. */
type Apart = (one: Place, other: Place) => number

/**
 * How far places are from each other, as a share of the way that a control goes
 * in all of `places`, by the control in which they differ the most. Two places
 * of one that goes in steps of its size are as far apart as their sizes are.
 */
function apartAmong(places: readonly Place[], isSized: readonly boolean[]): Apart {
  const inSteps = (value: number, n: number): number => (isSized[n] ? Math.log(value) : value)
  const spans = places[0].map((_, n) => {
    const values = places.map((place) => inSteps(place[n], n))
    const [least, most] = values.reduce(
      ([low, high], value) => [Math.min(low, value), Math.max(high, value)],
      [Infinity, -Infinity],
    )
    return most - least || 1
  })
  return (one, other) =>
    one.reduce((most, value, n) => {
      const by = Math.abs(inSteps(value, n) - inSteps(other[n], n)) / spans[n]
      return Math.max(most, by)
    }, 0)
}

/**
 * Which place is tried for each of `places`: itself, or where those are too
 * many the one that is the most like it. The ones in `first` always are.
 */
function triedFor(places: readonly Place[], apart: Apart, first: readonly Place[]): Place[] {
  const tried = [...first]
  const nearest = places.map((place) =>
    tried
      .map((other) => ({ place: other, by: apart(place, other) }))
      .reduce((near, each) => (each.by < near.by ? each : near)),
  )
  while (places.length > 0 && tried.length < MOST_WAYS) {
    const next = nearest.reduce((far, { by }, index) => (by > nearest[far].by ? index : far), 0)
    if (nearest[next].by === 0) break
    const place = places[next]
    tried.push(place)
    for (const [index, each] of nearest.entries()) {
      const by = apart(places[index], place)
      if (by < each.by) nearest[index] = { place, by }
    }
  }
  return nearest.map(({ place }) => place)
}

/** What has to be rendered to hear what its effects make of a group. Nothing for one that has none, or is silent. */
export async function groupTrialOf(
  { group, parts, power, audioOf }: PlayingGroup,
  { courses, sampleRate, lap, piece }: PreparedPiece,
  run: JobRun,
): Promise<GroupTrial | undefined> {
  const loud = loudnessOf(power)
  if (group.effects.length === 0 || !Number.isFinite(loud)) return undefined
  const up = INTO_EFFECTS - loud
  const hops = (sec: number): number => Math.round(sec / HOP_SEC)
  // All of a piece that is shorter, and one round of it where it loops.
  const width = Math.min(power.length, hops(TRIED_SEC))
  /** Its power in each tenth of a second, also after the piece has come back to its start, or is over. */
  const powerAt = (n: number): number => power[lap === undefined ? n : n % power.length] ?? 0
  // Where a piece loops, the loudest of it may go over its join.
  const round = Float64Array.from({ length: power.length + width - 1 }, (_, n) => powerAt(n))
  const first = fullest(round).from
  // What is struck once and rings on is at the start of what is tried, and not at its end. It may
  // begin a little sooner than its power says, so a tenth of a second stays before it.
  let from = first
  while (powerAt(from) + powerAt(from + 1) === 0) from += 1
  const lead = lap === undefined ? Math.min(from + hops(REST_SEC), hops(LEAD_SEC)) : hops(LEAD_SEC)
  const hop = Math.round(HOP_SEC * sampleRate)
  const tried = await together(
    // As loud as its effects meet them: what else is in the piece then makes it no other sound.
    parts.map((each) => ({
      ...each,
      gain: steady(each.gain * gainOf(up)),
      part: { ...each.part, sends: new Map() },
    })),
    // What the whole of it does comes behind a group, and its effects hear nothing of it.
    courses.filter(({ target }) => target.of !== MIX),
    { sampleRate, from: (from - lead) * hop, frames: (lead + width) * hop, lap },
    audioOf,
    run,
  )
  // Sounds that are alike come to more together than their powers do, which is heard only now.
  const expected = loudnessOf(Float64Array.from({ length: width }, (_, n) => powerAt(from + n)))
  const missing = steady(expected + up) - loudnessOf(tried.power, lead)
  const gain = gainOf(missing)
  const { ways, ...when } = waysOf(group, courses)
  return {
    ...{ group, ...when },
    into: up + missing,
    sent: sumOf(tried.power.subarray(lead)) * gain * gain,
    sentIn: inEachBand(bandsOf(tried.audio).subarray(lead * BANDS)).map((sum) => sum * gain * gain),
    // As much rings on into it as out of it, but where the piece begins with it.
    counted: lap === undefined && first === 0 ? undefined : width,
    ways: ways.map((effects): Asked => {
      const how = { gain, seed: seedFor(effects, piece.seed), before: lead * hop }
      const job = heardThrough(effects, tried.audio, { ...how, inBands: true })
      const what = { group: effects, of: tried.key, ...how }
      return {
        key: JSON.stringify(canonicalJson(what as unknown as JsonValue)),
        frames: (lead + width) * hop + job.tail,
        job: () => Promise.resolve(job),
      }
    }),
  }
}

/** How much of a sound there is in each band, of rows of them. */
export function inEachBand(rows: Float32Array): Float64Array {
  const sums = new Float64Array(BANDS)
  rows.forEach((power, at) => {
    sums[at % BANDS] += power
  })
  return sums
}

/** A number that is the same when it is worked out again from others that were. */
const steady = (value: number): number => Number(value.toPrecision(5))

/** Some parts as they sound together in a window, made as a mix is, with a key that tells it from others. */
async function together(
  parts: readonly SetPart[],
  courses: readonly Course[],
  window: Window,
  audioOf: PlayingGroup['audioOf'],
  run: JobRun,
): Promise<{ key: string; audio: PlanarAudio; power: Float32Array }> {
  const score = scoreOf({ parts, groups: [], spaces: [], effects: [] }, courses, window)
  const { frames, sampleRate } = window
  const audio = await bounceOnTime(score, {
    ...{ ...run, sampleRate, durationSec: frames / sampleRate },
    sources: ({ id }) => audioOf(id),
  })
  fade(audio.channels, EDGE_SEC * sampleRate, EDGE_SEC * sampleRate)
  return {
    key: JSON.stringify(canonicalJson({ score, frames, sampleRate } as unknown as JsonValue)),
    ...{ audio, power: hear(audio).power },
  }
}

/**
 * How a group is set in the mix once it was heard behind its effects: as loud
 * as its parts are without them, also where their controls move. Only what
 * shuts it by far more than where it is the most open is heard to do so.
 */
export function setGroup(
  { group, into, sent, sentIn, counted, ways, turns, moments }: GroupTrial,
  heard: (way: Asked) => RenderedStretch,
): SetGroup {
  const louder = ways
    .slice(0, 1 + Math.max(0, ...turns.map(({ way }) => way)))
    .map((way) => 10 * Math.log10(sumOf(heard(way).power.subarray(0, counted)) / sent))
  const least = Math.max(Math.min(0, Math.max(...louder)) - MOST_EVENED, -MOST_DB)
  const taken = louder.map((db) => -Math.max(least, db))
  const back: Path = {
    base: gainOf(taken[0] - into),
    points: turns.map(({ timeSec, way }) => ({
      timeSec,
      value: gainOf(taken[way] - into),
      curve: 'exponential',
    })),
  }
  const trace = sentIn.reduce((sum, power) => sum + power, 0) * A_TRACE
  const telling = [...sentIn.keys()].filter((band) => sentIn[band] > trace)
  /** The band that says how much is let through of one: itself, or else the nearest that does. */
  const told = Array.from(sentIn.keys(), (band) =>
    telling.reduce((near, each) => (Math.abs(each - band) < Math.abs(near - band) ? each : near)),
  )
  const made = ways.map((way) => {
    const rows = counted === undefined ? undefined : counted * BANDS
    const out = inEachBand(heard(way).bands.subarray(0, rows))
    const left = (band: number): number => out[band] / sentIn[band]
    // Also of one that does not say it, no more is let through than comes out there.
    return told.map((near, band) => Math.min(left(near), sentIn[band] > 0 ? left(band) : Infinity))
  })
  /** What is taken back at a moment of how loud its effects make it, as a factor on power. */
  const evened = (sec: number): number => (gainOf(into) * valueAt(back, sec)) ** 2
  return {
    ...{ group, into: gainOf(into), back },
    bands: Array.from({ length: BANDS }, (_, band) => ({
      base: made[0][band] * evened(0),
      points: moments.map(({ timeSec, way }) => ({
        timeSec,
        value: made[way][band] * evened(timeSec),
        curve: 'exponential',
      })),
    })),
  }
}
