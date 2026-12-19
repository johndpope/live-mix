// The mix of a piece whose sounds are made: how loud each part is, and all of
// them together through the score's renderer, up to where the piece ends or
// comes back to its start.

import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun } from '../jobs'
import { bounceOnTime, type BounceScoreOptions, type HeadlessRenderOptions } from '../render'
import {
  scoreBehind,
  scoreOf,
  type SetGroup,
  type SetPart,
  type Setting,
  tickOf,
  type Window,
} from './compile'
import { REST_SEC } from './chain'
import { fade, rungOut } from './ends'
import { type GroupTrial, groupTrialOf, setGroup } from './groups'
import { joined } from './join'
import { fallsOf, type Knock } from './knock'
import { strokesFor, valueOver } from './lanes'
import { balance, drumsOf, levelInGroup, peakOver, powerOver } from './levels'
import { type PlayedPart } from './perform'
import { type PreparedPiece } from './prepare'
import { gainOf, hear, HOP_SEC, loudnessOf } from './series'
import { setInSpace, type Trial, trialOf } from './spaces'
import { type RenderedStretch } from './stretch-job'
import { JOIN_SEC, TAIL_SEC } from './stretches'
import { type Asked } from './work'

/** A piece is over once it stays this far under the loudest it was, in dB. */
const OVER_DB = 60

/** What was made of something that was asked for. */
export type Made = (asked: Asked) => RenderedStretch

/** A sound of a part at its place. */
export interface PlacedStretch {
  /** The frame of the piece it begins on. */
  readonly at: number
  /** What it was asked for by: two that sound the same have one. */
  readonly key: string
  readonly made: RenderedStretch
}

/** A part that plays something, made into sound and heard. */
export interface MadePart extends PlayedPart {
  readonly sounds: readonly PlacedStretch[]
  /** Its power in each tenth of a second of the piece. */
  readonly power: Float64Array
  /** What puts it where its role belongs, before its own level and that of its group. */
  readonly gain: number
  /** What is rendered to hear it in each space it is sent to, by the name of the space. */
  readonly trials: ReadonlyMap<string, Trial>
}

/** A part that is set in the mix. */
export interface SoundingPart extends MadePart {
  /** What makes each space it is sent to give back as much as it is sent, before the level of the send. */
  readonly wet: ReadonlyMap<string, number>
  /** How much of it each of them gives back so many tenths of a second later, before the level of the space. */
  readonly back: ReadonlyMap<string, Float64Array>
  /**
   * As much in all, but when it comes is told by a knock on the space, where the
   * part itself cannot tell it. Empty where only the sound was wanted.
   */
  readonly falls: ReadonlyMap<string, Float64Array>
  /** The group it goes through, as that is set in the mix. */
  readonly within?: SetGroup
}

const lengthOf = ({ audio }: RenderedStretch): number => audio.channels[0].length

/** The frame after the last one that any part sounds on, or after the last bar. */
const endOf = (
  { timeline, sampleRate }: PreparedPiece,
  parts: readonly { readonly sounds: readonly PlacedStretch[] }[],
): number =>
  Math.max(
    Math.ceil(timeline.seconds * sampleRate),
    ...parts.flatMap(({ sounds }) => sounds.map(({ at, made }) => at + lengthOf(made))),
  )

/** The parts with their sounds, each as loud as its role has it. */
export function madeInto(prepared: PreparedPiece, made: Made): MadePart[] {
  const { piece, groups, spaces, courses, sampleRate, lap } = prepared
  const parts = prepared.parts.map(({ played, work }) => ({
    ...played,
    sounds: work.map((one) => ({ at: one.stretch.at, key: one.key, made: made(one) })),
  }))
  const hops = Math.ceil((lap ?? endOf(prepared, parts)) / sampleRate / HOP_SEC)
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const heard = parts.map((each) => {
    const { part, sounds } = each
    const panAt = valueOver(courses, { kind: 'pan', of: part.name }, part.pan, lapSec)
    const placed = sounds.map(({ at, made: its }) => ({ atSec: at / sampleRate, heard: its }))
    return {
      role: part.role,
      level: levelInGroup(part, groups),
      power: powerOver(hops, placed, panAt, lap !== undefined),
      // What a part repeats is one sound at several places.
      peak: peakOver(hops, new Set(sounds.map(({ made: { audio } }) => audio)), panAt),
      drums: drumsOf(each),
    }
  })
  const gains = balance(heard)
  return parts.map((each, index) => {
    const trials = spaces.flatMap((space) => {
      if (!each.part.sends.has(space.name)) return []
      const trial = trialOf(space, each.sounds, sampleRate, piece.seed)
      return trial ? [[space.name, trial] as const] : []
    })
    const { power } = heard[index]
    return { ...each, power, gain: gains[index], trials: new Map(trials) }
  })
}

/** What has to be rendered to hear each group behind its effects. The parts of one are put together for it here. */
export async function groupTrials(
  prepared: PreparedPiece,
  parts: readonly MadePart[],
  run: JobRun,
): Promise<GroupTrial[]> {
  const { groups, courses, sampleRate, lap } = prepared
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const set = setParts(prepared, parts)
  const trials: GroupTrial[] = []
  for (const group of groups) {
    const isIn = ({ part }: Pick<SetPart, 'part'>): boolean => part.group === group.name
    const power = new Float64Array(parts[0].power.length)
    for (const { part, gain, power: own } of parts.filter(isIn)) {
      const target = { kind: 'level', of: part.name } as const
      const levelAt = valueOver(courses, target, gainOf(part.level), lapSec)
      for (let n = 0; n < power.length; n += 1) {
        power[n] += own[n] * (gain * levelAt((n + 0.5) * HOP_SEC)) ** 2
      }
    }
    const playing = { group, parts: set.filter(isIn), power, audioOf: audioIn(parts) }
    const trial = await groupTrialOf(playing, prepared, run)
    if (trial) trials.push(trial)
  }
  return trials
}

/** Sets the parts in the mix: each in its spaces as it asks for, and in its group, whose effects make it neither louder nor softer. */
export function setInMix(
  { groups }: PreparedPiece,
  parts: readonly MadePart[],
  trials: readonly GroupTrial[],
  made: Made,
  knocks: ReadonlyMap<string, Knock> = new Map(),
): SoundingPart[] {
  const set = new Map(
    groups.map((group) => {
      const trial = trials.find((each) => each.group === group)
      const still = { group, into: 1, back: { base: 1, points: [] } }
      return [group.name, trial ? setGroup(trial, made) : still] as const
    }),
  )
  return parts.map((each) => {
    const wet = new Map<string, number>()
    const back = new Map<string, Float64Array>()
    const falls = new Map<string, Float64Array>()
    for (const [space, trial] of each.trials) {
      const its = setInSpace(trial, made(trial), each.part.sends.get(space) ?? 0)
      wet.set(space, its.turned)
      back.set(space, its.back)
      const knock = knocks.get(space)
      if (knock) falls.set(space, fallsOf(trial, its.back, { knock, heard: made(knock) }))
    }
    const within = each.part.group === undefined ? undefined : set.get(each.part.group)
    return { ...each, wet, back, falls, within }
  })
}

/** The parts as a score has them. */
function setParts(
  { timeline }: PreparedPiece,
  parts: readonly (MadePart & Partial<Pick<SoundingPart, 'wet'>>)[],
): SetPart[] {
  return parts.map(({ part, gain, wet = new Map<string, number>(), sounds }) => ({
    ...{ part, gain, wet },
    sounds: sounds.map(({ at, key, made }) => ({ at, source: key, frames: lengthOf(made) })),
    strokes: part.duck ? strokesFor(part.duck, parts, timeline) : [],
  }))
}

/** The sounds of the parts by what they were asked for. */
function audioIn(parts: readonly MadePart[]): (source: string) => PlanarAudio | undefined {
  const audio = new Map(
    parts.flatMap(({ sounds }) => sounds.map(({ key, made }) => [key, made.audio] as const)),
  )
  return (source) => audio.get(source)
}

/** A mix, and what all of it was turned up by on its way to its effects. */
export interface MixedPiece extends PlanarAudio {
  readonly up: number
}

/** All of it together, from its first frame to where it has ended, or one round of it. */
export async function mixOf(
  prepared: PreparedPiece,
  parts: readonly SoundingPart[],
  run: HeadlessRenderOptions,
): Promise<MixedPiece> {
  const { piece, sampleRate, lap, spaces } = prepared
  const groups = new Map(
    parts.flatMap(({ within }) => (within ? [[within.group.name, within] as const] : [])),
  )
  const devices = [...groups.values()].flatMap(({ group }) => group.effects)
  const rings = spaces.length + piece.mix.effects.length + devices.length > 0
  const framesOf = (sec: number): number => Math.round(sec * sampleRate)
  const over = framesOf(JOIN_SEC)
  // A piece that loops is taken up before its start, so that what its spaces
  // still hold of its end is heard there, and goes on past its end for the join.
  const [lead, frames] =
    lap === undefined
      ? [rings ? framesOf(REST_SEC) : 0, endOf(prepared, parts) + (rings ? framesOf(TAIL_SEC) : 0)]
      : [framesOf(TAIL_SEC), lap + over]
  const window: Window = { sampleRate, from: -lead, frames: lead + frames, lap }
  const setting = { parts: setParts(prepared, parts), groups: [...groups.values()], spaces }
  const audioOf = audioIn(parts)
  const { channels, up } = await mixedIn(window, setting, prepared, {
    ...{ ...run, sampleRate, seed: piece.seed, durationSec: window.frames / sampleRate },
    sources: ({ id }) => audioOf(id),
  })
  const heard = channels.map((channel) => channel.subarray(lead))
  return {
    ...{ sampleRate, up },
    channels: lap === undefined ? ended(heard, prepared) : joined(heard, lap, over),
  }
}

/**
 * What is heard in a window. Where the mix says in `into` how loud it comes to
 * its effects, it is made without them first and turned up to that, whatever
 * moves its levels, its spaces and its groups have made of it.
 */
async function mixedIn(
  window: Window,
  setting: Omit<Setting, 'effects'>,
  { piece, courses }: PreparedPiece,
  { onProgress, ...options }: BounceScoreOptions,
): Promise<MixedPiece> {
  const { effects, into } = piece.mix
  const isHeardFirst = into !== undefined && effects.length > 0
  const first = { ...setting, effects: isHeardFirst ? [] : effects }
  const all = await bounceOnTime(scoreOf(first, courses, window), {
    ...options,
    tickSec: tickOf(first, courses),
    onProgress: isHeardFirst ? (done) => onProgress?.(done / 2) : onProgress,
  })
  if (!isHeardFirst) return { ...all, up: 1 }

  // Of a piece that loops one round counts, and nothing of how it is taken up.
  const { from, lap } = window
  const [start, end] = [-from, lap === undefined ? undefined : lap - from]
  const channels = all.channels.map((channel) => channel.subarray(start, end))
  const loudness = loudnessOf(hear({ ...all, channels }).power)
  const up = Number.isFinite(loudness) ? gainOf(into - loudness) : 1
  const behind = await bounceOnTime(scoreBehind({ effects, up }, courses, window), {
    ...options,
    tickSec: tickOf({ groups: [], spaces: [], effects }, courses),
    sources: () => all,
    onProgress: (done) => onProgress?.((1 + done) / 2),
  })
  return { ...behind, up }
}

/** From how a piece that does not loop comes in to where it has rung out, or is faded out. */
function ended(
  channels: readonly Float32Array[],
  { piece: { mix }, timeline, sampleRate }: PreparedPiece,
): Float32Array[] {
  const { beats, pickup } = timeline
  const frameOf = (beat: number): number => Math.round(timeline.secondsAt(beat) * sampleRate)
  const end = frameOf(beats)
  const out = mix.fadeOut > 0
  const kept = out
    ? channels.map((channel) => channel.slice(0, end))
    : rungOut(channels, sampleRate, OVER_DB)
  fade(kept, frameOf(mix.fadeIn - pickup), out ? end - frameOf(beats - mix.fadeOut) : 0)
  return kept
}
