// A piece as a score: a track for each part with its sounds on it, a return
// for each space, and a lane for everything that moves. The score's own
// renderer mixes it, as it mixes any other. The effects of a part are in its
// sounds already.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type Clip } from '../../core/clips/Clip'
import { type PatchDevice } from '../../core/devices/patch'
import {
  createScore,
  defaultStrip,
  MASTER_OWNER,
  masterDestination,
  type ParamTarget,
  type Score,
  type ScoreDevice,
  type ScoreLane,
  type ScoreReturn,
  type ScoreTrack,
} from '../../score/schema'
import { clipOf, scoreDevice } from './chain'
import { MIX, type Piece, type PiecePart, type PieceSpace } from './format'
import { between, type Course, duckingOf, type DuckingStroke } from './lanes'
import { gainOf } from './series'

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
  /** What puts it where it belongs, before its own level. */
  readonly gain: number
  /** What makes each space it is sent to give back as much as it is sent, before the level of the send. */
  readonly wet: ReadonlyMap<string, number>
  readonly sounds: readonly PlacedSound[]
  /** The strokes it steps back for. */
  readonly strokes: readonly DuckingStroke[]
}

/** The frames of a piece that a score plays. Those of one that loops, `lap` frames long, go on both ways. */
export interface Window {
  readonly sampleRate: number
  readonly from: number
  readonly frames: number
  readonly lap?: number
}

/** The score of what is heard in `window`. Its own time begins where the window does. */
export function scoreOf(
  piece: Piece,
  parts: readonly SetPart[],
  spaces: readonly PieceSpace[],
  courses: readonly Course[],
  window: Window,
): Score {
  const { sampleRate, from, frames, lap } = window
  const gains = new Map(parts.map(({ part, gain }) => [part.name, gain]))
  const span = [
    from / sampleRate,
    (from + frames) / sampleRate,
    lap === undefined ? undefined : lap / sampleRate,
  ] as const
  const lanes: { target: ParamTarget; breakpoints: Breakpoint[] }[] = [
    ...courses.flatMap((course) => {
      const target = scoreTarget(course, parts)
      const scale = course.target.kind === 'level' ? (gains.get(course.target.of) ?? 1) : 1
      const points = between(course, ...span)
      return target
        ? [{ target, breakpoints: points.map((each) => ({ ...each, value: each.value * scale })) }]
        : []
    }),
    ...parts.map(({ part: { name, duck }, strokes }) => ({
      target: { kind: 'strip', owner: trackId(name), param: 'inputGain' } as const,
      breakpoints: duck ? duckingOf(duck.down, strokes, ...span) : [],
    })),
  ]
  return {
    ...createScore({ id: 'piece', name: piece.title }),
    master: { level: 1, inserts: devicesOf(MIX, piece.mix.effects) },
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
    tracks: parts.map((each) => trackOf(each, window)),
    returns: spaces.map(returnOf),
    lanes: lanes.flatMap(({ target, breakpoints }, index): ScoreLane[] =>
      breakpoints.length > 0 ? [{ id: `lane-${index}`, target, breakpoints }] : [],
    ),
  }
}

const trackId = (part: string): string => `part:${part}`
const returnId = (space: string): string => `space:${space}`
const deviceId = (of: string, index: number): string => `device:${of}:${index}`

const devicesOf = (of: string, devices: readonly PatchDevice[]): ScoreDevice[] =>
  devices.map((device, index) => scoreDevice(deviceId(of, index), device))

/** Where the score has what a course moves. A control of a part has no place there: it is in the part's sounds. */
function scoreTarget({ target }: Course, parts: readonly SetPart[]): ParamTarget | undefined {
  const { of } = target
  const isPart = parts.some(({ part }) => part.name === of)
  if (target.kind === 'control') {
    if (isPart) return undefined
    return { kind: 'device', device: deviceId(of, target.device), param: target.control }
  }
  const owner = of === MIX ? MASTER_OWNER : isPart ? trackId(of) : returnId(of)
  return { kind: 'strip', owner, param: target.kind }
}

function trackOf({ part, gain, wet, sounds }: SetPart, window: Window): ScoreTrack {
  const { name, level, pan, sends } = part
  return {
    ...{ kind: 'audio', id: trackId(name), name, destination: masterDestination() },
    strip: defaultStrip({
      level: gain * gainOf(level),
      pan,
      sends: [...sends].map(([space, db]) => ({
        target: returnId(space),
        level: gainOf(db) * (wet.get(space) ?? 1),
      })),
    }),
    clips: sounds.flatMap((sound, index) => clipsOf(`${name}:${index}`, sound, window)),
  }
}

function returnOf({ name, devices, level }: PieceSpace): ScoreReturn {
  const [device, ...inserts] = devicesOf(name, devices)
  return {
    ...{ id: returnId(name), name, destination: masterDestination(), device },
    strip: defaultStrip({ level: gainOf(level), inserts }),
  }
}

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
