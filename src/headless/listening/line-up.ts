// Several sounds as one file, for a person who hears them one after another
// and answers by their numbers. Each is heard as it is, at its own level, with
// silence around it. Nothing here can speak, so a number is told in ticks. They
// have no pitch, because a pitch would be a note, and a wrong one in the key of
// most music.

import { seededRandom } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'
import { resample, resampledLength } from '../../separation/resample'

/** Where a sound of a line is heard, in seconds from the start of the line. */
export interface LinePlace {
  /** From 1. As many ticks come before it. */
  readonly number: number
  readonly from: number
  readonly to: number
}

export interface Line {
  readonly audio: PlanarAudio
  readonly places: readonly LinePlace[]
}

/** The silence that a line begins and ends with, and that between a sound and the ticks after it, in seconds. */
const AROUND_SEC = 0.25
const APART_SEC = 0.5
/** From one tick to the next. After three it is twice as long: an ear takes in three at once and counts the threes. */
const STEP_SEC = 0.16
const AT_ONCE = 3
/** From the last tick to its sound. */
const BREATH_SEC = 0.45

const TICK_SEC = 0.03
/** How far the head of a tick lies under the loudest moment of all the sounds, in dB, and how long both are. */
const TICK_UNDER_DB = 12
const HEAD_SEC = 0.01
/** The highest sample of a tick, however loud it is beside it. */
const MOST_OF_A_TICK = 0.5
const LOUDEST_SEC = 0.1
/** How loud that moment is taken to be where all of it is silence. */
const OF_SILENCE = 0.1
/** What a tick is made of: noise between these two, in Hz. */
const TICK_LOW = 1200
const TICK_HIGH = 5000

/** How long an excerpt takes to be let in and out. */
const FADE_SEC = 0.02

/** When each tick of a number comes, in seconds from its first. */
const ticksOf = (number: number): number[] =>
  Array.from({ length: number }, (_, tick) => STEP_SEC * (tick + Math.floor(tick / AT_ONCE)))

/** The seconds from the first tick of a number to its sound. */
const announced = (number: number): number => (ticksOf(number).at(-1) ?? 0) + BREATH_SEC

/** How long a line of so many sounds lasts beside the sounds themselves, in seconds. */
export function besideSounds(count: number): number {
  let seconds = 2 * AROUND_SEC + APART_SEC * (count - 1)
  for (let number = 1; number <= count; number += 1) seconds += announced(number)
  return seconds
}

/**
 * Puts sounds one after another, each after as many ticks as its number. It has
 * the highest of their rates and the channels of the widest. A sound that has
 * the rate stands in it to the sample.
 */
export function lineUp(sounds: readonly PlanarAudio[]): Line {
  const sampleRate = Math.max(...sounds.map((sound) => sound.sampleRate))
  const width = Math.max(...sounds.map(({ channels }) => channels.length))
  const framesOf = (seconds: number): number => Math.round(seconds * sampleRate)

  const own = sounds.map((sound) =>
    sound.channels.map((channel) =>
      resample(
        channel,
        sound.sampleRate,
        sampleRate,
        resampledLength(channel.length, sound.sampleRate, sampleRate),
      ),
    ),
  )
  const ticks: number[] = []
  const starts: number[] = []
  let at = framesOf(AROUND_SEC)
  for (const [index, [{ length }]] of own.entries()) {
    const first = at
    ticks.push(...ticksOf(index + 1).map((seconds) => first + framesOf(seconds)))
    at += framesOf(announced(index + 1))
    starts.push(at)
    at += length + framesOf(index === own.length - 1 ? AROUND_SEC : APART_SEC)
  }

  const tick = tickAt(sampleRate, 10 ** (-TICK_UNDER_DB / 20) * loudestOf(own, sampleRate))
  const channels = Array.from({ length: width }, (_, side) => {
    const line = new Float32Array(at)
    for (const each of ticks) line.set(tick, each)
    for (const [index, sound] of own.entries()) line.set(sound[side % sound.length], starts[index])
    return line
  })
  const places = own.map(([{ length }], index) => ({
    number: index + 1,
    from: starts[index] / sampleRate,
    to: (starts[index] + length) / sampleRate,
  }))
  return { audio: { channels, sampleRate }, places }
}

/** How strong the loudest moment of all sounds is, as the root of its mean square over all channels. */
function loudestOf(sounds: readonly (readonly Float32Array[])[], sampleRate: number): number {
  const moment = Math.round(LOUDEST_SEC * sampleRate)
  let most = 0
  for (const channels of sounds) {
    const { length } = channels[0]
    for (let from = 0; from < length; from += moment) {
      let sum = 0
      for (const channel of channels) {
        for (let i = from; i < Math.min(length, from + moment); i += 1) sum += channel[i] ** 2
      }
      most = Math.max(most, sum / (moment * channels.length))
    }
  }
  return most > 0 ? Math.sqrt(most) : OF_SILENCE
}

/** A tick: a grain of noise that is gone at once, with its head this strong. */
function tickAt(sampleRate: number, strength: number): Float32Array {
  const random = seededRandom(1, 'a tick')
  const [low, high] = [TICK_LOW, TICK_HIGH].map(
    (hz) => 1 - Math.exp((-2 * Math.PI * hz) / sampleRate),
  )
  let under = 0
  let over = 0
  const tick = Float32Array.from({ length: Math.round(TICK_SEC * sampleRate) }, (_, i) => {
    over += high * (2 * random() - 1 - over)
    under += low * (over - under)
    // It has lost 60 dB at its end.
    return (over - under) * 10 ** ((-3 * i) / (TICK_SEC * sampleRate))
  })
  const head = tick.subarray(0, Math.round(HEAD_SEC * sampleRate))
  const its = Math.sqrt(head.reduce((sum, x) => sum + x * x, 0) / head.length)
  const peak = tick.reduce((most, x) => Math.max(most, Math.abs(x)), 0)
  const gain = Math.min(strength / its, MOST_OF_A_TICK / peak)
  return tick.map((x) => x * gain)
}

/**
 * A part of a longer sound, in seconds of that. Where it is cut it is let in and
 * out, so that it does not click. Where the sound itself begins or ends it is
 * left as it is.
 */
export function excerpt(
  { channels, sampleRate }: PlanarAudio,
  fromSec: number,
  toSec: number,
): PlanarAudio {
  const [{ length }] = channels
  const from = Math.max(0, Math.round(fromSec * sampleRate))
  const to = Math.min(length, Math.round(toSec * sampleRate))
  const parts = channels.map((channel) => channel.subarray(from, to))
  return eased({ channels: parts, sampleRate }, FADE_SEC, { start: from > 0, end: to < length })
}

/** The same sound let in and out over so many seconds, at whichever of its ends it was cut. */
export function eased(
  { channels, sampleRate }: PlanarAudio,
  seconds: number,
  cut: { readonly start: boolean; readonly end: boolean },
): PlanarAudio {
  const [{ length }] = channels
  const fade = Math.min(Math.round(seconds * sampleRate), Math.floor(length / 2))
  const gain = (i: number): number => 0.5 - 0.5 * Math.cos((Math.PI * i) / fade)
  return {
    channels: channels.map((channel) => {
      const its = channel.slice()
      for (let i = 0; i < fade; i += 1) {
        if (cut.start) its[i] *= gain(i)
        if (cut.end) its[length - 1 - i] *= gain(i)
      }
      return its
    }),
    sampleRate,
  }
}
