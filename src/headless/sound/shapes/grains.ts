// Small things by the thousand, each made of next to nothing: a snap, a drop,
// the hiss of what slides between them. What is heard of a fire or of dry
// leaves is no tone of any one of them but how unlike each other they are, so
// each here is drawn anew from a wide spread: its strength, its colour, how
// long it lasts, where it is.

import { type Span } from './curves'
import { lay } from './events'
import { bandPass, dull } from './filters'
import { gains, ping, type Sides } from './modes'
import { between, type Chance, noise, rmsOf } from './noise'

/** One small thing that happens: from which frame on, how strongly, which of many it is, and where. */
export interface Fall {
  readonly at: number
  readonly level: number
  readonly which: number
  readonly side: number
}

/** What one snap is like. */
export interface Snap {
  readonly level: number
  /** Where most of it lies, in hertz. */
  readonly hz: number
  /** How many times it swings before it is 60 dB down: 3 is a click, 20 nearly a tone. */
  readonly swings: number
  readonly side: number
}

/** The edge of what lets go or is stopped short: one swing over so many frames, and no tone. */
export function edge(
  [left, right]: Sides,
  { round }: Span,
  at: number,
  long: number,
  level: number,
  side: number,
): void {
  const [l, r] = gains(side)
  const all = Math.max(2, Math.round(long))
  for (let i = 0; i < all; i += 1) {
    let place = at + i
    if (place >= left.length) {
      if (!round) return
      place -= left.length
    }
    const y = level * Math.sin((2 * Math.PI * (i + 0.5)) / all)
    left[place] += l * y
    right[place] += r * y
  }
}

/**
 * Something thin or brittle lets go: an edge, and after it what the edge set
 * going, at more than one pitch at once.
 */
export function snap(
  into: Sides,
  span: Span,
  at: number,
  { level, hz, swings, side }: Snap,
  chance: Chance,
): void {
  edge(into, span, at, (0.7 * span.rate) / hz, level, side)
  ping(into, span, at, { hz, level: 0.7 * level, ring: swings / hz, side })
  const over = hz * between(chance, 1.4, 2.4)
  ping(into, span, at, { hz: over, level: 0.5 * level, ring: swings / over, side })
}

/** In how many colours it is heard that things slide. */
const COLOURS = 4

export interface Slide {
  /** Between what and what it lies, in hertz. */
  readonly low: number
  readonly high: number
  /** How much less of it there is in each octave up: 1 is 6 dB. */
  readonly tilt: number
  /** How fast it follows what comes, in hertz: 3 is a swell, 20 nearly each of them. */
  readonly follows: number
  /** Its strength against what is there already, or at which there is nothing yet. */
  readonly share: number
}

/**
 * What slides past itself while the small things come: a hiss that swells and
 * ebbs as they do, now of this colour and now of that, as each lot of them is
 * somewhere else and of another size.
 */
export function slides(
  into: Sides,
  span: Span,
  falls: readonly Fall[],
  { low, high, tilt, follows, share }: Slide,
  chance: (...purpose: (string | number)[]) => Chance,
): void {
  const strength = rmsOf(into[0]) + rmsOf(into[1])
  const all: Sides = [new Float32Array(span.frames), new Float32Array(span.frames)]
  for (let n = 0; n < COLOURS; n += 1) {
    const level = busy(
      falls.filter(({ which }) => which % COLOURS === n),
      span,
      follows,
    )
    const centre = low * (high / low) ** ((n + 0.5) / COLOURS)
    const gain = (low / centre) ** tilt
    const both = noise(span, chance('slide', n), 'white')
    all.forEach((x, side) => {
      const hiss = noise(span, chance('slide', n, side), 'white')
      for (let i = 0; i < hiss.length; i += 1) hiss[i] += both[i]
      bandPass(hiss, span, centre, 1)
      for (let i = 0; i < hiss.length; i += 1) x[i] += gain * hiss[i] * level[i]
    })
  }
  const own = rmsOf(all[0]) + rmsOf(all[1])
  if (own === 0) return
  const gain = (share * (strength > 0 ? strength : 1)) / own
  all.forEach((x, side) => lay(into[side], x, 0, gain))
}

/** How busy it is at each moment: what comes, smeared over some `hz` a second, with no edge in it. */
function busy(falls: readonly Fall[], span: Span, hz: number): Float32Array {
  const x = new Float32Array(span.frames)
  for (const { at, level } of falls) if (at < span.frames) x[at] += level
  return dull(dull(x, span, hz), span, hz)
}
