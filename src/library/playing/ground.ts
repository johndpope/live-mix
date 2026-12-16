// The sound as the rest of this folder looks at it: one channel, at a rate that
// holds every note there is and not much more, and what is known of it moment by
// moment. A moment is a hundredth of a second.

/** Time between two moments. */
export const HOP_SEC = 0.01
/** The rate notes are looked for at is not under this: the highest note of a piano has its octave in it. */
const LEAST_RATE = 14000
/** A mix of the channels with less than this of their power has lost them: one is the other turned over. */
const CANCELLED = 0.1

/** One channel at a lower rate, in moments. */
export interface Ground {
  readonly samples: Float32Array
  readonly rate: number
  /** How many moments it has: the last of them may go on past its end. */
  readonly hops: number
  readonly seconds: number
  /** Whether what comes after its end is its start. */
  readonly round: boolean
}

/** No recording holds a sample this far over full scale. What is, or is no number at all, is broken. */
const BROKEN = 1e6

/** A channel with silence for what is broken: one such sample would spoil every sum it is in. */
const counted = (channel: Float32Array): Float32Array =>
  channel.every((value) => Math.abs(value) < BROKEN)
    ? channel
    : channel.map((value) => (Math.abs(value) < BROKEN ? value : 0))

/** All channels as one, or the loudest of them where together they cancel. */
export function mixOf(channels: readonly Float32Array[]): Float32Array {
  if (channels.length === 0) return new Float32Array(0)
  const audio = channels.map(counted)
  if (audio.length === 1) return audio[0]
  const frames = audio.reduce((least, { length }) => Math.min(least, length), Infinity)
  const mix = new Float32Array(frames)
  let loudest = audio[0]
  let most = -1
  let all = 0
  for (const channel of audio) {
    let power = 0
    for (let i = 0; i < frames; i += 1) {
      const value = channel[i]
      power += value * value
      mix[i] += value / audio.length
    }
    all += power / audio.length
    if (power > most) {
      most = power
      loudest = channel
    }
  }
  let mixed = 0
  for (let i = 0; i < frames; i += 1) mixed += mix[i] * mix[i]
  return mixed < CANCELLED * all ? loudest.subarray(0, frames) : mix
}

/** Every `by`th sample, with what lies over the new rate taken out first. */
function thinned(samples: Float32Array, by: number): Float32Array {
  if (by === 1) return samples
  const half = 10 * by
  const taps = new Float64Array(half + 1)
  let sum = 0
  for (let i = 0; i <= half; i += 1) {
    const x = (Math.PI * 0.9 * i) / by
    taps[i] = (i === 0 ? 1 : Math.sin(x) / x) * (0.5 + 0.5 * Math.cos((Math.PI * i) / (half + 1)))
    sum += i === 0 ? taps[i] : 2 * taps[i]
  }
  for (let i = 0; i <= half; i += 1) taps[i] /= sum
  const count = Math.ceil(samples.length / by)
  const out = new Float32Array(count)
  for (let n = 0; n < count; n += 1) {
    const at = n * by
    let value = taps[0] * samples[at]
    if (at >= half && at + half < samples.length) {
      for (let i = 1; i <= half; i += 1) value += taps[i] * (samples[at - i] + samples[at + i])
    } else {
      for (let i = 1; i <= half; i += 1) {
        value += taps[i] * ((samples[at - i] ?? 0) + (samples[at + i] ?? 0))
      }
    }
    out[n] = value
  }
  return out
}

export function groundOf(mix: Float32Array, sampleRate: number, round: boolean): Ground {
  const by = Math.max(1, Math.floor(sampleRate / LEAST_RATE))
  const samples = thinned(mix, by)
  const rate = sampleRate / by
  const hops = Math.max(1, Math.ceil(samples.length / (HOP_SEC * rate)))
  return { samples, rate, hops, seconds: mix.length / sampleRate, round }
}

/** What each sample of a look counts for: nothing at its two ends, so that it has no edges, and 1 all together. */
export const windowOf = (size: number): Float64Array =>
  Float64Array.from(
    { length: size },
    (_, i) => (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / size)) * (2 / size),
  )

/**
 * A look as long at every rate, in samples, and how many the transform it is seen
 * through takes: a power of two about twice as long.
 */
export function lengthsOf(seconds: number, rate: number): { length: number; whole: number } {
  const length = Math.round(seconds * rate)
  return { length, whole: 2 ** Math.round(Math.log2(2 * length)) }
}

/**
 * A look at some samples from `from` on, as long as `window`. Before the first
 * of them and after the last there is nothing, unless they go round.
 */
export function lookAt(
  samples: Float32Array,
  from: number,
  window: Float64Array,
  round: boolean,
  into: Float64Array,
): void {
  const size = window.length
  const count = samples.length
  if (from >= 0 && from + size <= count) {
    for (let i = 0; i < size; i += 1) into[i] = samples[from + i] * window[i]
    return
  }
  for (let i = 0; i < size; i += 1) {
    const at = round ? (((from + i) % count) + count) % count : from + i
    into[i] = (samples[at] ?? 0) * window[i]
  }
}

/** Where a top lies between three places next to one another, from the middle one: -0.5 to 0.5. */
export function topBetween(before: number, here: number, after: number): number {
  const bend = before - 2 * here + after
  return bend < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (before - after)) / bend)) : 0
}

/** The sample a moment begins at: not every rate has a whole number of them in a moment. */
export const sampleAt = (ground: Ground, moment: number): number =>
  Math.round(moment * HOP_SEC * ground.rate)
