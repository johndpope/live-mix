// Things that do the same again and again, so fast that it is heard as a
// tone: an engine that fires, wings, the cords of a throat. Such a tone is
// made stroke by stroke, because what makes it a thing and not a tone is
// that no two strokes are alike. So the pitch is worked out first as a list
// of moments, and whoever makes the sound lays a stroke at each.

import { type Moving, type Span, valueAt } from './curves'

/** Frames, or a little less, over which a pitch that moves is taken as still. */
const STEP = 16
/** The most cycles to a frame. A wave takes more than two frames to draw, and a pitch that climbs may ask for thousands in one. */
const CLOSEST = 0.46

/**
 * The frames, with what lies between two of them, at which each cycle of a
 * moving pitch begins, and last of all where the last one ends. In a loop a
 * whole number of them fits, and a whole number of groups of `group`: an
 * engine of four cylinders goes round after four.
 */
export function cycles(span: Span, hz: Moving, group = 1): Float64Array {
  const { rate, frames, round } = span
  const steps = Math.max(1, Math.ceil(frames / STEP))
  const step = frames / steps
  // How many cycles have gone by at every step.
  const turned = new Float64Array(steps + 1)
  for (let i = 0; i < steps; i += 1) {
    const each = Math.max(1e-3, valueAt(hz, (i + 0.5) / steps)) / rate
    turned[i + 1] = turned[i] + Math.min(CLOSEST, each) * step
  }
  const all = turned[steps]
  const whole = round ? Math.max(1, Math.round(all / group)) * group : Math.ceil(all)
  const apart = round ? all / whole : 1
  const at = new Float64Array(whole + 1)
  for (let i = 1, n = 0; i <= whole; i += 1) {
    while (n < steps - 1 && turned[n + 1] < i * apart) n += 1
    // Past the end it goes on as fast as it was.
    at[i] = (n + (i * apart - turned[n]) / (turned[n + 1] - turned[n])) * step
  }
  if (round) at[whole] = frames
  return at
}

/** From 0 to 1, level at both ends. */
export function eased(share: number): number {
  return share * share * (3 - 2 * share)
}
