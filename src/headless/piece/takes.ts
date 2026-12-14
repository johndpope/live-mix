// The takes of a recording as a render needs them: at its rate and at the
// pitch that is asked for, or a loop of them as one round that is fitted to the
// piece, and each put where it sounds.

import { type PlanarAudio } from '../../core/render/encode'
import { fitLoop, type FitPlan, type LoopFacts, planFit } from '../../library/fit'
import { resample } from '../../separation/resample'
import { type MusicKey, plainKey } from '../music'

export type Channels = readonly Float32Array[]

/** The largest of the two whole rates a pitch is read at, and how far off it may be: a sixth of a cent. */
const LARGEST_RATE = 4096
const SAME_PITCH = 1e-4
/** Frames of a loop's other end it is given on each side while it is brought to another rate. */
const BESIDE = 4096

// --- What goes round ---------------------------------------------------------------

/** How a loop is brought to the tempo and the key it is held in, or why it cannot be. */
export const planLoop = (
  loop: LoopFacts,
  bpm: number,
  key: MusicKey | undefined,
): ReturnType<typeof planFit> => planFit(loop, { bpm, key: key ? plainKey(key) : null })

/** A loop with the way it is brought to the piece, and how long one round of it then is. */
export interface FittedLoop {
  readonly plan: FitPlan
  readonly seconds: number
  readonly hits: boolean
  /** How many seconds of its file make that round, where it rings on after them. */
  readonly of?: number
}

/** One round of something, and how many frames it is until the next begins, which need be no whole number. */
export interface Turn {
  readonly sound: Channels
  readonly span: number
}

/**
 * A loop that is fitted to the piece, as something that goes round. It is
 * fitted at the rate of its file: where a file does not go round, another rate
 * spreads the step, which then looks like a hit and is left.
 */
export function loopOf(
  { channels, sampleRate }: PlanarAudio,
  { plan, seconds, of = Infinity }: FittedLoop,
  onsetsSec: readonly number[],
  toRate: number,
): Turn {
  const round = channels.slice(0, 2).map((channel) => channel.subarray(0, of * sampleRate))
  const inRound = onsetsSec.filter((onset) => onset < of)
  const fitted = fitLoop(round, sampleRate, plan, { seconds }, inRound)
  return {
    sound: read({ channels: fitted, sampleRate }, 0, toRate, { goesRound: true }),
    span: seconds * toRate,
  }
}

/**
 * `frames` frames of something going round, from its frame `from` on, which
 * may be before its start. Each round begins on the frame nearest to where it
 * would.
 */
export function goRound({ sound, span }: Turn, frames: number, from = 0): Float32Array[] {
  return sound.map((channel) => {
    const voice = new Float32Array(frames)
    for (let round = Math.floor(from / span) - 1, at = 0; at < frames; round += 1) {
      const begins = Math.round(round * span) - from
      const next = Math.min(frames, Math.round((round + 1) * span) - from)
      for (let n = at; n < next; n += 1) voice[n] = channel[(n - begins) % channel.length]
      at = Math.max(at, next)
    }
    return voice
  })
}

// --- Reading and mixing -------------------------------------------------------------

/**
 * A take at the rate of the render, `semitones` higher and shorter by as much,
 * and no more than `most` frames of it. One that goes round has its other end
 * beside it while it is read.
 */
export function read(
  { channels, sampleRate }: PlanarAudio,
  semitones: number,
  toRate: number,
  { goesRound = false, most = Infinity }: { goesRound?: boolean; most?: number } = {},
): Channels {
  const [from, to] = ratesFor(sampleRate, toRate, semitones)
  const length = channels[0].length
  const made = Math.min(most, Math.max(1, Math.round((length * to) / from)))
  const sounds = channels.slice(0, 2)
  if (from === to) return sounds.map((channel) => channel.subarray(0, made))
  if (!goesRound) return sounds.map((channel) => resample(channel, from, to, made))
  // Whole turns of the two rates, so that what is dropped again is a whole number of frames.
  const turns = Math.ceil(BESIDE / from)
  const before = turns * from
  return sounds.map((channel) => {
    const beside = new Float32Array(before + length + BESIDE)
    for (let i = 0; i < beside.length; i += 1) {
      beside[i] = channel[(((i - before) % length) + length) % length]
    }
    return resample(beside, from, to, turns * to + made).subarray(turns * to)
  })
}

/** Two whole rates, as small as they can be, that stand as a take's and the render's do at that pitch. */
function ratesFor(from: number, to: number, semitones: number): readonly [number, number] {
  const ratio = (from / to) * 2 ** (semitones / 12)
  for (let rate = 1; rate < LARGEST_RATE; rate += 1) {
    const whole = Math.round(rate * ratio)
    const near = semitones === 0 ? whole * to === rate * from : whole > 0
    if (near && Math.abs(whole / rate / ratio - 1) < SAME_PITCH) return [whole, rate]
  }
  return [Math.max(1, Math.round(LARGEST_RATE * ratio)), LARGEST_RATE]
}

/** Adds a sound to two channels from frame `at` on. One in one channel goes to both. */
export function add(out: readonly Float32Array[], sound: Channels, at: number, gain: number): void {
  out.forEach((channel, index) => {
    const from = sound[index] ?? sound[0]
    const end = Math.min(from.length, channel.length - at)
    for (let i = Math.max(0, -at); i < end; i += 1) channel[at + i] += from[i] * gain
  })
}
