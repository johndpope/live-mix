// A recording as it would have been had nobody cut it. Two things are wrong
// with recordings of strings that were cut to save room: there is a hole in
// them, or they stop while they ring. The hole is taken out. One that stops rings
// on: as a longer recording of its note does where there is one, and by itself
// where there is none, or once that is over as well.

import { type PlanarAudio } from '../../core/render/encode'
import { type Hole, holeIn, withoutHole } from './hole'
import { type Longer } from './longer'
import { type Channels } from './measures'
import { ringingOn, ringsFrom } from './ringing-on'
import { type Stop, stopOf } from './stop'

/** What is wrong with a recording. */
export interface Flaws {
  /** Where there is nothing in the middle of it. */
  readonly hole?: Hole
  /** Where it stops while it still sounds, once the hole is gone. */
  readonly stop?: Stop
}

/** A recording that is to be mended, cut to what is played of it. */
export interface RingJob {
  readonly audio: PlanarAudio
  /** How many frames of it are wanted. */
  readonly frames: number
  /** The pitch it was recorded at, in Hz. Left out where it is not to ring on: a hole is taken out of it then, and no more. */
  readonly hz?: number
  /** Whether it dies at one speed all the time, as a bar does. A string dies ever slower. */
  readonly evenly?: boolean
  /** A longer recording of the same note, and how many of its frames go by for one of this one. */
  readonly longer?: { readonly audio: PlanarAudio; readonly pace: number }
}

/** What speaks is this share of the loudest of its first second. */
const SPEAKS = 0.1
/** A string rings for no longer than so many seconds after its recording stopped, and is let go over the last ones of them. */
const MOST_SEC = 30
const LET_GO_SEC = 5

/** The frame that a recording which stops rings up to at most, however long its note is held. */
export const ringsTo = ({ at }: Stop, rate: number): number => at + MOST_SEC * rate

/** What is wrong with a recording, cut to what is played of it. */
export function flawsIn(audio: PlanarAudio): Flaws {
  const { hole, channels } = unbroken(audio)
  return { hole, stop: stopOf(channels, audio.sampleRate) }
}

/**
 * The first frames of a recording, without a hole in it, and ringing on where
 * it stops. One that is not made of notes stops where it did: a rhythm does so
 * at the end of its bar. However many are asked for, those that come first are
 * the same.
 */
export function rung({ audio, frames: asked, hz, evenly, longer }: RingJob): PlanarAudio {
  const { sampleRate } = audio
  const { channels } = unbroken(audio)
  const stop = hz === undefined ? undefined : stopOf(channels, sampleRate)
  const last = stop ? ringsTo(stop, sampleRate) : asked
  const made =
    hz !== undefined &&
    stop &&
    asked > ringsFrom(stop, sampleRate) &&
    ringingOn(
      { channels, rate: sampleRate, speaks: speaksAt(channels, sampleRate), stop, hz, evenly },
      Math.min(asked, last),
      longer && ringOf(longer.audio, longer.pace, channels.length),
    )
  if (!made) return { channels: channels.map((channel) => channel.slice(0, asked)), sampleRate }
  for (const channel of made) letGo(channel, last, LET_GO_SEC * sampleRate)
  return { channels: made, sampleRate }
}

/** Takes a sound down to nothing at frame `last`, over so many frames. */
function letGo(channel: Float32Array, last: number, over: number): void {
  for (let i = last - over; i < channel.length; i += 1) {
    channel[i] *= 0.5 - 0.5 * Math.cos((Math.PI * Math.max(0, last - i)) / over)
  }
}

/** A recording without the hole there is in it. */
function unbroken({ channels, sampleRate }: PlanarAudio): {
  readonly channels: Channels
  readonly hole?: Hole
} {
  const hole = holeIn(channels, sampleRate)
  return hole ? { hole, channels: withoutHole(channels, hole) } : { channels }
}

/** A longer recording as another one of so many channels rings on beside it: up to where it stops, if it does. */
function ringOf(audio: PlanarAudio, pace: number, count: number): Longer {
  const { sampleRate: rate } = audio
  const channels = inChannels(unbroken(audio).channels, count)
  const end = stopOf(channels, rate)?.at ?? channels[0].length
  return { channels, rate, speaks: speaksAt(channels, rate), end, pace }
}

/** The first frame that is loud enough to be the note, and not what was heard before it. */
function speaksAt(channels: Channels, rate: number): number {
  const loudness = (frame: number): number =>
    channels.reduce((most, channel) => Math.max(most, Math.abs(channel[frame])), 0)
  const end = Math.min(channels[0].length, rate)
  let most = 0
  for (let i = 0; i < end; i += 1) most = Math.max(most, loudness(i))
  for (let i = 0; i < end; i += 1) if (loudness(i) > SPEAKS * most) return i
  return 0
}

/** A sound in so many channels: all of it in each, where it has another number. */
function inChannels(channels: Channels, count: number): Channels {
  if (channels.length === count) return channels
  const share = 1 / channels.length
  const all = channels[0].map((_, i) =>
    channels.reduce((sum, channel) => sum + share * channel[i], 0),
  )
  return Array.from({ length: count }, () => all)
}
