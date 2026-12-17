// The mix of a piece whose sounds are made: how loud each part is, and all of
// them together through the score's renderer, up to where the piece ends or
// comes back to its start.

import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun } from '../jobs'
import { bounceOnTime, type HeadlessRenderOptions } from '../render'
import { scoreOf, type SetGroup, type SetPart, tickOf, type Window } from './compile'
import { REST_SEC } from './chain'
import { fade, rungOut } from './ends'
import { type GroupTrial, groupTrialOf, setGroup } from './groups'
import { joined } from './join'
import { MIX } from './format'
import { strokesFor, valueOver } from './lanes'
import { balance, levelInGroup, powerOver } from './levels'
import { type PlayedPart } from './perform'
import { type PreparedPiece } from './prepare'
import { gainOf, HOP_SEC, loudnessOf } from './series'
import { correctionOf, sharesBack, type Trial, trialOf } from './spaces'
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
  const heard = parts.map(({ part, sounds }) => ({
    role: part.role,
    level: levelInGroup(part, groups),
    power: powerOver(
      hops,
      sounds.map((each) => ({ atSec: each.at / sampleRate, heard: each.made })),
      valueOver(courses, { kind: 'pan', of: part.name }, part.pan, lapSec),
      lap !== undefined,
    ),
  }))
  const gains = balance(heard)
  const placed = parts.map(({ part }, index) => ({
    ...{ part, power: heard[index].power, gain: gains[index] },
  }))
  const up = upInto(prepared, placed)
  return parts.map((each, index) => {
    const trials = spaces.flatMap((space) => {
      if (!each.part.sends.has(space.name)) return []
      const trial = trialOf(space, each.sounds, sampleRate, piece.seed)
      return trial ? [[space.name, trial] as const] : []
    })
    const { power, gain } = placed[index]
    return { ...each, power, gain: gain * up, trials: new Map(trials) }
  })
}

/** A part as it is placed, before anything moves its level. */
type PlacedPart = Pick<MadePart, 'part' | 'power' | 'gain'>

/** The power of parts together in each tenth of a second, with what moves the level of each. */
function movedTogether(
  hops: number,
  parts: readonly PlacedPart[],
  { courses, sampleRate, lap }: PreparedPiece,
): Float64Array {
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const sum = new Float64Array(hops)
  for (const { part, gain, power } of parts) {
    const target = { kind: 'level', of: part.name } as const
    const levelAt = valueOver(courses, target, gainOf(part.level), lapSec)
    for (let n = 0; n < hops; n += 1) {
      sum[n] += power[n] * (gain * levelAt((n + 0.5) * HOP_SEC)) ** 2
    }
  }
  return sum
}

/**
 * What turns every part up, so that all of them come to the effects of the mix
 * as loud as it says in `into`, with what moves their levels on the way there.
 * 1 where it says nothing of that: their levels count as they are written then.
 */
function upInto(prepared: PreparedPiece, parts: readonly PlacedPart[]): number {
  const { piece, groups, courses, sampleRate, lap } = prepared
  const { into } = piece.mix
  if (into === undefined || parts.length === 0) return 1
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const ofMix = valueOver(courses, { kind: 'level', of: MIX }, 1, lapSec)
  const all = new Float64Array(parts[0].power.length)
  for (const group of [undefined, ...groups]) {
    const its = parts.filter(({ part }) => part.group === group?.name)
    const ofGroup = group
      ? valueOver(courses, { kind: 'level', of: group.name }, gainOf(group.level), lapSec)
      : () => 1
    movedTogether(all.length, its, prepared).forEach((power, n) => {
      const sec = (n + 0.5) * HOP_SEC
      all[n] += power * (ofGroup(sec) * ofMix(sec)) ** 2
    })
  }
  const loudness = loudnessOf(all)
  return Number.isFinite(loudness) ? gainOf(into - loudness) : 1
}

/** What has to be rendered to hear each group behind its effects. The parts of one are put together for it here. */
export async function groupTrials(
  prepared: PreparedPiece,
  parts: readonly MadePart[],
  run: JobRun,
): Promise<GroupTrial[]> {
  const { groups } = prepared
  const set = setParts(prepared, parts)
  const trials: GroupTrial[] = []
  for (const group of groups) {
    const isIn = ({ part }: Pick<SetPart, 'part'>): boolean => part.group === group.name
    const power = movedTogether(parts[0].power.length, parts.filter(isIn), prepared)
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
    for (const [space, trial] of each.trials) {
      const heard = made(trial)
      const turned = gainOf(correctionOf(trial, heard))
      const sent = gainOf(each.part.sends.get(space) ?? 0) * turned
      wet.set(space, turned)
      back.set(
        space,
        sharesBack(trial, heard).map((share) => share * sent * sent),
      )
    }
    const within = each.part.group === undefined ? undefined : set.get(each.part.group)
    return { ...each, wet, back, within }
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
    strokes: part.duck
      ? strokesFor(
          part.duck,
          parts.find((other) => other.part.name === part.duck?.by)?.notes ?? [],
          timeline,
        )
      : [],
  }))
}

/** The sounds of the parts by what they were asked for. */
function audioIn(parts: readonly MadePart[]): (source: string) => PlanarAudio | undefined {
  const audio = new Map(
    parts.flatMap(({ sounds }) => sounds.map(({ key, made }) => [key, made.audio] as const)),
  )
  return (source) => audio.get(source)
}

/** All of it together, from its first frame to where it has ended, or one round of it. */
export async function mixOf(
  prepared: PreparedPiece,
  parts: readonly SoundingPart[],
  run: HeadlessRenderOptions,
): Promise<PlanarAudio> {
  const { piece, sampleRate, lap, courses, spaces } = prepared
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
  const setting = {
    ...{ parts: setParts(prepared, parts), groups: [...groups.values()], spaces },
    effects: piece.mix.effects,
  }
  const audioOf = audioIn(parts)
  const { channels } = await bounceOnTime(scoreOf(setting, courses, window), {
    ...{ ...run, sampleRate, seed: piece.seed, durationSec: window.frames / sampleRate },
    tickSec: tickOf(setting, courses),
    sources: ({ id }) => audioOf(id),
  })
  const heard = channels.map((channel) => channel.subarray(lead))
  return {
    sampleRate,
    channels: lap === undefined ? ended(heard, prepared) : joined(heard, lap, over),
  }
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
