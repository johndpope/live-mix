// What moves while a piece plays, in seconds over the whole of it. A
// document writes a move inside a section. Here a control has one course from
// the start to the end: the way it goes where a section moves it, and what
// the part says it is everywhere else.

import { type Breakpoint, segmentValue } from '../../core/automation/ParamLane'
import { type PatchDevice, patchDeviceParams } from '../../core/devices/patch'
import { type DeviceDescriptor } from '../../core/devices/registry'
import { type KnownDevices } from '../devices'
import { listed } from '../names'
import { quoted } from '../say'
import { type Duck, type MoveTarget, type Piece } from './format'
import { type PlayedPart } from './perform'
import { gainOf } from './series'
import { type Timeline } from './timeline'
import { valueIn } from './waves'
import { goesThrough, type Moved, shortestRound } from './ways'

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
  /** Seconds that the shortest round of an LFO takes which moves it. Absent where none does. */
  readonly roundSec?: number
}

/** What tells one target from another. */
export function targetName(target: MoveTarget): string {
  const which = target.kind === 'control' ? [target.device, target.control] : []
  return [target.of, target.kind, ...which].join('\n')
}

/** Every control that moves, with where it goes. How hard a part plays is in what it plays. */
export function coursesOf(piece: Piece, timeline: Timeline, known: KnownDevices): Course[] {
  const moved = new Map(
    [...piece.form, piece].flatMap(({ moves }) =>
      moves.map(({ target }) => [targetName(target), target] as const),
    ),
  )
  return [...moved.values()].flatMap((target) => {
    if (target.kind === 'dynamics') return []
    const course = courseOf(target, atRest(target, piece, known), timeline, piece)
    // How loud the effects of a group are is heard at each of its points, and it is not at the
    // middle of a long way what it is between its ends.
    const isOfGroup =
      target.kind === 'control' && piece.groups.some(({ name }) => name === target.of)
    return [isOfGroup ? { ...course, points: inSteps(course.points) } : course]
  })
}

/**
 * Where it goes how hard a part plays, as a share of how hard its notes say:
 * 1 where nothing moves it. Nothing where that never does.
 */
export function dynamicsOf(of: string, timeline: Timeline, piece: Piece): readonly Breakpoint[] {
  const rest = { base: 1, exponential: true }
  const { points } = courseOf({ kind: 'dynamics', of }, rest, timeline, piece)
  return points.some(({ value }) => value !== 1) ? points : []
}

/** The course of one target, which is at `base` where nothing moves it. */
function courseOf(
  target: MoveTarget,
  { base, exponential }: { base: number; exponential: boolean },
  timeline: Timeline,
  piece: Piece,
): Course {
  const name = targetName(target)
  const moved: Moved = {
    ...{ name, base, curve: exponential ? 'exponential' : 'linear', edgeSec: JUMP_SEC },
    isGain: target.kind === 'level' || target.kind === 'dynamics',
    moveIn: (moves) => moves.find((each) => targetName(each.target) === name),
  }
  const points = withoutRests(goesThrough(moved, timeline, piece))
  const roundSec = shortestRound(moved, piece)
  return { target, base, points, ...(roundSec < Infinity && { roundSec }) }
}

/** What a control is where nothing moves it, and whether it is heard in steps of its size. */
function atRest(
  target: MoveTarget,
  piece: Piece,
  known: KnownDevices,
): { base: number; exponential: boolean } {
  if (target.kind !== 'control') {
    const { parts, groups, spaces } = piece
    const part = parts.find(({ name }) => name === target.of)
    const group = groups.find(({ name }) => name === target.of)
    const space = spaces.find(({ name }) => name === target.of)
    if (target.kind === 'pan') return { base: part?.pan ?? 0, exponential: false }
    // The whole has no level of its own.
    const level = (part ?? group ?? space)?.level
    return { base: gainOf(level ?? 0), exponential: true }
  }
  const { device, descriptor } = ownerOf(target, piece, known)
  const spec = descriptor.params[target.control]
  return {
    base: patchDeviceParams(descriptor, device)[target.control] ?? spec.default,
    exponential: spec.taper === 'log',
  }
}

/** The effect or the instrument that a control is of, with what is known of it. */
function ownerOf(
  { of, device: index, control }: Extract<MoveTarget, { kind: 'control' }>,
  { parts, groups, spaces, mix }: Piece,
  known: KnownDevices,
): { device: PatchDevice; descriptor: DeviceDescriptor } {
  const part = parts.find(({ name }) => name === of)
  const ofSound = part?.sound.plays.kind === 'instrument' ? part.sound.plays.patch : undefined
  const devices = part
    ? [ofSound?.instrument, ...(ofSound?.effects ?? []), ...part.effects]
    : (groups.find(({ name }) => name === of)?.effects ??
      spaces.find(({ name }) => name === of)?.devices ??
      mix.effects)
  const device = devices[index]
  const descriptor = device && known.describe(device.deviceId)
  if (!descriptor || !Object.hasOwn(descriptor.params, control)) {
    throw new Error(`live-mix: nothing called ${control} moves in ${of}`)
  }
  return { device, descriptor }
}

/** Whether a target is a setting of names, such as whether a record turns or stops. */
export const isOfNames = (target: MoveTarget, piece: Piece, known: KnownDevices): boolean =>
  target.kind === 'control' &&
  ownerOf(target, piece, known).descriptor.params[target.control].choices !== undefined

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
    // One by one: a fast LFO has more of them than can be handed over at once.
    for (const each of points) all.push({ ...each, timeSec: each.timeSec + lap * lapSec })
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

/** Where a control goes: its course, or the one place it has where nothing moves it. */
export function pathOf(courses: readonly Course[], target: MoveTarget, base: number): Path {
  const name = targetName(target)
  return courses.find((each) => targetName(each.target) === name) ?? { base, points: [] }
}

/** Where a path is at a second. */
export const valueAt = ({ base, points }: Path, sec: number): number =>
  points.length > 0 ? valueIn(points, sec) : base

/** What a control is at each second of the piece: where its course has it, or `base` where none moves it. */
export function valueOver(
  courses: readonly Course[],
  target: MoveTarget,
  base: number,
  lapSec?: number,
): (sec: number) => number {
  const path = pathOf(courses, target, base)
  return (sec) => valueAt(path, lapSec === undefined ? sec : sec % lapSec)
}

/** Levels that are heard one behind the other, as the one gain they come to, `by` times over. */
export function inAll(by: number, ...levels: readonly Path[]): Path {
  const moments = levels.flatMap(({ points }) => points.map(({ timeSec }) => timeSec))
  return {
    base: levels.reduce((gain, { base }) => gain * base, by),
    points: [...new Set(moments)]
      .sort((a, b) => a - b)
      .map((timeSec) => ({
        timeSec,
        value: levels.reduce((gain, level) => gain * valueAt(level, timeSec), by),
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
  const round = (time: number): number => (lapSec === undefined ? time : (time + lapSec) % lapSec)
  const moments = path.points.flatMap(({ timeSec }) => [round(timeSec - sec), timeSec])
  return {
    base: path.base,
    points: [...new Set(moments)]
      .sort((a, b) => a - b)
      .map((timeSec) => ({
        timeSec,
        value: Math.min(valueAt(path, timeSec), valueAt(path, round(timeSec + sec))),
        curve: 'exponential',
      })),
  }
}

/** A stroke that makes another part step back, and how long that part takes to come back from it. */
export interface DuckingStroke {
  readonly atSec: number
  readonly backSec: number
}

/** The strokes of these parts that one of them steps back for, in the order in which they fall. */
export function strokesFor(
  { by, back }: Duck,
  parts: readonly Pick<PlayedPart, 'part' | 'notes'>[],
  timeline: Timeline,
): DuckingStroke[] {
  const strokes = by.flatMap((leader) =>
    (parts.find(({ part }) => part.name === leader.part)?.notes ?? [])
      .filter(({ note }) => leader.note === undefined || note === leader.note)
      .map(({ atSec, beat }) => ({
        atSec,
        backSec: timeline.secondsAt(beat + back) - timeline.secondsAt(beat),
      })),
  )
  // The notes of one part come in order, and those of another begin anew.
  return by.length > 1 ? strokes.sort((a, b) => a.atSec - b.atSec) : strokes
}

/** The parts that one steps back for, each named once, for a message: `"keys" and "drums"`. */
export const leadersOf = ({ by }: Duck): string =>
  listed([...new Set(by.map(({ part }) => quoted(part)))])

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
