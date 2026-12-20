// The takes of a recording as a render needs them: at its rate and at the
// pitch that is asked for, or a loop of them as one round that is fitted to the
// piece, and each put where it sounds.

import { type PlanarAudio } from '../../core/render/encode'
import { keyName as libraryKey } from '../../library/entry'
import { fitLoop, type FitPlan, type LoopFacts, planFit } from '../../library/fit'
import { BEFORE_SECONDS, findHits } from '../../library/fit-cut'
import { around } from '../../library/fit-round'
import { resample } from '../../separation/resample'
import { keyToMeet, type MusicKey } from '../music'

export type Channels = readonly Float32Array[]

/** The largest of the two whole rates a pitch is read at, and how far off it may be: a sixth of a cent. */
const LARGEST_RATE = 4096
const SAME_PITCH = 1e-4
/** Frames of a take that are read on each side of those that are asked for, while it is brought to another rate. */
const BESIDE = 4096
/** At a stroke the sound moves this many times as much in so long after as it did before. */
const RISES = 4
const SIDE_SEC = 0.01
/** A stroke is told to begin this long before it is struck. */
export const HAIR_SEC = BEFORE_SECONDS
/** How much of a recording is heard on each side of an onset to find its stroke, and how far that may be from there. */
const LISTENS_SEC = 0.1
const OFF_SEC = 0.025

// --- What goes round ---------------------------------------------------------------

/** How a loop is brought to the tempo and the key it is held in, or why it cannot be. */
export const planLoop = (
  loop: LoopFacts,
  bpm: number,
  key: MusicKey | undefined,
): ReturnType<typeof planFit> => planFit(loop, { bpm, key: key ? keyToMeet(key) : null })

/** How the key of a sound is settled of which only the root is known, in a sentence. */
export function settlesKey(root: number): string {
  const [major, minor] = (['major', 'minor'] as const).map((mode) => libraryKey({ root, mode }))
  return `label_sound with "key": "${major}" or "${minor}" settles it`
}

/**
 * What is said of a loop that was brought to a piece, to stand after its name. Nothing where it is
 * played as it is, unless its beats or its key are not known, or only the root of that.
 */
export function loopSaid(
  { beats, tempo, key, keyRoot }: LoopFacts,
  { how, said }: FitPlan,
  piece: MusicKey | undefined,
): string | undefined {
  const isOpen = piece !== undefined && key === undefined && keyRoot !== undefined
  // What has no key, such as a beat, has `null` for one, and nothing is said of it.
  const isKnown = (beats ?? tempo) !== undefined && (piece === undefined || key !== undefined)
  if (how === 'as it is' && isKnown) return undefined
  return `is a loop: ${said}${isOpen ? `. ${settlesKey(keyRoot)}` : ''}`
}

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
  take: PlanarAudio,
  loop: FittedLoop,
  onsetsSec: readonly number[],
  toRate: number,
): Turn {
  const { sampleRate } = take
  const { plan, seconds } = loop
  const [round, inRound] = roundIn(take, loop, onsetsSec)
  const fitted = fitLoop(round, sampleRate, plan, { seconds }, inRound)
  return {
    sound: read({ channels: fitted, sampleRate }, 0, toRate, { goesRound: true }),
    span: seconds * toRate,
  }
}

/** What of a take makes one round of a loop, and the onsets in it. */
function roundIn(
  { channels, sampleRate }: PlanarAudio,
  { of = Infinity }: FittedLoop,
  onsetsSec: readonly number[],
): [Channels, number[]] {
  const round = channels.slice(0, 2).map((channel) => channel.subarray(0, of * sampleRate))
  return [round, onsetsSec.filter((onset) => onset < of)]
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

// --- What is cut -------------------------------------------------------------------

/** A recording at the pitch and the speed it is played at. Its frames are those of the render. */
export interface Tape {
  /** The frame that a place of the recording lies on. */
  readonly frameOf: (place: number) => number
  /** The frames that its strokes begin on, from one frame up to another, in order. */
  readonly strokes: (from: number, to: number) => number[]
  /** How many times as long as in the recording everything takes on it. */
  readonly slower: number
  /** The frames it begins and ends on. A loop has no end and no start. */
  readonly start: number
  readonly end: number
  /** Makes the sound of it, and gives what reads so many frames of that from one on. */
  readonly sounding: () => (from: number, frames: number) => Channels
}

/** A loop that is fitted to the piece, going round and round. Its places are in beats. */
export function roundOf(
  take: PlanarAudio,
  loop: FittedLoop,
  onsetsSec: readonly number[],
  toRate: number,
): Tape {
  const { sampleRate } = take
  const span = loop.seconds * toRate
  const [round, inRound] = roundIn(take, loop, onsetsSec)
  const by = span / round[0].length
  const place = placing(by, sampleRate, toRate)
  const strokes = strokesOf(round, sampleRate, inRound).map(place)
  return {
    slower: (by * sampleRate) / toRate,
    frameOf: (beat) => (beat * span) / loop.plan.beats,
    strokes: (from, to) => {
      const all: number[] = []
      // One that is struck as soon as its round begins can be told to begin up to a hair before that.
      const until = to + HAIR_SEC * toRate
      for (let turn = Math.floor(from / span) - 1; turn * span < until; turn += 1) {
        all.push(...strokes.map((at) => Math.round(turn * span) + at))
      }
      return all.filter((at) => at >= from && at < to)
    },
    ...{ start: -Infinity, end: Infinity },
    sounding: () => {
      const turn = loopOf(take, loop, onsetsSec, toRate)
      return (from, frames) => goRound(turn, frames, from)
    },
  }
}

/** A recording with no beat, so many semitones higher and faster by as much. Its places are in seconds. */
export function runOf(
  { channels, sampleRate }: PlanarAudio,
  semitones: number,
  onsetsSec: readonly number[],
  toRate: number,
): Tape {
  const [own, made] = ratesFor(sampleRate, toRate, semitones)
  const by = made / own
  const place = placing(by, sampleRate, toRate)
  const [beside, off] = [LISTENS_SEC, OFF_SEC].map((seconds) => Math.round(seconds * sampleRate))
  /** The stroke of an onset, if it is one, heard with silence before the recording and after it. */
  const strokeAt = (onset: number): number[] => {
    const first = Math.round(onset * sampleRate) - beside
    const part = channels.map((channel) => {
      const moment = new Float32Array(2 * beside)
      moment.set(channel.subarray(Math.max(0, first), first + 2 * beside), Math.max(0, -first))
      return moment
    })
    return strokesOf(part, sampleRate, [beside / sampleRate])
      .filter((at) => Math.abs(at - beside) < off)
      .map((at) => place(first + at))
  }
  const known = new Map<number, number[]>()
  return {
    slower: (by * sampleRate) / toRate,
    frameOf: (seconds) => seconds * sampleRate * by,
    strokes: (from, to) => {
      const near = onsetsSec.filter((onset) => {
        const at = onset * sampleRate
        return at > from / by - off && at < to / by + off
      })
      const strokes = near.flatMap((onset) => {
        const those = known.get(onset) ?? strokeAt(onset)
        known.set(onset, those)
        return those
      })
      return strokes.filter((at) => at >= from && at < to)
    },
    ...{ start: 0, end: Math.floor((channels[0].length * made) / own) },
    sounding: () => (from, frames) => {
      const sounds = channels.slice(0, 2)
      if (own === made) return sounds.map((channel) => channel.subarray(from, from + frames))
      // From a whole number of turns of the two rates before it, so that each frame is the one it is in the whole.
      const turns = Math.max(0, Math.floor(from / made) - Math.ceil(BESIDE / own))
      const over = from - turns * made
      const last = Math.ceil(((from + frames) * own) / made) + BESIDE
      return sounds.map((channel) =>
        resample(channel.subarray(turns * own, last), own, made, over + frames).subarray(over),
      )
    },
  }
}

/** Where a stroke of a recording lies on a tape that has `by` frames for each of its own: it is the hit itself that has its place. */
function placing(by: number, sampleRate: number, toRate: number): (at: number) => number {
  return (at) => Math.round((at + HAIR_SEC * sampleRate) * by - HAIR_SEC * toRate)
}

/**
 * Where strokes begin in a sound, of what was heard to begin there: one that is
 * hardly louder than what it comes out of is none. They are looked for in the
 * recording and not on a tape of it, where a stroke that was heard a little
 * early or late may be too far from that to be found.
 */
function strokesOf(sound: Channels, sampleRate: number, onsetsSec: readonly number[]): number[] {
  const side = Math.round(SIDE_SEC * sampleRate)
  const length = sound[0].length
  const moved = (from: number): number => {
    let power = 0
    for (let i = from; i < from + side; i += 1) {
      const at = around(i, length)
      // The step from a loop's end to its start is the file's and not the sound's.
      for (const x of sound) if (at > 0) power += (x[at] - x[at - 1]) ** 2
    }
    return power
  }
  return findHits(sound, sampleRate, onsetsSec)
    .map(({ at }) => at)
    .filter((at) => moved(at) > RISES * moved(at - side))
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
