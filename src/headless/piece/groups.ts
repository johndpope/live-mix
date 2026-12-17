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
import { type Course, type Path, valueOver } from './lanes'
import { INTO_EFFECTS } from './levels'
import { type PreparedPiece } from './prepare'
import { gainOf, hear, HOP_SEC, loudnessOf } from './series'
import { EDGE_SEC, fullest, heardThrough, MOST_DB, sumOf, TRIAL_SEC, TRIED_SEC } from './spaces'
import { type RenderedStretch } from './stretch-job'
import { TAIL_SEC } from './stretches'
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
}

/** From when on the effects of a group stand in one of their ways. They go there from the one before. */
export interface Turn {
  readonly timeSec: number
  readonly way: number
}

/**
 * The ways that the effects of a group stand in while the piece plays, and from
 * when on in which: where their controls are at each moment at which one of
 * those that move turns, or the one way that the piece sets them.
 */
export function waysOf(
  { name, effects }: PieceGroup,
  courses: readonly Course[],
): { ways: (readonly PatchDevice[])[]; turns: Turn[] } {
  const moved = courses.flatMap(({ target, base, points }) =>
    target.kind === 'control' && target.of === name
      ? [{ ...target, points, at: valueOver(courses, target, base) }]
      : [],
  )
  const times = new Set(moved.flatMap(({ points }) => points.map(({ timeSec }) => timeSec)))
  const moments = [...times].sort((a, b) => a - b)
  const places = (moments.length > 0 ? moments : [0]).map((sec) =>
    moved.map(({ at }) => steady(at(sec))),
  )
  // Two places of a control that goes in steps of its size are as far apart as their sizes are.
  const isSized = moved.map(({ points: [first] }) => first.curve === 'exponential')
  const tried = triedFor(
    places.map((place) => place.map((value, n) => (isSized[n] ? Math.log(value) : value))),
  )
  const ways = [...new Set(tried)]
  return {
    ways: ways.map((way) =>
      effects.map((device, index) => {
        const params = moved.flatMap((each, n) =>
          each.device === index ? [[each.control, places[way][n]] as const] : [],
        )
        return { ...device, params: { ...device.params, ...Object.fromEntries(params) } }
      }),
    ),
    turns: moments.map((timeSec, n) => ({ timeSec, way: ways.indexOf(tried[n]) })),
  }
}

/**
 * Which of some places is tried for each of them: itself, or where they are
 * too many the one that is the most like it. The first of them always is.
 */
function triedFor(places: readonly (readonly number[])[]): number[] {
  const spans = places[0].map((_, n) => {
    const values = places.map((place) => place[n])
    const [least, most] = values.reduce(
      ([low, high], value) => [Math.min(low, value), Math.max(high, value)],
      [Infinity, -Infinity],
    )
    return most - least || 1
  })
  /** How far one is from another, as a share of the way that the control goes in which they differ the most. */
  const apart = (a: number, b: number): number =>
    places[a].reduce((most, x, n) => Math.max(most, Math.abs(x - places[b][n]) / spans[n]), 0)
  const nearest = places.map((_, index) => ({ place: 0, by: apart(index, 0) }))
  for (let tried = 1; tried < MOST_WAYS; tried += 1) {
    const next = nearest.reduce((far, { by }, index) => (by > nearest[far].by ? index : far), 0)
    if (nearest[next].by === 0) break
    for (const [index, each] of nearest.entries()) {
      const by = apart(index, next)
      if (by < each.by) nearest[index] = { place: next, by }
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
  const { ways, turns } = waysOf(group, courses)
  return {
    ...{ group, turns },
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
function inEachBand(rows: Float32Array): Float64Array {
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
  { group, into, sent, sentIn, counted, ways, turns }: GroupTrial,
  heard: (way: Asked) => RenderedStretch,
): SetGroup {
  const louder = ways.map(
    (way) => 10 * Math.log10(sumOf(heard(way).power.subarray(0, counted)) / sent),
  )
  const least = Math.max(Math.min(0, Math.max(...louder)) - MOST_EVENED, -MOST_DB)
  const taken = louder.map((db) => -Math.max(least, db))
  /** What is so much in each of the ways, over the piece. */
  const going = (inWays: readonly number[]): Path => ({
    base: inWays[0],
    points: turns.map(({ timeSec, way }) => ({
      timeSec,
      value: inWays[way],
      curve: 'exponential',
    })),
  })
  const trace = sentIn.reduce((sum, power) => sum + power, 0) * A_TRACE
  const telling = [...sentIn.keys()].filter((band) => sentIn[band] > trace)
  /** The band that says how much is let through of one: itself, or else the nearest that does. */
  const told = Array.from(sentIn.keys(), (band) =>
    telling.reduce((near, each) => (Math.abs(each - band) < Math.abs(near - band) ? each : near)),
  )
  const made = ways.map((way, n) => {
    const rows = counted === undefined ? undefined : counted * BANDS
    const out = inEachBand(heard(way).bands.subarray(0, rows))
    const left = (band: number): number => (gainOf(taken[n]) ** 2 * out[band]) / sentIn[band]
    // Also of one that does not say it, no more is let through than comes out there.
    return told.map((near, band) => Math.min(left(near), sentIn[band] > 0 ? left(band) : Infinity))
  })
  return {
    group,
    into: gainOf(into),
    back: going(taken.map((db) => gainOf(db - into))),
    bands: Array.from({ length: BANDS }, (_, band) => going(made.map((each) => each[band]))),
  }
}
