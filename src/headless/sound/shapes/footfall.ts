// What is heard of a foot where the ground is not simply hard: it gives way
// bit by bit, it is thrown up and comes down again, it sucks at the sole, it
// is dragged over. Each part comes back at a strength of its own, and
// whoever asks for it lays it in with `mixed`.

import { bodyModes } from '../materials'
import { type Span, wander } from './curves'
import { lay, moments, seldomLarge } from './events'
import { bandPass, highPass } from './filters'
import { type Fall, slides, snap } from './grains'
import { type Knocks, type Loose } from './grounds'
import { leveled } from './levels'
import { type Channels, ping, type Sides } from './modes'
import { between, type Chance, noise, rmsOf } from './noise'

/** One step, as whatever is under it feels it. */
export interface Foot {
  readonly span: Span
  /** From a child on its toes, 0, to a giant, 1. */
  readonly weight: number
  /** What every pitch is multiplied by. */
  readonly shift: number
  /** Seconds from the heel to the toe, and how hard the toe comes down against the heel. */
  readonly roll: number
  readonly toe: number
  readonly chance: (...purpose: (string | number)[]) => Chance
}

/** The first so many seconds of a step, for a part of it that is over by then. */
export const first = (span: Span, seconds: number): Span => ({
  ...span,
  frames: Math.min(span.frames, Math.ceil(seconds * span.rate)),
})

const empty = ({ frames }: Span): Sides => [new Float32Array(frames), new Float32Array(frames)]
const both = (make: (side: number) => Float32Array): Sides => [make(0), make(1)]

/** The level of the loudest hundredth of a second of `part`. */
export function loudestOf(part: Channels, rate: number): number {
  const size = Math.round(0.01 * rate)
  let most = 0
  for (const x of part) {
    for (let at = 0; at < x.length; at += size) {
      most = Math.max(most, rmsOf(x.subarray(at, at + size)))
    }
  }
  return most
}

/** Lays `part` into `out` with its loudest hundredth of a second so many dB over or under `against`. */
export function mixed(out: Sides, part: Channels, db: number, rate: number, against = 1): void {
  const strength = loudestOf(part, rate)
  if (strength === 0) return
  const gain = (against * 10 ** (db / 20)) / strength
  const [left, right = left] = part
  lay(out[0], left, 0, gain)
  lay(out[1], right, 0, gain)
}

/**
 * How much of the weight is on what gives way at each moment. It is never
 * there at once, as what is loose has to be pressed together first, and more
 * of it is moved by the ball of the foot than by the heel.
 */
function pressed({ roll, toe }: Foot, rise: number, long: number): (seconds: number) => number {
  const full = roll + 1.5 * rise
  return (t) => {
    const heel = t < rise ? t / rise : Math.exp(-(t - rise) / (0.05 * long))
    if (t < roll) return 0.55 * heel
    const ball = t < full ? (t - roll) / (full - roll) : Math.exp(-(t - full) / (0.09 * long))
    return 0.55 * heel + toe * ball
  }
}

/** What lies loose gives way, bit by bit, for as long as the foot is on it. `wet` holds it together. */
export function givesWay(foot: Foot, loose: Loose, wet: number): Sides {
  const { span, weight, shift, toe, chance } = foot
  const { rate, frames } = span
  const firm = { ...foot, toe: Math.min(1, 1.3 * toe) }
  const press = pressed(firm, loose.rise, loose.long * (0.8 + 0.4 * weight))
  const often = (share: number): number =>
    loose.often * (0.6 + 0.8 * weight) * Math.min(1, press((share * frames) / rate))
  const down = 2 ** (0.6 - 1.2 * weight) * (1 - 0.35 * wet) * shift
  const low = loose.low * down
  const high = loose.high * down
  const draw = chance('grains')
  const out = empty(span)
  const falls: Fall[] = []
  for (const at of moments(chance('when'), span, often, 0.4)) {
    // What still moves when the foot has gone is only what rolls back.
    const level = seldomLarge(draw, loose.least, 1, loose.lean) * Math.min(1, press(at / rate))
    const side = between(draw, -0.7, 0.7)
    falls.push({ at, level, which: Math.floor(draw() * 16), side })
    const along = Math.min(1, 0.4 * (1 - level) + 0.6 * draw())
    const hz = Math.min(0.4 * rate, low * (high / low) ** along)
    snap(out, span, at, { hz, level, side, swings: loose.swings }, draw)
  }
  const { tilt, follows, slide: share } = loose
  slides(out, span, falls, { low, high, tilt, follows, share }, chance)
  for (const x of out) highPass(x, span, 0.6 * low)
  return out
}

/** The larger pieces are pushed against each other, and a few still come to rest when the foot has gone. */
export function knocks(
  foot: Foot,
  { often, size, material, ring, contact }: Omit<Knocks, 'level'>,
): Sides {
  const { span, weight, shift, toe, chance } = foot
  const { rate, frames } = span
  const press = pressed({ ...foot, toe: Math.min(1, 1.3 * toe) }, 0.02, 1.6)
  const count = (share: number): number =>
    often * (0.6 + 0.8 * weight) * Math.min(1, press((share * frames) / rate))
  const draw = chance('knocks')
  const out = empty(span)
  for (const at of moments(chance('when they knock'), span, count, 0.3)) {
    const level = seldomLarge(draw, 0.2, 1, 1.5) * Math.sqrt(Math.min(1, press(at / rate)))
    const side = between(draw, -0.7, 0.7)
    const long = contact * between(draw, 0.6, 1.5)
    const piece = { material, size: size * between(draw, 0.4, 1.5), ring, shift }
    for (const mode of bodyModes(piece, draw, draw).slice(0, 9)) {
      if (mode.hz > 0.4 * rate) break
      // The longer they touch the less there is of what swings faster than that.
      const set = mode.level / (1 + (2 * mode.hz * long) ** 2)
      ping(out, span, at, { ...mode, level: level * set, side })
    }
  }
  return out
}

/** What water does when a foot comes down on it. */
export interface Splash {
  /** Seconds after the heel until the first drops are back. */
  readonly after: number
  /** How many drops a foot of middling weight throws up. */
  readonly drops: number
  /** How loud the flat of the sole is on it, and how loud the hole it closes over, in dB against the drops. */
  readonly slap: number
  readonly hole: number
}

/** A puddle that is stepped into. */
export const PUDDLE: Splash = { after: 0.004, drops: 350, slap: -14, hole: -6 }
/** A film of water: it is pressed out from under the sole, so the step is heard first and then the water. */
export const FILM: Splash = { after: 0.024, drops: 120, slap: -12, hole: 0 }

/**
 * Water is thrown up and comes down again as drops, each with a bubble that
 * rings, and closes over the hole the foot has made in it. `much` is how many
 * of the drops there are, as a share.
 */
export function splashes(
  { span, weight, shift, roll, chance }: Foot,
  { after, drops, slap: flat, hole: closes }: Splash,
  much = 1,
): Sides {
  const { rate, frames } = span
  const draw = chance('splash')
  const down = 2 ** (0.5 - weight) * shift
  const out = empty(span)

  const thrown = empty(span)
  const falls: Fall[] = []
  const count = Math.round(drops * much * (0.6 + 0.8 * weight))
  for (let n = 0; n < count; n += 1) {
    // Two waits after each other, up and down again: hardly any are back at once, and some are late.
    const wait = -0.1 * (Math.log(1 - 0.999 * draw()) + Math.log(1 - 0.999 * draw()))
    const at = Math.round((after + wait) * rate)
    const hz = 750 * 9 ** draw() * down
    const level = seldomLarge(draw, 0.12, 1, 1.2)
    const side = between(draw, -0.8, 0.8)
    const ring = between(draw, 20, 60) / hz
    const rise = between(draw, 1.02, 1.5)
    if (at >= frames) continue
    falls.push({ at, level, which: n, side })
    ping(thrown, span, at, { hz, level, ring, side }, rise)
  }
  const spray = { low: 900 * down, high: 7000 * down, tilt: 0.3, follows: 30, share: 0.7 }
  slides(thrown, span, falls, spray, chance)
  mixed(out, thrown, 0, rate)

  // The flat of the sole on it, once for the heel and once for the rest.
  const hit = (t: number): number => (t < 0 ? 0 : Math.min(1, t / 0.012) * Math.exp(-t / 0.04))
  const slap = both((side) => {
    const x = noise(span, chance('slap', side), 'pink')
    leveled(x, (share) => hit((share * frames) / rate) + 0.6 * hit((share * frames) / rate - roll))
    return bandPass(x, span, (share) => 1400 * down * 2 ** (-6 * share), 0.5)
  })
  mixed(out, slap, flat, rate)

  const hole = empty(span)
  for (let n = 0; n < 7; n += 1) {
    const hz = between(draw, 180, 320) * 2 ** (1.6 * draw()) * down
    const level = seldomLarge(draw, 0.3, 1, 1)
    const ring = between(draw, 10, 22) / hz
    const side = between(draw, -0.4, 0.4)
    const at = (0.03 + between(draw, 0, 0.16)) * rate
    ping(hole, span, at, { hz, level, ring, side }, between(draw, 1.1, 1.6))
  }
  mixed(out, hole, closes, rate)
  return out
}

/** Mud gives, is squeezed out at the sides, and sucks at the foot as it leaves. */
export function squelches({ span, weight, shift, roll, chance }: Foot): Sides {
  const { rate, frames } = span
  const draw = chance('mud')
  const down = 2 ** (0.5 - weight) * shift
  const out = empty(span)
  const leaves = roll + between(draw, 0.14, 0.22)
  for (let n = 0; n < 120; n += 1) {
    const late = draw() < 0.55
    const at = ((late ? leaves : 0.01) + between(draw, 0, late ? 0.13 : 0.1) * draw()) * rate
    const hz = between(draw, 160, 320) * 2 ** (2.6 * draw()) * down
    const level = seldomLarge(draw, 0.1, 1, 1.4)
    const ring = between(draw, 6, 16) / hz
    const side = between(draw, -0.5, 0.5)
    // What is pressed out sinks in pitch, and what is let in rises.
    const rise = late ? between(draw, 1.3, 2.4) : between(draw, 0.6, 1.1)
    ping(out, span, at, { hz, level, ring, side }, rise)
  }
  const hump = (t: number, middle: number, long: number): number =>
    Math.exp(-(((t - middle) / long) ** 2))
  out.forEach((x, side) => {
    const suck = noise(span, chance('suck', side), 'pink')
    const uneven = wander(chance('uneven'), span, 22)
    leveled(suck, (share) => {
      const t = (share * frames) / rate
      return (hump(t, 0.04, 0.04) + 0.8 * hump(t, leaves + 0.04, 0.05)) * 2 ** (2.5 * uneven(share))
    })
    const mouth = (share: number): number => {
      const t = (share * frames) / rate
      return (t < leaves ? 900 * 2 ** (-9 * t) : 420 * 2 ** (9 * (t - leaves))) * down
    }
    bandPass(suck, span, mouth, 2)
    lay(x, suck, 0, 0.9)
  })
  return out
}

/** The sole is dragged on, from before the toe is down. `scuff` is for how long. */
export function drags(
  { span, weight, shift, roll, chance }: Foot,
  hz: number,
  scuff: number,
): Sides {
  const { rate, frames } = span
  const draw = chance('scuff')
  const from = roll * between(draw, 0.6, 1)
  const long = 0.05 + 0.3 * scuff * between(draw, 0.8, 1.2)
  const centre = hz * 2 ** (0.5 - weight) * shift
  // A moment longer than it is dragged, in which the filter comes to rest.
  const heard = first(span, from + long + 0.02)
  const all = wander(chance('drag'), span, 30)
  const uneven = (share: number): number => all((share * heard.frames) / frames)
  return both((side) => {
    const x = noise(heard, chance('drag', side), 'white')
    leveled(x, (share) => {
      const t = (share * heard.frames) / rate - from
      if (t < 0 || t > long) return 0
      return Math.sin((Math.PI * t) / long) ** 1.3 * 2 ** (1.5 * uneven(share))
    })
    return bandPass(x, heard, (share) => centre * 2 ** (0.8 * uneven(share)), 0.8)
  })
}
