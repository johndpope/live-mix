// What a foot does to the notes of a part. A key that is let go while the
// dampers are off the strings rings on until they come back, or until the
// same key is struck again. An instrument that has a pedal of its own is
// moved by the foot itself, and its notes stay as long as they are written.

import { type Breakpoint, ParamLane } from '../../core/automation/ParamLane'
import { VELOCITY } from '../music'
import { fadesIn } from './fading'
import { type FootPoint, footOf } from './foot'
import { type PartSound } from './format'
import { type Course, JUMP_SEC, type Path, pathOf, targetName } from './lanes'
import { controlsOf, pedalControl } from './pedal'
import { type PlayedPart } from './perform'
import { STOCK_DEVICES } from './sounds'
import { type Timeline } from './timeline'
import { voicesOf } from './voices'

/** A key: when it is struck, how long it is held down, and how hard it was struck, 0 to 1. */
export interface Key {
  readonly atSec: number
  readonly durSec: number
  readonly note: number
  /** Absent for one that is held, which is struck as a note is that says nothing. */
  readonly gain?: number
}

/** What those keys play, as far as a pedal has to know it. */
export interface Strings {
  /** How many notes can sound at once. */
  readonly voices: number
  /** How long a note takes to end once its damper is on it, in seconds. */
  readonly endsSec: number
  /** The keys over the last damper of a piano ring on by themselves. */
  readonly undamped: boolean
  /** How long it can sound at most for a note, in seconds. */
  readonly lengthOf: (note: number) => number
  /** The seconds of a piece that loops. */
  readonly lapSec?: number
}

/**
 * A damper takes about this long to end a note once it is on the string
 * (Askenfelt and Jansson, From touch to string vibrations, 1990).
 */
const ENDS_SEC = 0.08
/** An instrument that lets its notes go for longer than this has them end while others begin. */
const LONGEST_END_SEC = 0.5
/** A pedal that is up for no longer than this is being changed, and what is struck meanwhile is held for it. */
const CHANGE_SEC = 0.25
/** The lowest and the highest key of a piano, and the last that has a damper: F sharp 6. */
const [LOWEST, HIGHEST, LAST_DAMPER] = [21, 108, 90]
/**
 * How long a string takes to fall by 60 dB from the lowest key to the highest:
 * three times what it takes for 20, which was measured to be up to 20 s in the
 * bass and under one in the treble. How hard it was struck does not change it
 * (Fletcher, Blackham and Stratton, JASA 34, 1962; Cheng, Dixon and Mauch,
 * ICASSP 2015).
 */
const FALLS_SEC = [60, 3] as const
/**
 * How long a key is still heard under a pedal that is half down, from the
 * lowest to the last damper: what the dampers touch lets heavy strings go on
 * and ends light ones (Lehtonen, Askenfelt and Välimäki, JASA 126, 2009). No
 * times are published. These are for what a pianist does it for, which is to
 * clear the middle over a bass that rings on: 8 s at C2, 0.3 at middle C.
 */
const HALF_SEC = [60, 0.005] as const
/** Of a note that is damped by more than this share nothing is left that a pedal could bring back. */
const MOSTLY = 0.5
const NEAR = 1e-6

/** From what it is at one key to what it is at another, by the same share with every key. */
function evenly(note: number, [low, high]: readonly number[], [from, to]: readonly number[]) {
  const along = Math.min(1, Math.max(0, (note - low) / (high - low)))
  return from * (to / from) ** along
}

/** How long a string that is let go is heard while its damper is so far off it: for ever where that is all the way. */
const ringAt = (depth: number, note: number): number =>
  depth >= 1
    ? Infinity
    : (evenly(note, [LOWEST, LAST_DAMPER], HALF_SEC) * Math.max(0, depth)) / (1 - depth)

const fallOf = (note: number): number => evenly(note, [LOWEST, HIGHEST], FALLS_SEC)

/** The last of those that is not after `sec`, by its place among them. It is -1 before the first. */
export function placeAt(points: readonly { readonly atSec: number }[], sec: number): number {
  let low = -1
  let high = points.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (points[middle].atSec <= sec + NEAR) low = middle
    else high = middle - 1
  }
  return low
}

/** In a piece that loops the round before and the one after are heard in each: these are all three, by their `lap`. */
export const inRounds = <T extends { readonly atSec: number }>(
  all: readonly T[],
  lapSec: number | undefined,
  laps: readonly number[] = [-1, 0, 1],
): (T & { readonly lap: number })[] =>
  (lapSec === undefined ? [0] : laps).flatMap((lap) =>
    all.map((each) => ({ ...each, lap, atSec: each.atSec + lap * (lapSec ?? 0) })),
  )

/** A key among the others: which of them it is, in which round, and when it is struck again. */
interface Struck extends Key {
  readonly index: number
  readonly lap: number
  readonly nextSec: number
}

/** The keys as they are struck, one after the other. */
function struckIn(keys: readonly Key[], lapSec: number | undefined): Struck[] {
  const all = inRounds(
    keys.map((key, index) => ({ ...key, index })),
    lapSec,
  ).sort((a, b) => a.atSec - b.atSec)
  /** When each was struck last, going back in time, and when after that. */
  const times = new Map<number, readonly [atSec: number, nextSec: number]>()
  const next: number[] = []
  for (let i = all.length - 1; i >= 0; i -= 1) {
    const { atSec, note } = all[i]
    const [then, after] = times.get(note) ?? [Infinity, Infinity]
    // Two lines can strike it at the same time, and then both of them ring on.
    next[i] = then > atSec + NEAR ? then : after
    times.set(note, [atSec, next[i]])
  }
  return all.map((key, i) => ({ ...key, nextSec: next[i] }))
}

/**
 * When a key is let go as a foot has it. What is struck while the pedal is
 * changed is held until that is down again, however short it is written.
 */
export function letGoAt(
  { atSec, durSec }: Pick<Key, 'atSec' | 'durSec'>,
  foot: readonly FootPoint[],
): number {
  const place = placeAt(foot, atSec)
  const [is, next] = [foot[place], foot[place + 1]] as const
  const changes = is?.depth === 0 && !is.idle && next && next.atSec - is.atSec <= CHANGE_SEC
  return changes ? Math.max(atSec + durSec, next.atSec) : atSec + durSec
}

/** When a key that is let go at `sec` has ended, by the dampers alone. */
function dampedAt(
  sec: number,
  { atSec, note }: Key,
  foot: readonly FootPoint[],
  undamped: boolean,
) {
  const first = placeAt(foot, sec)
  if (first < 0) return sec
  if (undamped && note > LAST_DAMPER && !foot[first].idle) return atSec + fallOf(note)
  // Each second under a pedal takes its share of the note, and more of it the less that is down.
  let [left, latest] = [1, Infinity]
  for (let i = first; i < foot.length; i += 1) {
    const from = Math.max(sec, foot[i].atSec)
    const lasts = (foot[i + 1]?.atSec ?? Infinity) - from
    const rings = ringAt(foot[i].depth, note)
    const ends = from + left * rings
    if (left * rings <= lasts) return Math.min(latest, ends)
    left -= lasts / rings
    // A string would go on ever so softly. A note that is played cannot, so it ends as it was about to.
    if (left < 1 - MOSTLY) latest = Math.min(latest, ends)
  }
  return latest
}

/**
 * How long each key sounds, in seconds from its stroke, where a foot moves the
 * dampers. None is shorter than it is held.
 */
export function ringsOf(
  keys: readonly Key[],
  points: readonly FootPoint[],
  { voices, endsSec, undamped, lengthOf, lapSec }: Strings,
): number[] {
  const foot = inRounds(points, lapSec)
  const all = struckIn(keys, lapSec)
  /** When the finger leaves each of them. */
  const upAt = all.map(({ atSec, durSec }) => atSec + durSec)
  const ends = all.map((key, i) => {
    const damped = dampedAt(letGoAt(key, foot), key, foot, undamped)
    return Math.max(upAt[i], Math.min(damped, key.nextSec, key.atSec + lengthOf(key.note)))
  })

  /** Which gives way first to a key that is struck at `now`: that of the lowest turn, and the quietest of those. */
  const turnOf = (i: number, now: number): number => {
    // What a finger left long enough ago can have ended by then.
    if (upAt[i] <= now - endsSec + NEAR) return 0
    // Of the others these are on their way out: by a damper, or since a moment ago.
    if (ends[i] <= now + NEAR) return 1
    return upAt[i] <= now + NEAR ? 2 : 3
  }
  const loudness = (i: number, now: number): number => {
    const { atSec, note, gain = VELOCITY.plain } = all[i]
    return 20 * Math.log10(gain) - (60 * (now - atSec)) / fallOf(note)
  }
  let sounding: number[] = []
  all.forEach(({ atSec: now }, i) => {
    sounding = sounding.filter((other) => ends[other] + endsSec > now + NEAR)
    while (sounding.length >= voices) {
      const first = sounding.reduce((a, b) =>
        (turnOf(b, now) - turnOf(a, now) || loudness(b, now) - loudness(a, now)) < 0 ? b : a,
      )
      // It has ended before the next is struck, or it would be cut off for that. No finger leaves
      // its key for it: one that is still held gives up what it would ring on.
      ends[first] = now - endsSec
      sounding = sounding.filter((other) => other !== first)
    }
    sounding.push(i)
  })

  const rings = keys.map(({ durSec }) => durSec)
  all.forEach(({ atSec, durSec, index, lap }, i) => {
    if (lap === 0 && ends[i] > atSec + durSec + NEAR) rings[index] = ends[i] - atSec
  })
  return rings
}

// --- A part of a piece --------------------------------------------------------------

/** What an instrument with a pedal of its own is given a note for beyond the moment that pedal is down. */
const CAUGHT_SEC = 0.01
/**
 * That pedal damps all of its strings alike. From E3 on, what it does half way
 * down is nearer to what is meant than a key that is held for it.
 */
const HEAVY = 52
/** What rings when nothing is struck any more is given this long to die away, in seconds. */
const RINGS_SEC = 8

/**
 * What a part plays with its foot on the pedal: where the dampers are, and
 * the notes with how long they ring for that. A part that uses no pedal, or
 * could not, is as it was. `lengthOf` is how long its sound lasts for a note.
 */
export function pedalled(
  played: PlayedPart,
  timeline: Timeline,
  seed: number,
  lengthOf: (note: number) => number,
): PlayedPart {
  const { part, notes, held } = played
  const { sound } = part
  // A drum rings out by itself, and a recording goes on for as long as it is held or cut.
  const struck = sound.drums ? [] : notes.filter(({ cut }) => !cut)
  const holds = sound.drums || sound.plays.kind === 'recording' ? [] : held
  if (struck.length + holds.length === 0) return played
  const pedal = footOf(part, timeline, struck, holds, seed)
  if (pedal.length === 0) return played

  const lapSec = timeline.loop ? timeline.seconds : undefined
  const foot = footToEnd({ part, notes, pedal }, timeline)
  // On a bow the note before has become the one that goes on from it.
  const keys: readonly Key[] = [...struck.filter(({ goesOn }) => !goesOn), ...holds]
  const rings =
    pedalControl(sound) === undefined
      ? ringsOf(keys, foot, { ...stringsOf(sound), lengthOf, lapSec })
      : heldFor(keys, foot, lapSec)
  const longer = new Map(
    keys.flatMap((key, i) => (rings[i] > key.durSec ? [[key, rings[i]] as const] : [])),
  )
  const withRings = <T extends Key>(key: T): T => {
    const ringsSec = longer.get(key)
    return ringsSec === undefined ? key : { ...key, ringsSec }
  }
  return { ...played, notes: notes.map(withRings), held: held.map(withRings), pedal }
}

/**
 * What the foot of a part does until all that it holds is let go. What is
 * struck last dies away, and what would sound for ever goes with the last bar.
 * A piece that loops has no end, and its foot goes on as it began.
 */
export function footToEnd(
  { part: { sound }, notes, pedal: foot = [] }: Pick<PlayedPart, 'part' | 'notes' | 'pedal'>,
  { loop, seconds }: Timeline,
): readonly FootPoint[] {
  if (loop || foot.length === 0) return foot
  const last = notes.reduce((sec, { atSec, cut }) => (cut ? sec : Math.max(sec, atSec)), -Infinity)
  const diesAway = fadesIn(sound) < Infinity
  return [...foot, { atSec: Math.max(seconds, diesAway ? last + RINGS_SEC : 0), depth: 0 }]
}

/**
 * How long each of some keys of a part sounds, with what its foot has it ring
 * on for. The notes say so but for an instrument that has a pedal itself.
 */
export function ringsIn(
  { part: { sound }, pedal }: PlayedPart,
  keys: readonly (Key & { readonly ringsSec?: number })[],
  { loop, seconds }: Pick<Timeline, 'loop' | 'seconds'>,
): number[] {
  if (!pedal || pedalControl(sound) === undefined) {
    return keys.map(({ durSec, ringsSec = durSec }) => ringsSec)
  }
  const strings = { ...stringsOf(sound), lengthOf: () => Infinity }
  return ringsOf(keys, pedal, { ...strings, ...(loop && { lapSec: seconds }) })
}

/** How long each key is held for a pedal that the instrument has itself, which does the rest. */
function heldFor(
  keys: readonly Key[],
  points: readonly FootPoint[],
  lapSec: number | undefined,
): number[] {
  const foot = inRounds(points, lapSec)
  const held = keys.map(({ durSec }) => durSec)
  for (const key of struckIn(keys, lapSec)) {
    if (key.lap !== 0) continue
    const upAt = key.atSec + key.durSec
    const letGo = letGoAt(key, foot)
    const caught = letGo > upAt ? letGo + CAUGHT_SEC : letGo
    const until = Math.max(caught, key.note < HEAVY ? goneAt(letGo, key, foot) : 0)
    if (until > upAt) held[key.index] = Math.min(until, key.nextSec) - key.atSec
  }
  return held
}

/**
 * When a heavy string has ended that is let go at `sec`, where a pedal goes
 * part of its way before: a string goes on over that, and the pedal of such an
 * instrument would damp it as soon as a light one. Else it is let go at once.
 */
function goneAt(sec: number, key: Key, foot: readonly FootPoint[]): number {
  const ends = dampedAt(sec, key, foot, false)
  for (let i = Math.max(0, placeAt(foot, sec)); i < foot.length && foot[i].atSec < ends; i += 1) {
    if (foot[i].depth > 0 && foot[i].depth < 1) return ends
  }
  return sec
}

/** What a sound has under its keys. */
export function stringsOf({ plays, role }: PartSound): Omit<Strings, 'lengthOf' | 'lapSec'> {
  if (plays.kind === 'recording') return { voices: Infinity, endsSec: ENDS_SEC, undamped: false }
  const { release = 0 } = controlsOf(plays)
  return {
    voices: voicesOf(plays.patch.instrument.deviceId),
    endsSec: Math.min(LONGEST_END_SEC, Math.max(ENDS_SEC, release)),
    // Keys that were recorded are those of a piano as a rule. No other instrument leaves out its last dampers.
    undamped: role === 'chords' && plays.zones !== undefined,
  }
}

/**
 * A part and where its controls go, as its instrument is given them with its
 * foot on the pedal. That is the course of a pedal of its own. Any other ends
 * no note faster than a damper does. `lapSec` is how long a piece that loops is.
 */
export function underFoot(
  played: PlayedPart,
  courses: readonly Course[],
  lapSec?: number,
): readonly [PlayedPart, readonly Course[]] {
  const { part, pedal } = played
  const { sound } = part
  const { plays } = sound
  if (!pedal || plays.kind !== 'instrument') return [played, courses]
  const controls = controlsOf(plays)
  const control = pedalControl(sound)
  if (control !== undefined) {
    const target = { kind: 'control', of: part.name, device: 0, control } as const
    const written = pathOf(courses, target, controls[control])
    const others = courses.filter((each) => targetName(each.target) !== targetName(target))
    const points = courseOf(pedal, written, lapSec)
    return [played, [...others, { target, base: written.base, points }]]
  }
  const { patch } = plays
  const { instrument } = patch
  const release = STOCK_DEVICES.describe(instrument.deviceId)?.params.release
  if (release?.unit !== 's' || controls.release >= ENDS_SEC) return [played, courses]
  const params = { ...instrument.params, release: ENDS_SEC }
  const softer = { ...plays, patch: { ...patch, instrument: { ...instrument, params } } }
  return [{ ...played, part: { ...part, sound: { ...sound, plays: softer } } }, courses]
}

/** How long the dampers of that instrument take to end a note, in seconds, and the key that is in its middle. */
const OWN_ENDS_SEC = 0.32
const MIDDLE = 60

/**
 * Where its pedal goes: over half of its way where the dampers are off the
 * strings, which is where it holds them, and under that by how long the middle
 * of its keys is to ring. Where no foot is on it, it goes as it is `written`.
 * In a piece that loops it stays where it was last until the round is over.
 */
function courseOf(foot: readonly FootPoint[], written: Path, lapSec = Infinity): Breakpoint[] {
  const lane = new ParamLane({ breakpoints: written.points, defaultValue: written.base })
  const goesOn = (from: number, to: number): Breakpoint[] => [
    { timeSec: from, value: lane.valueAt(from) },
    ...written.points.filter(({ timeSec }) => timeSec > from && timeSec < to),
    ...(to < Infinity ? [{ timeSec: to, value: lane.valueAt(to) }] : []),
  ]
  const first = foot[0].atSec - JUMP_SEC
  return [
    ...(first > 0 ? goesOn(0, first) : []),
    ...foot.flatMap(({ atSec, depth, idle }, i): Breakpoint[] => {
      // It is there with the stroke, so it is under way before that.
      const until = (foot[i + 1]?.atSec ?? lapSec) - JUMP_SEC
      if (idle) return goesOn(atSec, until)
      // It is heard for as long as it takes to fall by 20 dB, and falls by 60 here.
      const rings = 3 * ringAt(depth, MIDDLE)
      const value = rings === Infinity ? 1 : (0.5 * rings) / (rings + OWN_ENDS_SEC)
      const stays = until > atSec && until < Infinity
      return [{ timeSec: atSec, value }, ...(stays ? [{ timeSec: until, value }] : [])]
    }),
  ]
}
