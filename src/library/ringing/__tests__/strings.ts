// Strings that are struck, made by arithmetic: every partial at a pitch of its
// own and dying at a speed of its own, so that what a recording would have been
// had nobody cut it is known to the last frame.

import { seededRandom } from '../../../core/clips/chance'
import { type RingJob, rung } from '../ring'

export const RATE = 44100
export const sec = (seconds: number): number => Math.round(seconds * RATE)

/** How a string is struck, and how it was recorded. */
export interface Strike {
  /** Its lowest partial, in Hz. */
  readonly hz: number
  readonly seconds: number
  /** How loud its lowest partial is at first. */
  readonly level?: number
  /** How much softer each partial is than the one before it, in dB: a hard strike has more of the high ones. */
  readonly duller?: number
  /** How fast its lowest partial dies, in dB a second. The tenth dies twice as fast. */
  readonly falls?: number
  /** How far it is out of tune, in cents. */
  readonly cents?: number
  /** Seconds of nothing before it is struck. */
  readonly before?: number
  /** How loud the hiss of the recording is. */
  readonly hiss?: number
  readonly partials?: number
  readonly rate?: number
}

/** The pitch of the partial with this number, in Hz: a stiff string has them a little wide. */
export const pitchOf = (hz: number, k: number): number => hz * k * Math.sqrt(1 + 0.0002 * k * k)

/** Both sides of a string: each partial lies a little more to one of them. */
export function struck({
  hz,
  seconds,
  level = 0.3,
  duller = 1.5,
  falls = 6,
  cents = 0,
  before = 0.012,
  hiss = 0,
  partials = 16,
  rate = RATE,
}: Strike): Float32Array[] {
  const frames = Math.round(seconds * rate)
  const sides = [0, 1].map(() => new Float64Array(frames))
  const first = Math.round(before * rate)
  for (let k = 1; k <= partials; k += 1) {
    const at = pitchOf(hz * 2 ** (cents / 1200), k)
    if (at > 0.45 * rate) break
    const gain = level * 10 ** ((-duller * (k - 1)) / 20)
    const keeps = 10 ** (-(falls * (1 + (k - 1) / 9)) / 20 / rate)
    const gains = [0.3, -0.3].map((lies) => gain * (1 + lies * Math.cos(k)))
    // Turned on from frame to frame, which is quicker than a sine for each.
    const step = (2 * Math.PI * at) / rate
    const [cos, sin] = [keeps * Math.cos(step), keeps * Math.sin(step)]
    let [x, y] = [Math.cos(0.4 * k), Math.sin(0.4 * k)]
    for (let i = first; i < frames; i += 1) {
      sides[0][i] += gains[0] * y
      sides[1][i] += gains[1] * y
      const next = x * cos - y * sin
      y = x * sin + y * cos
      x = next
    }
  }
  const random = seededRandom(Math.round(hz * 100), 'the hiss of a string')
  return sides.map((side) => Float32Array.from(side, (value) => value + hiss * (2 * random() - 1)))
}

/** Two recordings at once. */
export const together = (one: readonly Float32Array[], other: readonly Float32Array[]) =>
  one.map((channel, side) => channel.map((value, i) => value + (other[side][i] ?? 0)))

/** The first seconds of a recording. */
export const cut = (channels: readonly Float32Array[], seconds: number, rate = RATE) =>
  channels.map((channel) => channel.slice(0, Math.round(seconds * rate)))

export const audioOf = (channels: readonly Float32Array[], sampleRate = RATE) => ({
  ...{ channels, sampleRate },
})

/** What is asked for of a string that is cut: how it goes on, beside a longer recording of it or by itself. */
export interface Ringing extends Partial<Pick<RingJob, 'evenly'>> {
  readonly hz: number
  /** When it is cut, and up to where it is wanted, in seconds. */
  readonly after?: number
  readonly until?: number
  readonly longer?: readonly Float32Array[]
  /** How fast the longer one goes by, and how many frames a second it has. */
  readonly pace?: number
  readonly rate?: number
}

/** A string that was cut, ringing on. */
export const ringing = (
  whole: readonly Float32Array[],
  { hz, evenly, after = 3, until = 7.5, longer, pace = 1, rate = RATE }: Ringing,
): readonly Float32Array[] =>
  rung({
    ...{ audio: audioOf(cut(whole, after)), frames: sec(until), hz, evenly },
    longer: longer && { audio: audioOf(longer, rate), pace: pace * (rate / RATE) },
  }).channels

/** How far the partials with these numbers are louder in one sound than in another for a second from here on, in dB. */
export const notesApart = (
  one: readonly Float32Array[],
  other: readonly Float32Array[],
  hz: number,
  from: number,
  numbers: readonly number[],
): number[] =>
  numbers.map((k) => {
    const [a, b] = [one, other].map((sound) =>
      sound.reduce((sum, side) => sum + toneIn(side, pitchOf(hz, k), sec(from), sec(from + 1)), 0),
    )
    return 20 * Math.log10(a / b)
  })

export const largest = (values: readonly number[]): number =>
  values.reduce((most, value) => Math.max(most, Math.abs(value)), 0)

/** The first frame in which two recordings are not the very same, or nothing where they are. */
export function differAt(
  one: readonly Float32Array[],
  other: readonly Float32Array[],
): number | undefined {
  if (one.length !== other.length) return 0
  const differs = one.flatMap((channel, side) => {
    const frames = Math.max(channel.length, other[side].length)
    for (let i = 0; i < frames; i += 1) if (channel[i] !== other[side][i]) return [i]
    return []
  })
  return differs.length > 0 ? Math.min(...differs) : undefined
}

/** A recording with so many frames of nothing put into it. */
export const parted = (
  channels: readonly Float32Array[],
  at: number,
  frames: number,
): Float32Array[] =>
  channels.map((channel) => {
    const longer = new Float32Array(channel.length + frames)
    longer.set(channel.subarray(0, at))
    longer.set(channel.subarray(at), at + frames)
    return longer
  })

/** How loud a stretch is, in dB, over all channels. */
export function loud(channels: readonly Float32Array[], from: number, to: number): number {
  let sum = 0
  for (const channel of channels) {
    for (let i = Math.max(0, from); i < Math.min(to, channel.length); i += 1) sum += channel[i] ** 2
  }
  return 10 * Math.log10(sum / ((to - from) * channels.length) + 1e-15)
}

/** How large one tone is in a stretch of a sound, whatever else sounds there. */
export function toneIn(channel: Float32Array, hz: number, from: number, to: number): number {
  let [re, im, weight] = [0, 0, 0]
  for (let i = from; i < to; i += 1) {
    const window = 1 - Math.cos((2 * Math.PI * (i - from)) / (to - from))
    re += window * channel[i] * Math.cos((2 * Math.PI * hz * i) / RATE)
    im += window * channel[i] * Math.sin((2 * Math.PI * hz * i) / RATE)
    weight += window
  }
  return (2 * Math.hypot(re, im)) / weight
}

/**
 * The sharpest edge in a stretch of a wave: what is left when everything smooth
 * is taken out of it, by its fourth differences. A click stands far over what
 * the sound itself has there.
 */
export function edge(channel: Float32Array, from: number, to: number): number {
  let most = 0
  for (let i = from; i < to; i += 1) {
    const [a, b, c, d, e] = channel.subarray(i - 2, i + 3)
    most = Math.max(most, Math.abs(a - 4 * b + 6 * c - 4 * d + e))
  }
  return most
}

/**
 * How far one sound is louder than another, in dB, all along a stretch of them:
 * in windows of so many frames, one beginning every 5 ms.
 */
export function apart(
  one: readonly Float32Array[],
  other: readonly Float32Array[],
  [from, to]: readonly [number, number],
  window = Math.round(0.03 * RATE),
): number[] {
  const hop = Math.round(0.005 * RATE)
  const count = Math.floor((to - from - window) / hop)
  return Array.from({ length: count }, (_, n) => {
    const at = from + n * hop
    return loud(one, at, at + window) - loud(other, at, at + window)
  })
}
