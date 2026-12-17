// What a recording is measured with before one stretch of it goes over into
// another: how loud each of them is, and how alike the two are.

/** The channels of a recording, all as long. */
export type Channels = readonly Float32Array[]

/** The mean power of the frames from `from` up to `to`, over all channels. */
export function powerIn(channels: Channels, from: number, to: number): number {
  let sum = 0
  for (const channel of channels) {
    for (let i = from; i < to; i += 1) sum += channel[i] * channel[i]
  }
  return sum / Math.max(1, (to - from) * channels.length)
}

/** The same in dB, far down where there is nothing. */
export const loudIn = (channels: Channels, from: number, to: number): number =>
  dbOf(powerIn(channels, from, to))

export const dbOf = (power: number): number => 10 * Math.log10(Math.max(power, 1e-20))

/**
 * How far a sound has come to rest at an edge, in dB: how much softer its last
 * `moment` frames before it are than its last `wide` frames, or its first ones
 * after it with `side` 1. Taken of the sound and of its steps from frame to
 * frame, and the smaller of the two: a sound that only passes through zero at
 * the edge is at its steepest there.
 */
export function restAt(
  channels: Channels,
  edge: number,
  side: -1 | 1,
  moment: number,
  wide: number,
): number {
  const begin = side < 0 ? edge - wide : edge
  const under = (of: Channels, frames: number): number => {
    const at = side < 0 ? frames - moment : 0
    return loudIn(of, 0, frames) - loudIn(of, at, at + moment)
  }
  const near = channels.map((channel) => channel.subarray(begin, begin + wide))
  const steps = near.map((channel) => channel.subarray(1).map((value, i) => value - channel[i]))
  return Math.min(under(near, wide), under(steps, wide - 1))
}

/**
 * How alike so many frames of two recordings are, one read from `at` and one
 * from `to`: 1 where one is the other, louder or softer, 0 where they have
 * nothing to do with each other, and -1 where one is the other upside down.
 */
export function alike(
  one: Channels,
  at: number,
  other: Channels,
  to: number,
  frames: number,
): number {
  let [both, first, second] = [0, 0, 0]
  one.forEach((channel, side) => {
    const beside = other[side]
    for (let i = 0; i < frames; i += 1) {
      const [a, b] = [channel[at + i], beside[to + i]]
      both += a * b
      first += a * a
      second += b * b
    }
  })
  return both / Math.sqrt(first * second || 1)
}

/** What two stretches are worth together: the power of each, and what they have in common. */
export interface Shared {
  readonly first: number
  readonly second: number
  readonly both: number
}

/** What the frames of one sound and the first ones of another are worth together. */
export function sharedBy(one: Float32Array, other: Float32Array): Shared {
  let [first, second, both] = [0, 0, 0]
  for (let i = 0; i < one.length; i += 1) {
    first += one[i] * one[i]
    second += other[i] * other[i]
    both += one[i] * other[i]
  }
  return { first, second, both }
}

/**
 * What a blend of two sounds is turned up by, `share` of the second in it, so
 * that its power goes from that of the one to that of the other. Two that are
 * alike add up as they are. Of two that are not, up to half the power is lost.
 */
export function heldUp(share: number, { first, second, both }: Shared): number {
  const [left, taken] = [1 - share, share]
  const wanted = left * first + taken * second
  const is = left * left * first + taken * taken * second + 2 * left * taken * Math.max(0, both)
  return is > 0 ? Math.sqrt(wanted / is) : 1
}

/** A power of two of frames that is about so many seconds long. */
export const framesOf = (seconds: number, rate: number): number =>
  2 ** Math.max(4, Math.round(Math.log2(seconds * rate)))
