// Air that is pushed away at once: a wall of it, a pull after the push, and
// then everything the push set going: the ground, what it tore, and the
// echoes of it from further and further away. The larger it was the longer
// each of these takes, and so the lower it sounds.
//
// How far away it was is heard from what is missing. Air takes the top of a
// sound first, and a push that came by many ways is no push any more but a
// swell, with more of the roll in it than of the blow.

import {
  bandPass,
  between,
  type Chance,
  dull,
  dying,
  highPass,
  lay,
  leveled,
  lowPass,
  moments,
  noise,
  type Over,
  ping,
  ringing,
  seldomLarge,
  type Sides,
  soften,
  type Span,
  thin,
  wander,
} from '../shape'
import { amount, defineKind, type Taken } from './kind'

const handles = {
  size: amount('from a cap to a building', 0.5, { varies: 0.12 }),
  hardness: amount('from a thud to a crack', 0.6, { varies: 0.25 }),
  rumble: amount('what rolls on after it, from nothing to a long roll', 0.3),
  crackle: amount('torn air and flying parts, from none to many', 0.2),
  distance: amount('from here to far away', 0.1),
}

export const burst = defineKind({
  about: 'Air is pushed at once: a pop, a clap, a shot, an explosion, thunder.',
  handles,
  lasts: 'rings out',
  width: ({ size }) => 0.3 + 0.6 * size,
  attack: 0.001,
  air: 0.2,
  detune: 2,
  async make({ take, span, shift, chance, breathe }) {
    const { distance, rumble, crackle } = take
    const times = timesOf(take, shift)
    const frames = Math.min(span.frames, Math.ceil(times.all * span.rate))
    const own: Span = { rate: span.rate, frames, round: false }
    const out: Sides = [new Float32Array(frames), new Float32Array(frames)]

    blow(out, own, take, times, shift, chance('blow'))
    if (littleOf(take.size) > 0) letGo(out, own, take, shift, chance('let go'))
    tornAir(out, own, take, times, chance)
    for (const x of out) soften(x, 1.6)
    await breathe()
    if (rumble > 0) roll(out, own, take, times, chance)
    if (crackle > 0) snaps(out, own, take, times, chance('snaps'))
    await breathe()

    const top = 20_000 * 0.013 ** distance
    for (const x of out) {
      // As much was pulled as was pushed, so what is slower than the push is not there.
      thin(highPass(x, own, 0.1 / times.push), own, 0.2 / times.push)
      if (distance > 0) dull(lowPass(x, own, top), own, 1.5 * top)
    }
    return out
  },
})

type Handles = Taken<typeof handles>

/** How long each part of it takes, in seconds. */
interface Times {
  /** From the first of the push until it turns to a pull. */
  readonly push: number
  /** Until the air that was torn is 60 dB down. */
  readonly dies: number
  readonly rolls: number
  readonly snaps: number
  /** Over how long what came by many ways arrives. */
  readonly late: number
  readonly all: number
}

function timesOf({ size, rumble, crackle, distance }: Handles, shift: number): Times {
  const push = (0.0003 * 50 ** size) / shift
  const dies = 0.045 * 55 ** size
  const rolls = rumble > 0 ? (0.4 + 1.1 * size) * (0.8 + 6.5 * rumble) : 0
  const snapping = crackle > 0 ? (0.25 + 0.9 * size) * (0.6 + 1.6 * crackle) : 0
  const late = (0.2 + 0.6 * size) * distance ** 1.5
  const little = littleOf(size) > 0 ? 0.25 + OUT_SEC : 0
  const all = late + Math.max(1.15 * dies, rolls, snapping, 12 * push, little, 0.05)
  return { push, dies, rolls, snaps: snapping, late, all }
}

/**
 * How much of it is a little air let go of, 1, and how much a wall of it that
 * runs ahead of a blast, 0. A clap of two hands has next to nothing of the
 * second, and a shot nothing of the first.
 */
const littleOf = (size: number): number => 1 - swell(Math.max(0, size - 0.15), 0.3)

/** Something by the seconds since it began, as a filter and a level ask for it. */
const after =
  ({ rate, frames }: Span, at: (seconds: number) => number): Over =>
  (share) =>
    at((share * frames) / rate)

/** Up over a time, from nothing to 1. */
const swell = (seconds: number, over: number): number =>
  seconds >= over ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * seconds) / over)

/**
 * The wall of air and what it throws against the ground, and the low tone of
 * as much air as was moved. From far away it comes by many ways, each a
 * little later.
 */
function blow(
  [left, right]: Sides,
  span: Span,
  { size, hardness, distance }: Handles,
  { push, late }: Times,
  shift: number,
  chance: Chance,
): void {
  const { rate, frames } = span
  const wall = wave(push, hardness, span)
  // A little air has no wall to it unless it goes off like a cap.
  const little = littleOf(size)
  const walled = 1 - little + little * hardness ** 3
  for (let i = 0; i < wall.length; i += 1) wall[i] *= walled
  const arrives = [{ at: 0, gain: (1 - distance) ** 1.2 }]
  const echoes = 2 + Math.round(4 * size)
  for (let n = 0; n < echoes; n += 1) {
    const at = (0.004 + 0.13 * size) * between(chance, 0.15, 1)
    arrives.push({ at, gain: 0.5 * (1 - distance) * between(chance, 0.3, 1) * 0.8 ** n })
  }
  const ways = Math.round(26 * distance)
  for (let n = 0; n < ways; n += 1) {
    const way = chance()
    arrives.push({ at: late * (0.05 + 1.5 * way), gain: 0.5 * distance * Math.sin(Math.PI * way) })
  }
  const drive = new Float32Array(Math.min(frames, Math.ceil((2 * late + 0.2) * rate) + wall.length))
  for (const { at, gain } of arrives) {
    const turned = at > 0 && chance() < 0.3 ? -gain : gain
    lay(drive, wall, Math.round(at * rate), turned)
    const side = at > 0 ? between(chance, -0.5, 0.5) : 0
    lay(left, wall, Math.round(at * rate), turned * (1 - side))
    lay(right, wall, Math.round(at * rate), turned * (1 + side))
  }
  // The low tone of it, a little higher while the push lasts.
  const hz = 900 * 0.042 ** size * shift
  const ring = 0.05 * 22 ** size
  const modes = [
    { hz, level: 1, ring },
    { hz: 1.63 * hz, level: 0.5, ring: 0.6 * ring },
  ]
  const [low] = ringing(drive, modes, span, (seconds) => 1 + 0.9 * Math.exp((-9 * seconds) / ring))
  let most = 1e-9
  for (const sample of low) most = Math.max(most, Math.abs(sample))
  const gain = ((0.55 + 0.35 * size) * walled) / most
  lay(left, low, 0, gain)
  lay(right, low, 0, gain)
}

/** The places at which a little air gets out, and over how many seconds. */
const WAYS_OUT = 4
const OUT_SEC = 0.03

/**
 * A little air that is let go of, from between two hands or out of the neck of
 * a bottle. It tears on its way out, at more than one place and not all at
 * once, and what is heard is the hollow it leaves.
 */
function letGo(
  out: Sides,
  span: Span,
  { size, hardness, distance }: Handles,
  shift: number,
  chance: Chance,
): void {
  const { rate, frames } = span
  const hz = 2800 * 0.03 ** size * 2 ** (hardness - 0.6) * shift
  const torn: Span = { rate, frames: Math.min(frames, Math.ceil(0.25 * rate)), round: false }
  const dies = 0.09 + 0.3 * size
  const air = new Float32Array(frames)
  for (let n = 0; n < WAYS_OUT; n += 1) {
    const at = n === 0 ? 0 : OUT_SEC * between(chance, 0.15, 1)
    const gain = n === 0 ? 1 : between(chance, 0.3, 0.9)
    lay(air, dying(noise(torn, chance), rate, dies), Math.round(at * rate), gain)
  }
  const over = air.slice()
  bandPass(air, span, hz, 2.5)
  bandPass(over, span, 2.3 * hz, 2.5)
  const strength = 1.6 * littleOf(size) * (1 - distance)
  for (const x of out) {
    lay(x, air, 0, strength)
    lay(x, over, 0, 0.35 * strength)
  }
}

/**
 * A push of air and the pull after it, which take as much as they gave: what
 * passes is a wall of air and not a wind. How steep the wall is makes the
 * crack. One that would take longer than it is heard ends with the span: a
 * burst that sinks each time it comes has a push of minutes before long.
 */
function wave(push: number, hardness: number, { rate, frames }: Span): Float32Array {
  const rise = 0.00002 + 1.6 * push * (1 - hardness) ** 2
  const into = Math.max(1, Math.round(rise * rate))
  const x = new Float32Array(Math.min(frames, into + Math.ceil(7 * push * rate)))
  for (let i = 0; i < x.length; i += 1) {
    const since = Math.max(0, i - into) / (push * rate)
    x[i] = swell(i + 1, into + 1) * (1 - since) * Math.exp(-since)
  }
  return x
}

/** The air that was torn: a rush that starts as bright as the blow was hard and has no top left at its end. */
function tornAir(
  out: Sides,
  span: Span,
  { size, hardness, distance }: Handles,
  { push, dies, late }: Times,
  chance: (...purpose: (string | number)[]) => Chance,
): void {
  const top = 260 * 60 ** hardness
  const bottom = 70 + 700 * (1 - size) ** 2
  const uneven = wander(chance('uneven'), span, 5 + 14 * (1 - size))
  const corner = after(span, (at) => bottom + top * Math.exp((-7 * at) / dies))
  const level = after(
    span,
    (at) =>
      swell(at, Math.max(0.0005, 0.4 * push + late)) *
      Math.exp((-6.9 * Math.max(0, at - late)) / dies),
  )
  const strength = (0.3 + 0.5 * hardness) * (1 - 0.4 * distance) * (1 - 0.8 * littleOf(size))
  out.forEach((x, side) => {
    const air = noise(span, chance('air', side), 'pink')
    lowPass(air, span, corner)
    leveled(air, (share) => strength * level(share) * (1 + 0.6 * uneven(share)))
    lay(x, air, 0)
  })
}

/** What rolls on: the same blow from hills and walls, in waves that swell and sink as it gets lower and weaker. */
function roll(
  out: Sides,
  span: Span,
  { size, rumble, distance }: Handles,
  { rolls, late }: Times,
  chance: (...purpose: (string | number)[]) => Chance,
): void {
  const waves = wander(chance('waves'), span, 1.5 / (0.4 + size))
  const into = 0.03 + 0.1 * size + 1.4 * late
  const level = after(span, (at) => swell(at, into) * Math.exp((-4.4 * at) / rolls))
  const top = 320 + 700 * (1 - size)
  const corner = after(span, (at) => 60 + top * Math.exp((-3.2 * at) / rolls))
  const strength = 0.2 * rumble ** 0.7 * (1 + 3 * distance)
  const both = noise(span, chance('roll'), 'pink')
  out.forEach((x, side) => {
    const far = noise(span, chance('roll', side), 'pink')
    for (let i = 0; i < far.length; i += 1) far[i] = 0.8 * both[i] + 0.6 * far[i]
    lowPass(far, span, corner)
    // Waves by decibels: what is twice as loud now is half as loud a second later.
    leveled(far, (share) => strength * level(share) * 10 ** (0.45 * waves(share)))
    lay(x, far, 0)
  })
}

/**
 * Air that tears and parts that fly: snaps, dense at first and then one now
 * and then. The first are air and have no tone. Some of the later ones are
 * pieces that come down, and have a little.
 */
function snaps(
  out: Sides,
  span: Span,
  { size, crackle, distance }: Handles,
  { snaps: seconds, late }: Times,
  chance: Chance,
): void {
  const { rate, frames } = span
  const [left, right] = out
  const densest = 50 * 22 ** crackle
  const often = after(span, (at) =>
    at < late || at > late + seconds ? 0 : densest * Math.exp((-4 * (at - late)) / seconds) + 4,
  )
  const strength = (0.2 + 0.45 * crackle) * (1 - 0.8 * distance)
  for (const at of moments(chance, span, often, 0.5)) {
    const far = (at / rate - late) / seconds
    const level = strength * seldomLarge(chance, 0.05, 1, 1.6) * Math.exp(-2.2 * far)
    const side = between(chance, -1, 1)
    if (chance() < 0.7 * far + 0.1) {
      const hz = seldomLarge(chance, 500, 5000, 1) * (1.2 - 0.6 * size)
      ping(out, span, at, { hz, level, ring: 18 / hz + 0.004, side })
      continue
    }
    const length = Math.max(
      2,
      Math.round(rate * seldomLarge(chance, 0.00006, 0.0004 + 0.001 * size)),
    )
    for (let i = 0; i < length && at + i < frames; i += 1) {
      const y = level * (1 - (2 * i) / (length - 1))
      left[at + i] += y * (1 - side)
      right[at + i] += y * (1 + side)
    }
  }
}
