// Many small things that happen by themselves: when they come, how large each
// is, and how one is laid into the sound of all. Rain, gravel and a fire are
// told from a machine by two things here: each comes without regard to the
// one before it, and nearly all of them are small.

import { type Moving, type Span, valueAt } from './curves'
import { type Chance } from './noise'

/** More than this in one layer are no events any more, but noise. */
const MOST = 400_000
/** In a bunch they come this many times as fast. */
const IN_A_BUNCH = 12

/**
 * The frames at which events come, in order: `perSecond` of them in a second
 * and no two that know of each other. `clumps` from 0 to 1 gathers as many of
 * them into bunches with gaps between.
 */
export function moments(
  chance: Chance,
  span: Span,
  perSecond: Moving,
  clumps: Moving = 0,
): number[] {
  const { rate, frames } = span
  const at: number[] = []
  let densest = 0
  for (let i = 0; i <= 64; i += 1) densest = Math.max(densest, valueAt(perSecond, i / 64))
  if (densest <= 0) return at
  const within = 1 / (densest * IN_A_BUNCH)
  let seconds = 0
  for (;;) {
    // Most waits in a bunch are short, so the ones between bunches are as much longer.
    const short = valueAt(clumps, (seconds * rate) / frames) * 0.88
    const apart = (1 / densest - short * within) / (1 - short)
    const mean = chance() < short ? within : apart
    seconds -= mean * Math.log(1 - chance())
    const frame = Math.floor(seconds * rate)
    if (frame >= frames || at.length >= MOST) return at
    // Where the rate is lower than its highest, so many of them are left out.
    if (typeof perSecond === 'number' || chance() * densest < perSecond(frame / frames)) {
      at.push(frame)
    }
  }
}

/**
 * A size between `least` and `most`, mostly near the least. `lean` is how
 * much: at 1 every doubling is as likely as any other, at 3 a large one is
 * seldom.
 */
export function seldomLarge(chance: Chance, least: number, most: number, lean = 2.4): number {
  return least * (most / least) ** (chance() ** lean)
}

/** `sound` added to `into` from a frame on. What passes the end is lost, or comes round in a loop. */
export function lay(
  into: Float32Array,
  sound: Float32Array,
  at: number,
  gain = 1,
  round = false,
): void {
  const frames = into.length
  if (!round) {
    const from = Math.max(0, -at)
    const to = Math.min(sound.length, frames - at)
    for (let i = from; i < to; i += 1) into[at + i] += gain * sound[i]
    return
  }
  let place = ((at % frames) + frames) % frames
  for (let i = 0, count = sound.length; i < count; i += 1) {
    into[place] += gain * sound[i]
    place += 1
    if (place === frames) place = 0
  }
}
