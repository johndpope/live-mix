// A piece as a score: a track for each part with its sounds on it, a group
// for each group it has, a return for each space, and a lane for everything
// that moves. The score's own renderer mixes it, as it mixes any other. The
// effects of a part are in its sounds already.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type Clip } from '../../core/clips/Clip'
import { type PatchDevice } from '../../core/devices/patch'
import { isWasmDescriptor } from '../../dsp/descriptor'
import { describeStockWasmDevice } from '../../dsp/registry'
import {
  createScore,
  defaultStrip,
  groupDestination,
  MASTER_OWNER,
  masterDestination,
  type Score,
  type ScoreDevice,
  type ScoreGroup,
  type ScoreLane,
  type ScoreReturn,
  type ScoreTrack,
  type StripParam,
} from '../../score/schema'
import { clipOf, livesInContext, scoreDevice } from './chain'
import { MIX, type PieceGroup, type PiecePart, type PieceSpace } from './format'
import {
  between,
  type Course,
  downSooner,
  duckingOf,
  type DuckingStroke,
  inAll,
  JUMP_SEC,
  later,
  type Path,
  pathOf,
  undone,
} from './lanes'
import { gainOf } from './series'
import { followsSec, tickFor } from './ticks'

/** A sound of a part, at its place. */
export interface PlacedSound {
  /** What the score knows it by. Two stretches that sound the same play one. */
  readonly source: string
  /** The frame of the piece it begins on, and how many it has. */
  readonly at: number
  readonly frames: number
}

/** A part once its sounds were heard. */
export interface SetPart {
  readonly part: PiecePart
  /** What puts it where it belongs, before its own level and that of its group. */
  readonly gain: number
  /** What makes each space it is sent to give back as much as it is sent, before the level of the send. */
  readonly wet: ReadonlyMap<string, number>
  readonly sounds: readonly PlacedSound[]
  /** The strokes it steps back for. */
  readonly strokes: readonly DuckingStroke[]
}

/** A group once its parts were heard together. */
export interface SetGroup {
  readonly group: PieceGroup
  /** What brings its parts to how loud its effects are to meet them, and what comes out of those back to where the parts were. */
  readonly into: number
  readonly back: Path
  /** What all of that makes of its power in each band. Absent where it goes through no effect. */
  readonly bands?: readonly Path[]
}

/** All that a score is made of. A part whose group is not among the `groups` goes to the whole. */
export interface Setting {
  readonly parts: readonly SetPart[]
  readonly groups: readonly SetGroup[]
  readonly spaces: readonly PieceSpace[]
  /** The effects of the whole, and what all of it is turned up by on its way to them (default 1). */
  readonly effects: readonly PatchDevice[]
  readonly up?: number
}

/** The frames of a piece that a score plays. Those of one that loops, `lap` frames long, go on both ways. */
export interface Window {
  readonly sampleRate: number
  readonly from: number
  readonly frames: number
  readonly lap?: number
}

/** How long a tick of the clock has to be, so that the compiled devices of a mix follow what moves them. */
export function tickOf(
  { groups, spaces, effects }: Omit<Setting, 'parts'>,
  courses: readonly Course[],
): number {
  const ticks = [
    ...groups.map(({ group }) => [group.name, group.effects] as const),
    ...spaces.map(({ name, devices }) => [name, devices] as const),
    [MIX, effects] as const,
  ].map(([of, devices]) =>
    tickFor(
      devices,
      courses.filter(({ target }) => target.of === of),
    ),
  )
  return Math.min(...ticks)
}

/** The score of what is heard in `window`. Its own time begins where the window does. */
export function scoreOf(
  { parts, groups, spaces, effects, up = 1 }: Setting,
  courses: readonly Course[],
  window: Window,
): Score {
  const { sampleRate, from, frames, lap } = window
  const span = [
    from / sampleRate,
    (from + frames) / sampleRate,
    lap === undefined ? undefined : lap / sampleRate,
  ] as const
  const follows = followsSec(tickOf({ groups, spaces, effects }, courses))
  const lanes: ScoreLane[] = []
  const move = (target: ScoreLane['target'], breakpoints: Breakpoint[]): void => {
    if (breakpoints.length > 0) lanes.push({ id: `lane-${lanes.length}`, target, breakpoints })
  }
  /** What a strip is set to, with a lane for it where it moves. It waits for a sound that comes `late`. */
  const set = (owner: string, param: StripParam, path: Path, late = 0): number => {
    move({ kind: 'strip', owner, param }, between(later(path, late), ...span))
    return path.base
  }
  const levelOf = (of: string, level: number): Path =>
    pathOf(courses, { kind: 'level', of }, gainOf(level))
  /** Devices that stand in the mix, with a lane for each of their controls that moves. Sound comes to them `late`. */
  const devicesOf = (of: string, devices: readonly PatchDevice[], late = 0): ScoreDevice[] =>
    devices.map((device, index) => {
      const id = `device:${of}:${index}`
      const early = livesInContext(device) ? 0 : follows
      const wait = late + latencyOf(devices.slice(0, index), sampleRate) - early
      for (const { target, ...path } of courses) {
        if (target.kind !== 'control' || target.of !== of || target.device !== index) continue
        const breakpoints = between(later(path, wait), ...span)
        move({ kind: 'device', device: id, param: target.control }, breakpoints)
      }
      return scoreDevice(id, device)
    })

  const tracks = parts.map(({ part, gain, wet, sounds, strokes }): ScoreTrack => {
    const { name, level, pan, sends, duck } = part
    const id = `part:${name}`
    const group = groups.find(({ group: each }) => each.name === part.group)?.group
    // The level of its group is on it as well, so that the spaces it is sent to hear of it.
    const levels = [levelOf(name, level), ...(group ? [levelOf(group.name, group.level)] : [])]
    if (duck) {
      const breakpoints = duckingOf(duck.down, strokes, ...span)
      move({ kind: 'strip', owner: id, param: 'inputGain' }, breakpoints)
    }
    return {
      ...{ kind: 'audio', id, name },
      destination: group ? groupDestination(groupId(group.name)) : masterDestination(),
      strip: defaultStrip({
        level: set(id, 'level', inAll(gain, ...levels)),
        pan: set(id, 'pan', pathOf(courses, { kind: 'pan', of: name }, pan)),
        sends: [...sends].map(([space, db]) => ({
          target: returnId(space),
          level: gainOf(db) * (wet.get(space) ?? 1),
        })),
      }),
      clips: sounds.flatMap((sound, index) => clipsOf(`${name}:${index}`, sound, window)),
    }
  })
  const buses = groups.map(({ group: { name, effects: own, level }, into, back }): ScoreGroup => {
    const id = groupId(name)
    const bus = { id, name, destination: masterDestination() }
    if (own.length === 0) return { ...bus, strip: defaultStrip() }
    // Its effects meet its parts as loud as ever, however far its level turns those down.
    const moved = levelOf(name, level)
    const isSlow = courses.some(
      ({ target }) =>
        target.kind === 'control' && target.of === name && !livesInContext(own[target.device]),
    )
    // While one of them is on its way, the group is as loud as it is at the softer end: at the
    // other it would be too loud.
    const behind = isSlow ? downSooner(back, follows + JUMP_SEC, span[2]) : back
    return {
      ...bus,
      strip: defaultStrip({
        inputGain: set(id, 'inputGain', inAll(into, undone(moved))),
        inserts: devicesOf(name, own),
        level: set(id, 'level', inAll(1, behind, moved), latencyOf(own, sampleRate)),
      }),
    }
  })
  const returns = spaces.map(({ name, devices, level }): ScoreReturn => {
    const id = returnId(name)
    const [device, ...inserts] = devicesOf(name, devices)
    return {
      ...{ id, name, destination: masterDestination(), device },
      strip: defaultStrip({
        level: set(id, 'level', levelOf(name, level), latencyOf(devices, sampleRate)),
        inserts,
      }),
    }
  })
  // All that comes into the whole waits for the latest of it.
  const before = [
    ...groups.map(({ group }) => group.effects),
    ...spaces.map((each) => each.devices),
  ]
  const late = Math.max(0, ...before.map((devices) => latencyOf(devices, sampleRate)))
  return {
    ...createScore({ id: 'piece' }),
    master: {
      level: set(MASTER_OWNER, 'level', inAll(up, levelOf(MIX, 0)), late),
      inserts: devicesOf(MIX, effects, late),
    },
    sources: [
      ...new Map(
        parts.flatMap(({ sounds }) =>
          sounds.map(
            ({ source, frames: length }) =>
              [source, { id: source, durationSec: length / sampleRate }] as const,
          ),
        ),
      ).values(),
    ],
    ...{ tracks, groups: buses, returns, lanes },
  }
}

/** What a mix is called that was made without its effects. */
const BARE = 'bare'

/**
 * The score of a mix that was made without its effects from the start of the
 * window on, and goes through them now with all that moves in them. What
 * moves its level is in it already.
 */
export function scoreBehind(
  { effects, up }: Pick<Setting, 'effects' | 'up'>,
  courses: readonly Course[],
  window: Window,
): Score {
  const durationSec = window.frames / window.sampleRate
  const controls = courses.filter(({ target }) => target.kind === 'control')
  return {
    ...scoreOf({ parts: [], groups: [], spaces: [], effects, up }, controls, window),
    sources: [{ id: BARE, durationSec }],
    tracks: [
      {
        ...{ kind: 'audio', id: BARE, name: BARE, destination: masterDestination() },
        strip: defaultStrip(),
        clips: [clipOf(BARE, BARE, 0, durationSec)],
      },
    ],
  }
}

/** How many seconds late a sound comes out of some devices. What moves behind them waits as long for it. */
const latencyOf = (devices: readonly PatchDevice[], sampleRate: number): number =>
  devices.reduce((sum, { deviceId }) => {
    const device = describeStockWasmDevice(deviceId)
    if (!device || !isWasmDescriptor(device)) return sum
    const { latencySamples, latencySec = 0 } = device.definition
    return sum + (latencySamples ? latencySamples(sampleRate) / sampleRate : latencySec)
  }, 0)

const groupId = (group: string): string => `group:${group}`
const returnId = (space: string): string => `space:${space}`

/** A sound wherever it is heard in the window: once, or each time a piece that loops comes to it. */
function clipsOf(
  id: string,
  { source, at, frames }: PlacedSound,
  { sampleRate, from, frames: length, lap }: Window,
): Clip[] {
  const clips: Clip[] = []
  const round = lap ?? Infinity
  // The first of them that has not ended before the window begins.
  const first = lap === undefined ? 0 : Math.floor((from - at - frames) / lap + 1) * lap
  for (let start = at + first - from; start < length; start += round) {
    const skipped = Math.max(0, -start)
    if (skipped >= frames) continue
    clips.push(
      clipOf(
        `${id}:${clips.length}`,
        source,
        (start + skipped) / sampleRate,
        (frames - skipped) / sampleRate,
        skipped / sampleRate,
      ),
    )
  }
  return clips
}
