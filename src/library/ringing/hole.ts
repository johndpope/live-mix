// A hole in a recording: the sound stops dead, there is nothing at all for some
// milliseconds, and it goes on where it stopped. Programs that write out
// recordings leave one where they changed from one part of a note to the next.
// Nothing in a file says where it ends, so it is found in the sound itself.
//
// A silence can also be meant. One that is, is there more than once, or the
// sound was let go before it, or what comes after it is another sound.

import { alike, type Channels, framesOf, heldUp, loudIn, restAt } from './measures'
import { spectrumReader } from './partials'

/** A silence shorter than this is not heard as one, and one that is longer is no slip. */
const LEAST_SEC = 0.002
const MOST_SEC = 0.06
/** How much of the sound to each side says how loud it is there. A cycle of the lowest note lasts nearly so long. */
const BESIDE_SEC = 0.04
/** What is softer than this is taken for no sound: a recording that dies away comes to rest on zeros again and again. */
const NOTHING_DB = -75
/** How far the two sides may be apart in level. */
const FITS_DB = 6
/** What was let go, or comes in, is this far under its own level in the last moment beside the silence. */
const AT_REST_DB = 12
const MOMENT_SEC = 0.001
/** How much of the two sides is held against each other to say that they are one sound, and how alike their notes are then. */
const NOTES_SEC = 0.186
const ONE_SOUND = 0.7
/** What is lower than this is no note. */
const LOWEST_HZ = 25
/** Two sides that do not meet are crossed over this long, where they fit best in the first moments behind the silence. */
const FADE_SEC = 0.01
const LOOKED_SEC = 0.04

/** A stretch of nothing within a recording, and how the sound is joined over it. */
export interface Hole {
  /** The first frame that is left out. */
  readonly from: number
  /** The frame that takes its place. */
  readonly to: number
  /** How many frames before `from` are crossed with those before `to`: 0 where the two sides meet as they are. */
  readonly fade: number
  /** How alike the two are in those, up to 1. */
  readonly alike: number
}

interface Run {
  readonly from: number
  readonly to: number
}

/** The hole in a recording, or undefined where there is none. */
export function holeIn(channels: Channels, rate: number): Hole | undefined {
  const beside = Math.round(BESIDE_SEC * rate)
  const found: Run[] = []
  for (const run of silencesOf(channels, Math.round(LEAST_SEC * rate))) {
    if (run.from < beside || run.to + beside > channels[0].length) continue
    const [before, after] = levelsBeside(channels, run, beside)
    if (Math.min(before, after) > NOTHING_DB) found.push(run)
    // A second one is a rhythm, or a gate.
    if (found.length > 1) return undefined
  }
  const [run] = found
  if (run === undefined || run.to - run.from > MOST_SEC * rate) return undefined
  const [before, after] = levelsBeside(channels, run, beside)
  if (Math.abs(before - after) > FITS_DB) return undefined
  const moment = Math.round(MOMENT_SEC * rate)
  // Let go before it, or coming in after it.
  if (restAt(channels, run.from, -1, moment, beside) > AT_REST_DB) return undefined
  if (restAt(channels, run.to, 1, moment, beside) > AT_REST_DB) return undefined
  const strongest = noteOver(channels, run, rate)
  return strongest === undefined ? undefined : joined(channels, run, rate, strongest)
}

const levelsBeside = (channels: Channels, { from, to }: Run, frames: number) =>
  [loudIn(channels, from - frames, from), loudIn(channels, to, to + frames)] as const

/** Every stretch of at least so many frames in which all channels are nothing. */
function* silencesOf(channels: Channels, least: number): Generator<Run> {
  const end = channels[0].length
  const isNothing = (frame: number): boolean => channels.every((channel) => channel[frame] === 0)
  // One that is long enough holds one of these places, so the frames between them need no looking at.
  for (let at = least - 1; at < end; at += least) {
    if (!isNothing(at)) continue
    let [from, to] = [at, at + 1]
    while (from > 0 && isNothing(from - 1)) from -= 1
    while (to < end && isNothing(to)) to += 1
    if (to - from >= least) yield { from, to }
    at = to - 1
  }
}

/** The strongest note of a sound that goes on over a silence, in Hz, or undefined where what comes after it is another one. */
function noteOver(channels: Channels, { from, to }: Run, rate: number): number | undefined {
  const { size, powers } = spectrumReader(framesOf(NOTES_SEC, rate))
  const [one, other] = [
    channels.map((channel) => channel.subarray(Math.max(0, from - size), from)),
    channels.map((channel) => channel.subarray(to, to + size)),
  ].map((side) => powers(side, side[0].length / 2))
  let [both, first, second, strongest] = [0, 0, 0, 0]
  for (let k = Math.ceil((LOWEST_HZ * size) / rate); k < one.length; k += 1) {
    both += Math.sqrt(one[k] * other[k])
    first += one[k]
    second += other[k]
    if (one[k] > one[strongest] || strongest === 0) strongest = k
  }
  return both > ONE_SOUND * Math.sqrt(first * second) ? (strongest * rate) / size : undefined
}

/**
 * How the two sides are joined: as they are where they meet, and else crossed
 * where they fit best. What is held against each other there is how far the
 * sound moves within half a cycle of its strongest note. The sound itself would
 * not do: what rumbles under a soft note can be stronger than it is, and the
 * note would be crossed with itself upside down.
 */
function joined(channels: Channels, { from, to }: Run, rate: number, strongest: number): Hole {
  if (channels.every((channel) => meets(channel, from, to, Math.round(BESIDE_SEC * rate))))
    return { from, to, fade: 0, alike: 1 }
  const fade = Math.round(FADE_SEC * rate)
  const places = Math.min(Math.round(LOOKED_SEC * rate), channels[0].length - to - fade)
  const half = Math.min(Math.round(rate / strongest / 2), fade >> 1)
  const moves = (at: number, frames: number): Channels =>
    channels.map((channel) =>
      channel.subarray(at + half, at + frames).map((value, i) => value - channel[at + i]),
    )
  const [before, behind] = [moves(from - fade, fade), moves(to, places + fade)]
  let best = { from, to, fade, alike: -1 }
  for (let place = 0; place <= places; place += 1) {
    const fits = alike(before, 0, behind, place, fade - half)
    if (fits > best.alike) best = { from, to: to + place + fade, fade, alike: fits }
  }
  return best
}

/** Whether a wave goes on over the joint as it goes on anywhere: with no bend that is sharper than those beside it. */
function meets(channel: Float32Array, from: number, to: number, beside: number): boolean {
  const bend = (a: number, b: number, c: number): number => Math.abs(a - 2 * b + c)
  let own = 0
  for (let i = from - beside + 1; i < from - 1; i += 1)
    own = Math.max(own, bend(channel[i - 1], channel[i], channel[i + 1]))
  for (let i = to + 1; i < to + beside - 1; i += 1)
    own = Math.max(own, bend(channel[i - 1], channel[i], channel[i + 1]))
  const [a, b, c, d] = [channel[from - 2], channel[from - 1], channel[to], channel[to + 1]]
  return Math.max(bend(a, b, c), bend(b, c, d)) <= 1.5 * own
}

/** Where a frame of the recording is once the hole is gone. One in it is where the sound goes on. */
export const afterHole = ({ from, to }: Hole, frame: number): number =>
  frame < from ? frame : Math.max(from, frame - (to - from))

/** The recording without the hole. */
export function withoutHole(channels: Channels, { from, to, fade, alike }: Hole): Float32Array[] {
  return channels.map((channel) => {
    const whole = new Float32Array(channel.length - (to - from))
    whole.set(channel.subarray(0, from))
    whole.set(channel.subarray(to), from)
    for (let i = 0; i < fade; i += 1) {
      const share = (i + 0.5) / fade
      const [before, behind] = [channel[from - fade + i], channel[to - fade + i]]
      whole[from - fade + i] =
        heldUp(share, { first: 1, second: 1, both: alike }) *
        ((1 - share) * before + share * behind)
    }
    return whole
  })
}
