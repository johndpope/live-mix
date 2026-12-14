// How loud a sound is along its length, in steps of a few milliseconds: what
// says where it begins, when it is at its full level, and when it has gone.

/** The length of a step. Two to three of them hold a cycle of the lowest note there is. */
const STEP_SEC = 0.005
/** What counts as the loudest moment of a sound lasts this long. */
const LOUDEST_SEC = 0.05
/** A sound has gone, and has not begun, where it is this far under its full level, as a power. */
const GONE = 1e-4
/** Where a sound is at its stillest is looked for in stretches of this length. */
const STILL_SEC = 0.05
/** It is at its full level from 1 dB under the top of its first climb. */
const FULL = 10 ** -0.1
/** Its first climb is the one that comes within 3 dB of the loudest there is. */
const NEARLY = 0.5
/**
 * A sound speaks from where it is 10 dB under the loudest of its first moments:
 * that is when a listener takes it to begin, whatever breath or bow came before.
 */
const SPEAKS = 0.1
const FIRST_SEC = 1.2

/**
 * A channel without the constant it comes to rest on, which some recorders
 * leave in every sample. Nobody hears it, but a tail that ends on it would
 * never die away. A channel with none is given back as it is.
 *
 * The mean of all of it would not do: a bass drum's own wave has one as well.
 */
export function atRest(channel: Float32Array, rate: number): Float32Array {
  const span = Math.max(1, Math.round(STILL_SEC * rate))
  // What is hardly longer than one stretch has no rest in it.
  if (channel.length < 2 * span) return channel
  let stillest = Infinity
  let constant = 0
  // From the end back, since that is where most sounds come to rest.
  for (let end = channel.length; end >= span; end -= span) {
    let sum = 0
    let squares = 0
    for (let i = end - span; i < end; i += 1) {
      sum += channel[i]
      squares += channel[i] * channel[i]
    }
    const mean = sum / span
    const moves = squares / span - mean * mean
    if (moves < stillest) {
      stillest = moves
      constant = mean
    }
  }
  // Where it still moves by more than that, the mean comes from where the stretch happens to lie.
  return constant * constant > stillest ? channel.map((value) => value - constant) : channel
}

export interface Levels {
  readonly stepSec: number
  /** The mean power of each step, over all channels. */
  readonly power: Float64Array
  /** The same over five steps, which is steady even on the lowest notes. */
  readonly smooth: Float64Array
  /** The largest of `smooth`. */
  readonly loudest: number
}

export function levelsOf(audio: readonly Float32Array[], frames: number, rate: number): Levels {
  const step = Math.max(1, Math.round(STEP_SEC * rate))
  const count = Math.ceil(frames / step)
  const power = new Float64Array(count)
  for (const channel of audio) {
    for (let n = 0; n < count; n += 1) {
      const end = Math.min(frames, (n + 1) * step)
      let sum = 0
      for (let i = n * step; i < end; i += 1) sum += channel[i] * channel[i]
      power[n] += sum / ((end - n * step) * audio.length)
    }
  }
  const smooth = new Float64Array(count)
  let loudest = 0
  for (let n = 0; n < count; n += 1) {
    const at = (m: number): number => power[Math.min(count - 1, Math.max(0, m))]
    smooth[n] = (at(n - 2) + 2 * at(n - 1) + 2 * at(n) + 2 * at(n + 1) + at(n + 2)) / 8
    if (smooth[n] > loudest) loudest = smooth[n]
  }
  return { stepSec: step / rate, power, smooth, loudest }
}

/** The mean power of the loudest 50 ms, or of the whole of a shorter sound. */
export function loudestPower({ power, stepSec }: Levels): number {
  const span = Math.min(power.length, Math.round(LOUDEST_SEC / stepSec))
  let sum = 0
  let most = 0
  for (let n = 0; n < power.length; n += 1) {
    sum += power[n] - (n >= span ? power[n - span] : 0)
    if (n >= span - 1 && sum > most) most = sum
  }
  return most / span
}

/** Where a sound begins, speaks, is at its full level and has gone, in seconds from the start of the file. */
export interface Shape {
  readonly beginSec: number
  readonly speaksSec: number
  readonly fullSec: number
  readonly goneSec: number
}

export function shapeOf(levels: Levels, seconds: number): Shape {
  const { power, smooth, loudest, stepSec } = levels
  const count = power.length
  let begin = 0
  while (begin < count - 1 && power[begin] < GONE * loudest) begin += 1
  let early = 0
  const moments = Math.min(count, begin + Math.round(FIRST_SEC / stepSec))
  for (let n = begin; n < moments; n += 1) early = Math.max(early, smooth[n])
  let speaks = begin
  while (smooth[speaks] < SPEAKS * early) speaks += 1
  let near = begin
  while (near < count - 1 && smooth[near] < NEARLY * loudest) near += 1
  // On from there to the top of the climb, over the small dips of a beating tone.
  let top = near
  for (let n = near; n < count && n - top <= 4; n += 1) if (smooth[n] > smooth[top]) top = n
  let full = begin
  while (full < top && power[full] < FULL * smooth[top]) full += 1
  let gone = count
  while (gone > full + 1 && smooth[gone - 1] < GONE * loudest) gone -= 1
  return {
    beginSec: begin * stepSec,
    speaksSec: speaks * stepSec,
    fullSec: full * stepSec,
    goneSec: Math.min(seconds, gone * stepSec),
  }
}
