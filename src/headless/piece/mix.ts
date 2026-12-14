// The mix of a piece whose sounds are made: how loud each part is, and all of
// them together through the score's renderer, up to where the piece ends or
// comes back to its start.

import { type PlanarAudio } from '../../core/render/encode'
import { bounceOnTime, type HeadlessRenderOptions } from '../render'
import { scoreOf, type Window } from './compile'
import { fade, rungOut } from './ends'
import { joined } from './join'
import { strokesFor, valueOver } from './lanes'
import { balance, powerOver } from './levels'
import { type PlayedPart } from './perform'
import { type PreparedPiece } from './prepare'
import { gainOf, HOP_SEC } from './series'
import { correctionOf, type Trial, trialOf } from './spaces'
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

/** A part that plays something, made into sound. */
export interface MadePart extends PlayedPart {
  readonly sounds: readonly PlacedStretch[]
  /** What is rendered to hear it in each space it is sent to, by the name of the space. */
  readonly trials: ReadonlyMap<string, Trial>
}

/** A part that is set in the mix. */
export interface SoundingPart extends MadePart {
  /** What puts it where its role belongs, before its own level. */
  readonly gain: number
  /** What makes each space it is sent to give back as much as it is sent, before the level of the send. */
  readonly wet: ReadonlyMap<string, number>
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

/** The parts with their sounds. */
export function madeInto(
  { parts, spaces, piece, sampleRate }: PreparedPiece,
  made: Made,
): MadePart[] {
  return parts.map(({ played, work }) => {
    const sounds = work.map((one) => ({ at: one.stretch.at, key: one.key, made: made(one) }))
    const trials = spaces.flatMap((space) => {
      if (!played.part.sends.has(space.name)) return []
      const trial = trialOf(space, sounds, sampleRate, piece.seed)
      return trial ? [[space.name, trial] as const] : []
    })
    return { ...played, sounds, trials: new Map(trials) }
  })
}

/** Sets them in the mix: each as loud as its role has it, and each in its spaces as it asks for. */
export function setInMix(
  prepared: PreparedPiece,
  parts: readonly MadePart[],
  made: Made,
): SoundingPart[] {
  const { courses, sampleRate, lap } = prepared
  const hops = Math.ceil((lap ?? endOf(prepared, parts)) / sampleRate / HOP_SEC)
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  const gains = balance(
    parts.map(({ part, sounds }) => ({
      ...{ role: part.role, level: part.level },
      power: powerOver(
        hops,
        sounds.map((each) => ({ atSec: each.at / sampleRate, heard: each.made })),
        valueOver(courses, { kind: 'pan', of: part.name }, part.pan, lapSec),
        lap !== undefined,
      ),
    })),
  )
  return parts.map((each, index) => ({
    ...each,
    gain: gains[index],
    wet: new Map(
      [...each.trials].map(([space, trial]) => [space, gainOf(correctionOf(trial, made(trial)))]),
    ),
  }))
}

/** All of it together, from its first frame to where it has ended, or one round of it. */
export async function mixOf(
  prepared: PreparedPiece,
  parts: readonly SoundingPart[],
  run: HeadlessRenderOptions,
): Promise<PlanarAudio> {
  const { piece, timeline, sampleRate, lap, courses, spaces } = prepared
  const tail = Math.round(TAIL_SEC * sampleRate)
  const over = Math.round(JOIN_SEC * sampleRate)
  // A piece that loops is taken up before its start, so that what its spaces
  // still hold of its end is heard there, and goes on past its end for the join.
  const window: Window =
    lap === undefined
      ? {
          ...{ sampleRate, from: 0 },
          frames:
            endOf(prepared, parts) + (spaces.length + piece.mix.effects.length > 0 ? tail : 0),
        }
      : { sampleRate, from: -tail, frames: tail + lap + over, lap }
  const score = scoreOf(
    piece,
    parts.map(({ part, gain, wet, sounds }) => ({
      ...{ part, gain, wet },
      sounds: sounds.map(({ at, key, made: sound }) => ({
        ...{ at, source: key, frames: lengthOf(sound) },
      })),
      strokes: part.duck
        ? strokesFor(
            part.duck,
            parts.find((other) => other.part.name === part.duck?.by)?.notes ?? [],
            timeline,
          )
        : [],
    })),
    spaces,
    courses,
    window,
  )
  const audioOf = new Map(
    parts.flatMap(({ sounds }) => sounds.map((each) => [each.key, each.made.audio] as const)),
  )
  const { channels } = await bounceOnTime(score, {
    ...{ ...run, sampleRate, seed: piece.seed, durationSec: window.frames / sampleRate },
    sources: ({ id }) => audioOf.get(id),
  })
  if (lap === undefined) return { sampleRate, channels: ended(channels, prepared) }
  const round = channels.map((channel) => channel.subarray(tail))
  return { sampleRate, channels: joined(round, lap, over) }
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
