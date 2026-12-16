// What a bubble sings, and how long. Water by itself is nearly silent: what
// is heard of a drop, a brook or a wave is the air that is caught under it,
// each bubble of it ringing at a pitch its size alone decides.

import { type Mode } from './modes'
import { between, type Chance } from './noise'

/**
 * A bubble so many millimetres from its middle to its edge: 1 mm rings near
 * 3 kHz for some 20 ms, 10 mm near 300 Hz for a fifth of a second at most,
 * after which the water around it has torn it up.
 */
export function bubble(radius: number, level: number, side: number): Mode {
  const damping = 130 / radius + 228 * radius ** -1.5
  return { hz: 3000 / radius, level, ring: Math.min(0.2, 6.9 / damping), side }
}

/**
 * What its pitch has become a times over by its end. Most stay as they are.
 * One near the surface sings higher the nearer it gets, and that is the sound
 * of a drop.
 */
export function rising(chance: Chance, near: number): number {
  return chance() < near ? between(chance, 1.15, 2.2) : 1
}
