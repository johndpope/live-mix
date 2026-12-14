// The pieces that a recording is cut into, laid out in time. Where a stroke
// begins is seldom right on a beat, and a cut there would take its start off
// or leave a click of it at the end of the piece before. So a piece that is cut
// by a stroke begins with the whole of that stroke, as early or as late as it
// was played, and ends before the next one is heard. Everywhere else a piece is
// eased in and out, over the sound that goes on beside it in the recording.

import { type PlanarAudio } from '../../core/render/encode'
import { around } from '../../library/fit-round'
import { findHits } from '../../library/fit-cut'
import { fade } from './ends'
import { type PlayedCut } from './play-cut'
import { add, type Channels, type FittedLoop, goRound, loopOf, read } from './takes'

/** A piece of a recording. Its place and its length are in frames of the render. */
export interface RecordedCut extends PlayedCut {
  readonly at: number
  readonly frames: number
  readonly gain: number
}

/** A stroke this near to where a piece is cut is the one that is meant. */
export const NEAR_SEC = 0.025
/** A stroke comes in over this, all of it before anything of it is heard, and ends as short where it is played backwards. */
const STROKE_SEC = 0.0005
/** What has strokes is eased over this where it is cut beside them, and what is held over this. */
const EASED_SEC = { strokes: 0.005, held: 0.012 } as const
/** What nothing takes over from goes on for so long while it goes out: a loop, and a recording with no beat. */
const GOES_SEC = { loop: 0.03, free: 0.15 } as const
/** The shortest it can be, where the recording is over. */
const ENDS_SEC = 0.002
/** What is read of a recording on each side of a piece, so that the strokes there are found. */
const BESIDE_SEC = 0.25
/** At a stroke the sound moves this many times as much in so long after as it did before. */
const RISES = 4
const SIDE_SEC = 0.01

/** A recording at the pitch and the speed it is played at. Its frames are those of the render. */
interface Tape {
  /** The frame that a place of the recording lies on. */
  readonly frameOf: (place: number) => number
  /** The frames that its strokes begin on, from one frame up to another, in order. */
  readonly strokes: (from: number, to: number) => number[]
  readonly read: (from: number, frames: number) => Channels
  /** The frame it ends on. A loop has no end and no start. */
  readonly end: number
}

/** What of a tape is heard for a piece, and over how many frames it comes and goes. */
interface Heard {
  readonly from: number
  readonly to: number
  readonly comes: number
  readonly goes: number
  /** How many frames after its time it begins. */
  readonly late: number
}

/** Adds the pieces of a take to two channels. */
export function layCuts(
  out: readonly Float32Array[],
  cuts: readonly RecordedCut[],
  take: PlanarAudio,
  onsetsSec: readonly number[],
  sampleRate: number,
): void {
  const loops = new Map<string, Tape>()
  const tapeOf = (cut: RecordedCut): Tape => {
    if (!cut.loop) return runOf(take, cut, onsetsSec, sampleRate)
    const name = JSON.stringify(cut.loop)
    const tape = loops.get(name) ?? roundOf(take, cut.loop, onsetsSec, sampleRate)
    loops.set(name, tape)
    return tape
  }
  for (const cut of cuts) {
    const tape = tapeOf(cut)
    const isBack = cut.to < cut.from
    const { from, to, comes, goes, late } = (isBack ? backwards : forwards)(tape, cut, sampleRate)
    const voice = tape.read(from, to - from)
    if (isBack) for (const channel of voice) channel.reverse()
    fade(voice, comes, goes)
    const at = cut.at + late
    // A stroke that would begin before the render does begins with it, as no more than the hair before one
    // can be missed. What was under way by then goes on as it is.
    const missed = cut.at < 0 ? 0 : Math.max(0, -at - Math.round(STROKE_SEC * sampleRate))
    add(out, voice, at + missed, cut.gain)
  }
}

// --- Where a piece begins and ends ---------------------------------------------------

/** How long a piece is eased where it is cut, and how long it goes on where nothing takes over from it. */
function lengthsOf(
  { loop, joins }: RecordedCut,
  sampleRate: number,
): { ease: number; goes: number } {
  const frames = (seconds: number): number => Math.round(seconds * sampleRate)
  const ease = frames(loop?.hits ? EASED_SEC.strokes : EASED_SEC.held)
  return { ease, goes: joins ? ease : frames(loop ? GOES_SEC.loop : GOES_SEC.free) }
}

/** The one of them that is nearest to a frame. */
const nearest = (strokes: readonly number[], to: number): number | undefined =>
  strokes.length === 0
    ? undefined
    : strokes.reduce((best, at) => (Math.abs(at - to) < Math.abs(best - to) ? at : best))

function forwards(tape: Tape, cut: RecordedCut, sampleRate: number): Heard {
  const near = Math.round(NEAR_SEC * sampleRate)
  const { ease, goes } = lengthsOf(cut, sampleRate)
  const start = Math.round(tape.frameOf(cut.from))
  const stroke = nearest(tape.strokes(start - near, start + near), start)
  const from = stroke ?? start
  const end = start + cut.frames
  const next = tape.strokes(end - near, end + goes).find((at) => at > from)
  const to = Math.min(tape.end, next ?? end + goes)
  return {
    ...{ from, to, late: from - start },
    comes: stroke === undefined ? ease : Math.round(STROKE_SEC * sampleRate),
    goes: Math.max(to === tape.end ? Math.round(ENDS_SEC * sampleRate) : ease, to - end),
  }
}

/**
 * Backwards what a stroke leaves is heard before the stroke is. So a piece
 * begins under the start of one that lies there, and ends with the start of
 * one, which is the loudest of it.
 */
function backwards(tape: Tape, cut: RecordedCut, sampleRate: number): Heard {
  const near = Math.round(NEAR_SEC * sampleRate)
  const { ease, goes } = lengthsOf(cut, sampleRate)
  const start = Math.round(tape.frameOf(cut.from))
  const to = Math.min(tape.end, tape.strokes(start - near, start).at(-1) ?? start)
  const end = start - cut.frames
  const stroke = nearest(tape.strokes(end - near, end + near), end)
  const heard = { to, comes: ease, late: start - to }
  if (stroke !== undefined && stroke < to) {
    return { ...heard, from: stroke, goes: Math.round(STROKE_SEC * sampleRate) }
  }
  // It is gone before it comes to the stroke before that.
  const before = tape.strokes(end - goes, end - near).at(-1) ?? -Infinity
  const from = Math.max(tape.end === Infinity ? -Infinity : 0, end - goes, before + near)
  return { ...heard, from, goes: Math.max(ease, end - from) }
}

// --- What it is cut from -----------------------------------------------------------

/** A loop that is fitted to the piece, going round and round. */
function roundOf(
  take: PlanarAudio,
  loop: FittedLoop,
  onsetsSec: readonly number[],
  sampleRate: number,
): Tape {
  const turn = loopOf(take, loop, onsetsSec, sampleRate)
  const { span, sound } = turn
  const { seconds, of = take.channels[0].length / take.sampleRate } = loop
  const inRound = onsetsSec.filter((onset) => onset < of).map((onset) => (onset * seconds) / of)
  const strokes = strokesOf(sound, sampleRate, inRound)
  return {
    frameOf: (beat) => (beat * span) / loop.plan.beats,
    strokes: (from, to) => {
      const all: number[] = []
      for (let round = Math.floor(from / span) - 1; round * span < to; round += 1) {
        all.push(...strokes.map((at) => Math.round(round * span) + at))
      }
      return all.filter((at) => at >= from && at < to)
    },
    read: (from, frames) => goRound(turn, frames, from),
    end: Infinity,
  }
}

/** A recording with no beat, as much of it as a piece is cut from. Before its start and after its end there is silence. */
function runOf(
  { channels, sampleRate: own }: PlanarAudio,
  { from: place, to: until, frames, semitones }: RecordedCut,
  onsetsSec: readonly number[],
  sampleRate: number,
): Tape {
  const faster = 2 ** (semitones / 12)
  const beside = BESIDE_SEC * faster
  const lasts = (frames / sampleRate) * faster + beside
  const isBack = until < place
  const first = Math.floor((place - (isBack ? lasts : beside)) * own)
  const last = Math.ceil((place + (isBack ? beside : lasts)) * own)
  const those = channels.map((channel) => {
    const part = new Float32Array(last - first)
    part.set(channel.subarray(Math.max(0, first), last), Math.max(0, -first))
    return part
  })
  const sound = read({ channels: those, sampleRate: own }, semitones, sampleRate)
  const frameOf = (seconds: number): number => (seconds / faster) * sampleRate
  const offset = Math.round(frameOf(first / own))
  const inside = onsetsSec
    .map((onset) => (frameOf(onset) - offset) / sampleRate)
    .filter((onset) => onset >= 0 && onset * sampleRate < sound[0].length)
  const strokes = strokesOf(sound, sampleRate, inside).map((at) => offset + at)
  return {
    frameOf,
    strokes: (from, to) => strokes.filter((at) => at >= from && at < to),
    read: (from, count) =>
      sound.map((channel) => channel.slice(from - offset, from - offset + count)),
    end: Math.round(frameOf(channels[0].length / own)),
  }
}

/** Where strokes begin in a sound, of what was heard to begin there: a soft one is none, and is eased as all else is. */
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
