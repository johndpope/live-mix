// What moves while a piece plays, in seconds over the whole of it. A
// document writes a move inside a section. Here a control has one course from
// the start to the end: the way it goes where a section moves it, and what
// the part says it is everywhere else.

import { type Breakpoint, ParamLane, segmentValue } from '../../core/automation/ParamLane'
import { patchDeviceParams } from '../../core/devices/patch'
import { type KnownDevices } from '../devices'
import { VELOCITY } from '../music'
import { type Duck, type Move, type MoveTarget, type Piece } from './format'
import { type PlayedNote } from './perform'
import { gainOf } from './series'
import { type Timeline } from './timeline'

/**
 * How long a control takes from one value to another that is to be there at
 * once, on a beat or where a section begins. It is under way before that beat,
 * so that what is struck there finds it where it goes.
 */
export const JUMP_SEC = 0.005
/** How long a part that steps back takes to be down. */
const DIP_SEC = 0.005
/** A control of a group that is longer than this on its way from one value to another has points on it, `STEPS` from end to end. */
const LONG_SEC = 1
const STEPS = 4

/** Where something goes over the whole piece. It stays at `base` where it has no points. */
export interface Path {
  /** What it is where nothing moves it. A level is a gain here, and `level` 0 in a document is 1. */
  readonly base: number
  readonly points: readonly Breakpoint[]
}

/** Where a control goes over the whole piece. */
export interface Course extends Path {
  readonly target: MoveTarget
}

/** What tells one target from another. */
export function targetName(target: MoveTarget): string {
  const which = target.kind === 'control' ? [target.device, target.control] : []
  return [target.of, target.kind, ...which].join('\n')
}

/** Every control that some section moves, with where it goes. How hard a part plays is in what it plays. */
export function coursesOf(piece: Piece, timeline: Timeline, known: KnownDevices): Course[] {
  const moved = new Map(
    piece.form.flatMap(({ moves }) =>
      moves.map(({ target }) => [targetName(target), target] as const),
    ),
  )
  return [...moved.values()].flatMap((target) => {
    if (target.kind === 'dynamics') return []
    const course = courseOf(target, atRest(target, piece, known), timeline)
    // How loud the effects of a group are is heard at each of its points, and it is not at the
    // middle of a long way what it is between its ends.
    const isOfGroup =
      target.kind === 'control' && piece.groups.some(({ name }) => name === target.of)
    return [isOfGroup ? { ...course, points: inSteps(course.points) } : course]
  })
}

/**
 * Where it goes how hard a part plays, as a share of how hard its notes say:
 * 1 where no section moves it. Nothing where none ever does.
 */
export function dynamicsOf(of: string, timeline: Timeline): readonly Breakpoint[] {
  const { points } = courseOf({ kind: 'dynamics', of }, { base: 1, exponential: true }, timeline)
  return points.some(({ value }) => value !== 1) ? points : []
}

/** The course of one target, which is at `base` where no section moves it. */
function courseOf(
  target: MoveTarget,
  { base, exponential }: { base: number; exponential: boolean },
  timeline: Timeline,
): Course {
  const name = targetName(target)
  const curve = exponential ? 'exponential' : 'linear'
  const points = timeline.places.flatMap(({ section, beat, beats, startSec, endSec }) => {
    const move = section.moves.find((each) => targetName(each.target) === name)
    const stands = [0, beats].map((at) => ({ at, value: base }))
    const placed: Breakpoint[] = []
    // From the last to the first, since the last value of a beat is the one that stands on it.
    let after = { at: Infinity, timeSec: Infinity }
    for (const { at, value } of (move ? pointsOf(move, beats, base) : stands).reverse()) {
      const own = at === beats ? endSec - JUMP_SEC : timeline.secondsAt(beat + at)
      const latest = at === after.at ? after.timeSec - JUMP_SEC : after.timeSec
      const timeSec = Math.max(startSec, Math.min(own, latest))
      if (timeSec === after.timeSec) continue
      placed.unshift({ timeSec, value, curve })
      after = { at, timeSec }
    }
    return placed
  })
  return { target, base, points: withoutRests(points) }
}

/**
 * The values of a move on the beats of its section, of which it has `beats`.
 * It waits at its first value for its first beat, and stays at its last.
 */
function pointsOf(
  { target, values, beats: stands }: Move,
  beats: number,
  base: number,
): { at: number; value: number }[] {
  const ends = stands || values.length > 1 ? values : [values[0], values[0]]
  const points = ends.map((value, index) => ({
    at: stands?.[index] ?? (index / (ends.length - 1)) * beats,
    value: heardAs(target, value, base),
  }))
  const last = points[points.length - 1]
  if (points[0].at > 0) points.unshift({ ...points[0], at: 0 })
  if (last.at < beats) points.push({ ...last, at: beats })
  return points
}

/** A value of a move as a course has it. A level counts from where that of what it moves stands, at `base`. */
function heardAs({ kind }: MoveTarget, value: number, base: number): number {
  if (kind === 'level') return base * gainOf(value)
  return kind === 'dynamics' ? value / 127 / VELOCITY.plain : value
}

/** What a control is where no section moves it, and whether it is heard in steps of its size. */
function atRest(
  target: MoveTarget,
  { parts, groups, spaces, mix }: Piece,
  known: KnownDevices,
): { base: number; exponential: boolean } {
  const part = parts.find(({ name }) => name === target.of)
  const group = groups.find(({ name }) => name === target.of)
  const space = spaces.find(({ name }) => name === target.of)
  if (target.kind !== 'control') {
    if (target.kind === 'pan') return { base: part?.pan ?? 0, exponential: false }
    // The whole has no level of its own.
    const level = (part ?? group ?? space)?.level
    return { base: gainOf(level ?? 0), exponential: true }
  }
  const { device: index, control } = target
  const ofSound = part?.sound.plays.kind === 'instrument' ? part.sound.plays.patch : undefined
  const devices = part
    ? [ofSound?.instrument, ...(ofSound?.effects ?? []), ...part.effects]
    : (group?.effects ?? space?.devices ?? mix.effects)
  const device = devices[index]
  const descriptor = device && known.describe(device.deviceId)
  if (!descriptor || !Object.hasOwn(descriptor.params, control)) {
    throw new Error(`live-mix: nothing called ${control} moves in ${target.of}`)
  }
  const spec = descriptor.params[control]
  return {
    base: patchDeviceParams(descriptor, device)[control] ?? spec.default,
    exponential: spec.taper === 'log',
  }
}

/** The points without those that lie between two of their own value. The ends stay: a piece may go round. */
function withoutRests(points: readonly Breakpoint[]): Breakpoint[] {
  return points.filter(({ value }, index) => {
    if (index === 0 || index === points.length - 1) return true
    return points[index - 1].value !== value || points[index + 1].value !== value
  })
}

/** Points with others between those of them that lie far apart. */
const inSteps = (points: readonly Breakpoint[]): Breakpoint[] =>
  points.flatMap((point, index) => {
    const next = points[index + 1] ?? point
    const sec = next.timeSec - point.timeSec
    return Array.from({ length: sec > LONG_SEC ? STEPS : 1 }, (_, step) => {
      const timeSec = point.timeSec + (step * sec) / STEPS
      return { ...point, timeSec, value: segmentValue(point, next, timeSec) }
    })
  })

/** Points repeated round after round, as far as it takes to reach from `fromSec` to `toSec`. */
export function rounds(
  points: readonly Breakpoint[],
  fromSec: number,
  toSec: number,
  lapSec: number | undefined,
): Breakpoint[] {
  if (lapSec === undefined) return [...points]
  const all: Breakpoint[] = []
  for (let lap = Math.floor(fromSec / lapSec); lap * lapSec <= toSec; lap += 1) {
    all.push(...points.map((each) => ({ ...each, timeSec: each.timeSec + lap * lapSec })))
  }
  return all
}

/**
 * The part of a course from `fromSec` to `toSec`, in seconds from its start.
 * Nothing where it stays at its base all the while. The course of a piece that
 * loops, `lapSec` long, goes on round after round.
 */
export function between(
  { base, points }: Path,
  fromSec: number,
  toSec: number,
  lapSec?: number,
): Breakpoint[] {
  const all = rounds(points, fromSec, toSec, lapSec)
  if (all.length === 0) return []
  const next = all.findIndex(({ timeSec }) => timeSec > fromSec)
  const before = (next < 0 ? all.length : next) - 1
  const after = all.findIndex(({ timeSec }) => timeSec >= toSec)
  const valueAt = (from: number, sec: number): number => {
    const start = all[Math.max(0, from)]
    return segmentValue(start, all[from + 1] ?? start, sec)
  }
  const inside = all.slice(before + 1, after < 0 ? all.length : after)
  const cut = [
    { timeSec: fromSec, value: valueAt(before, fromSec), curve: all[Math.max(0, before)].curve },
    ...inside,
    ...(after > 0 ? [{ timeSec: toSec, value: valueAt(after - 1, toSec) }] : []),
  ]
  if (cut.every(({ value }) => value === base)) return []
  return cut.map((each) => ({ ...each, timeSec: each.timeSec - fromSec }))
}

/** Where a control goes: its course, or the one place it has where no section moves it. */
export function pathOf(courses: readonly Course[], target: MoveTarget, base: number): Path {
  const name = targetName(target)
  return courses.find((each) => targetName(each.target) === name) ?? { base, points: [] }
}

/** A path as a lane, which tells where that is at any second. */
export const laneOf = ({ base, points }: Path): ParamLane =>
  new ParamLane({ breakpoints: points, defaultValue: base })

/** What a control is at each second of the piece: where its course has it, or `base` where none moves it. */
export function valueOver(
  courses: readonly Course[],
  target: MoveTarget,
  base: number,
  lapSec?: number,
): (sec: number) => number {
  const lane = laneOf(pathOf(courses, target, base))
  return (sec) => lane.valueAt(lapSec === undefined ? sec : sec % lapSec)
}

/** Levels that are heard one behind the other, as the one gain they come to, `by` times over. */
export function inAll(by: number, ...levels: readonly Path[]): Path {
  const lanes = levels.map(laneOf)
  const moments = levels.flatMap(({ points }) => points.map(({ timeSec }) => timeSec))
  return {
    base: levels.reduce((gain, { base }) => gain * base, by),
    points: [...new Set(moments)]
      .sort((a, b) => a - b)
      .map((timeSec) => ({
        timeSec,
        value: lanes.reduce((gain, lane) => gain * lane.valueAt(timeSec), by),
        curve: 'exponential',
      })),
  }
}

/** What takes a level back at every moment: the two behind each other are 1. */
export const undone = ({ base, points }: Path): Path => ({
  base: 1 / base,
  points: points.map((each) => ({ ...each, value: 1 / each.value })),
})

/** The same way gone `sec` later, or sooner where that is under 0. */
export const later = ({ base, points }: Path, sec: number): Path => ({
  base,
  points: points.map((each) => ({ ...each, timeSec: each.timeSec + sec })),
})

/**
 * A level that goes down `sec` sooner than `path` has it, and comes up when
 * that does. The end of a piece that loops, `lapSec` long, goes on into its
 * start.
 */
export function downSooner(path: Path, sec: number, lapSec?: number): Path {
  const lane = laneOf(path)
  const round = (time: number): number => (lapSec === undefined ? time : (time + lapSec) % lapSec)
  const moments = path.points.flatMap(({ timeSec }) => [round(timeSec - sec), timeSec])
  return {
    base: path.base,
    points: [...new Set(moments)]
      .sort((a, b) => a - b)
      .map((timeSec) => ({
        timeSec,
        value: Math.min(lane.valueAt(timeSec), lane.valueAt(round(timeSec + sec))),
        curve: 'exponential',
      })),
  }
}

/** A stroke that makes another part step back, and how long that part takes to come back from it. */
export interface DuckingStroke {
  readonly atSec: number
  readonly backSec: number
}

/** The strokes of `notes` that a part steps back for. */
export function strokesFor(
  duck: Duck,
  notes: readonly PlayedNote[],
  timeline: Timeline,
): DuckingStroke[] {
  return notes
    .filter(({ note }) => duck.note === undefined || note === duck.note)
    .map(({ atSec, beat }) => ({
      atSec,
      backSec: timeline.secondsAt(beat + duck.back) - timeline.secondsAt(beat),
    }))
}

/**
 * How far a part is turned down by those strokes from `fromSec` to `toSec`, as
 * a gain: 1 where it stands, `down` dB less just after each. A stroke that
 * comes before it is back begins from where it has come to. In a piece that
 * loops they come round every `lapSec`.
 */
export function duckingOf(
  down: number,
  strokes: readonly DuckingStroke[],
  fromSec: number,
  toSec: number,
  lapSec?: number,
): Breakpoint[] {
  const least = gainOf(-down)
  const points: Breakpoint[] = []
  const laps = lapSec === undefined ? [0, 0] : [Math.floor(fromSec / lapSec) - 1, toSec / lapSec]
  for (let lap = laps[0]; lap <= laps[1]; lap += 1) {
    for (const { atSec, backSec } of strokes) {
      const at = atSec + lap * (lapSec ?? 0)
      const [low, back] = points.slice(-2)
      // One that is struck with another, or while it goes down, changes nothing.
      if (low && at < low.timeSec) continue
      const value = back && at < back.timeSec ? segmentValue(low, back, at) : 1
      if (back && at < back.timeSec) points.pop()
      points.push(
        { timeSec: at, value, curve: 'exponential' },
        { timeSec: at + DIP_SEC, value: least, curve: 'exponential' },
        { timeSec: at + DIP_SEC + backSec, value: 1 },
      )
    }
  }
  return between({ base: 1, points }, fromSec, toSec)
}
