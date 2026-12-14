// What moves while a piece plays, in seconds over the whole of it. A
// document writes a move inside a section. Here a control has one course from
// the start to the end: the way it goes where a section moves it, and what
// the part says it is everywhere else.

import { type Breakpoint, ParamLane, segmentValue } from '../../core/automation/ParamLane'
import { patchDeviceParams } from '../../core/devices/patch'
import { type KnownDevices } from '../devices'
import { type Duck, type MoveTarget, MIX, type Piece } from './format'
import { type PlayedNote } from './perform'
import { gainOf } from './series'
import { type Timeline } from './timeline'

/** How long a control takes from one value to another where a section ends and the next has it elsewhere. */
const JUMP_SEC = 0.005
/** How long a part that steps back takes to be down. */
const DIP_SEC = 0.005

/** Where a control goes over the whole piece. */
export interface Course {
  readonly target: MoveTarget
  /** What it is where nothing moves it. A level is a gain here, and `level` 0 in a document is 1. */
  readonly base: number
  readonly points: readonly Breakpoint[]
}

/** What tells one target from another. */
export function targetName(target: MoveTarget): string {
  const which = target.kind === 'control' ? [target.device, target.control] : []
  return [target.of, target.kind, ...which].join('\n')
}

/** Every control that some section moves, with where it goes. */
export function coursesOf(piece: Piece, timeline: Timeline, known: KnownDevices): Course[] {
  const moved = new Map(
    piece.form.flatMap(({ moves }) =>
      moves.map(({ target }) => [targetName(target), target] as const),
    ),
  )
  return [...moved].map(([name, target]) => {
    const { base, exponential } = atRest(target, piece, known)
    const curve = exponential ? 'exponential' : 'linear'
    const points = timeline.places.flatMap(({ section, beat, beats, startSec, endSec }) => {
      const move = section.moves.find((each) => targetName(each.target) === name)
      const values = move?.values.map(target.kind === 'level' ? gainOf : Number) ?? [base]
      const ends = values.length === 1 ? [values[0], values[0]] : values
      const arrives = Math.max(startSec, endSec - JUMP_SEC)
      return ends.map((value, index): Breakpoint => {
        const along = index / (ends.length - 1)
        const timeSec = along === 1 ? arrives : timeline.secondsAt(beat + along * beats)
        return { timeSec: Math.min(arrives, timeSec), value, curve }
      })
    })
    return { target, base, points: withoutRests(points) }
  })
}

/** What a control is where no section moves it, and whether it is heard in steps of its size. */
function atRest(
  target: MoveTarget,
  { parts, spaces, mix }: Piece,
  known: KnownDevices,
): { base: number; exponential: boolean } {
  const part = parts.find(({ name }) => name === target.of)
  const space = spaces.find(({ name }) => name === target.of)
  if (target.kind !== 'control') {
    if (target.kind === 'pan') return { base: part?.pan ?? 0, exponential: false }
    const level = target.of === MIX ? 0 : (part ?? space)?.level
    return { base: gainOf(level ?? 0), exponential: true }
  }
  const { device: index, control } = target
  const ofSound = part?.sound.plays.kind === 'instrument' ? part.sound.plays.patch : undefined
  const devices = part
    ? [ofSound?.instrument, ...(ofSound?.effects ?? []), ...part.effects]
    : (space?.devices ?? mix.effects)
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

/** Points repeated round after round, as far as it takes to reach from `fromSec` to `toSec`. */
function rounds(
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
  { base, points }: Pick<Course, 'base' | 'points'>,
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

/** What a control is at each second of the piece: where its course has it, or `base` where none moves it. */
export function valueOver(
  courses: readonly Course[],
  target: MoveTarget,
  base: number,
  lapSec?: number,
): (sec: number) => number {
  const name = targetName(target)
  const course = courses.find((each) => targetName(each.target) === name)
  if (!course) return () => base
  const lane = new ParamLane({ breakpoints: course.points })
  return (sec) => lane.valueAt(lapSec === undefined ? sec : sec % lapSec)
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
