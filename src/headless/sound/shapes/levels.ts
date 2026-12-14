// How a sound comes in, dies away, is held and is made wide, and where it has
// gone. All of it works in place on the array it is given, so a layer needs
// no second one.

import { type Over, type Span } from './curves'
import { highPass } from './filters'
import { type Channels, type Sides } from './modes'
import { between, type Chance } from './noise'

/** Comes in and goes out over so many seconds, in place, along half a wave: no step and no corner. */
export function edges(
  x: Float32Array,
  rate: number,
  fadeIn: number,
  fadeOut: number,
): Float32Array {
  const frames = x.length
  const into = Math.min(frames, Math.round(fadeIn * rate))
  const out = Math.min(frames, Math.round(fadeOut * rate))
  for (let i = 0; i < into; i += 1) x[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / into)
  for (let i = 0; i < out; i += 1) {
    x[frames - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / out)
  }
  return x
}

/** Dies away by 60 dB in so many seconds, in place. */
export function dying(x: Float32Array, rate: number, seconds: number): Float32Array {
  const fall = Math.exp(-Math.log(1000) / Math.max(1, seconds * rate))
  let level = 1
  for (let i = 0; i < x.length; i += 1) {
    x[i] *= level
    level *= fall
  }
  return x
}

/** Frames over which a level that moves goes in a straight line. */
const STEP = 32

/** `x` at a level that moves, in place. */
export function leveled(x: Float32Array, level: Over): Float32Array {
  const frames = x.length
  let from = level(0)
  for (let start = 0; start < frames; start += STEP) {
    const end = Math.min(frames, start + STEP)
    const to = level(end / frames)
    const step = (to - from) / (end - start)
    for (let i = start; i < end; i += 1) x[i] *= from + step * (i - start)
    from = to
  }
  return x
}

/** Held inside 1 without a corner, in place, after a `push`: what is far under it stays as it was. */
export function soften(x: Float32Array, push: number): Float32Array {
  for (let i = 0; i < x.length; i += 1) x[i] = Math.tanh(push * x[i]) / push
  return x
}

/** The first frame after which a sound stays so many dB under its loudest. 0 for silence. */
export function goneAt(channels: Channels, rate: number, db: number): number {
  const frames = channels[0].length
  const size = Math.max(1, Math.round(rate * 0.005))
  const count = Math.ceil(frames / size)
  const power = new Float64Array(count)
  let most = 0
  for (const x of channels) {
    for (let n = 0; n < count; n += 1) {
      let sum = 0
      for (let i = n * size, end = Math.min(frames, i + size); i < end; i += 1) sum += x[i] * x[i]
      power[n] += sum
    }
  }
  for (let n = 0; n < count; n += 1) if (power[n] > most) most = power[n]
  if (most === 0) return 0
  const floor = most * 10 ** (-db / 10)
  let last = count - 1
  while (last > 0 && power[last] < floor) last -= 1
  return Math.min(frames, (last + 1) * size)
}

/**
 * A left and a right from one channel: the middle is that channel as it was,
 * and what is added to one side is taken from the other. What is added is the
 * sound smeared over some 20 ms, as walls close by give it back. Nothing low
 * is in it, which would not be heard as wide.
 */
export function widened(mid: Float32Array, span: Span, chance: Chance): Sides {
  const side = mid.slice()
  highPass(side, span, 180)
  for (const [least, most] of [
    [0.0031, 0.0047],
    [0.0062, 0.0081],
    [0.0103, 0.0137],
  ]) {
    smear(side, Math.max(1, Math.round(between(chance, least, most) * span.rate)), span.round)
  }
  const left = new Float32Array(mid.length)
  const right = new Float32Array(mid.length)
  for (let i = 0; i < mid.length; i += 1) {
    left[i] = mid[i] + side[i]
    right[i] = mid[i] - side[i]
  }
  return [left, right]
}

/** An all-pass: as strong at every pitch as before, and spread in time. */
function smear(x: Float32Array, delay: number, round: boolean): void {
  const line = new Float32Array(delay)
  const gain = 0.62
  const frames = x.length
  let place = 0
  // A loop is begun a little before its start, with what its end leaves behind.
  for (let i = round ? -Math.min(frames, 16 * delay) : 0; i < frames; i += 1) {
    const held = line[place]
    const into = x[i < 0 ? i + frames : i] + gain * held
    line[place] = into
    place += 1
    if (place === delay) place = 0
    if (i >= 0) x[i] = held - gain * into
  }
}

/** The longest fold of a loop, in seconds. */
const FOLD = 0.25

/**
 * The first `frames` of each channel made to go round: what comes after them
 * fades out over their start, which fades in. The two are added so that their
 * level stands still whether they are much alike, as two rounds of a phrase
 * are, or have nothing to do with each other.
 */
export function foldRound(channels: Channels, frames: number, span?: Pick<Span, 'rate'>): Channels {
  const fold = (x: Float32Array): Float32Array => {
    const over = Math.min(frames, x.length - frames, span ? Math.round(FOLD * span.rate) : Infinity)
    const loop = x.slice(0, frames)
    let both = 0
    let first = 0
    let second = 0
    for (let i = 0; i < over; i += 1) {
      both += x[i] * x[frames + i]
      first += x[i] * x[i]
      second += x[frames + i] * x[frames + i]
    }
    // Two ends of a tone may be each other's opposite, and what is left of them is brought up.
    const alike = first > 0 && second > 0 ? Math.max(-0.9, both / Math.sqrt(first * second)) : 1
    for (let i = 0; i < over; i += 1) {
      const rise = (i + 0.5) / over
      const fall = 1 - rise
      const even = 1 / Math.sqrt(rise * rise + fall * fall + 2 * alike * rise * fall)
      loop[i] = (x[i] * rise + x[frames + i] * fall) * even
    }
    return loop
  }
  const [left, right] = channels
  return right ? [fold(left), fold(right)] : [fold(left)]
}
