// Chance as sound and chance as numbers. A second of noise is 48,000 draws, so
// it comes from a generator with nothing in it but shifts, begun from the
// seeded one. Only where it begins is drawn from a seed: that is enough for
// the same noise every time.

import { type Span } from './curves'

/** A stream of draws from 0 to 1, as `seededRandom` gives. */
export type Chance = () => number

/** White is even, pink falls 3 dB an octave as most things do, brown falls 6. */
export type NoiseColour = 'white' | 'pink' | 'brown'

/** Noise at a strength of 1 (its root mean square), whatever its colour. */
export function noise(span: Span, chance: Chance, colour: NoiseColour = 'white'): Float32Array {
  const x = white(span.frames, chance)
  if (colour === 'white') return x
  if (colour === 'pink') tilt(x, span)
  else leak(x, span)
  return atStrength(x, 1)
}

function white(frames: number, chance: Chance): Float32Array {
  const x = new Float32Array(frames)
  // A whole number that is never 0, which would stay 0.
  let state = Math.floor(chance() * 4294967295) + 1
  const scale = Math.sqrt(3) / 2147483648
  for (let i = 0; i < frames; i += 1) {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    x[i] = state * scale
  }
  return x
}

/** Under this a colour goes on falling no further: nothing is heard there, and a sum would drift. */
const FLOOR_HZ = 12

/** 6 dB an octave: each frame is the one before it and a little more. */
function leak(x: Float32Array, { rate, round }: Span): void {
  const keep = Math.exp((-2 * Math.PI * FLOOR_HZ) / rate)
  let y = 0
  const warm = round ? Math.min(x.length, Math.round(rate / FLOOR_HZ)) : 0
  for (let i = x.length - warm; i < x.length; i += 1) y = keep * y + x[i]
  for (let i = 0; i < x.length; i += 1) {
    y = keep * y + x[i]
    x[i] = y
  }
}

/**
 * 3 dB an octave: 6 dB over one octave and level over the next, again and
 * again, which is a straight line to within half a decibel.
 */
function tilt(x: Float32Array, { rate, round }: Span): void {
  for (let hz = FLOOR_HZ; hz < rate / 3; hz *= 4) {
    const pole = Math.exp((-2 * Math.PI * hz) / rate)
    const zero = Math.exp((-2 * Math.PI * hz * 2) / rate)
    const level = (1 - pole) / (1 - zero)
    let was = 0
    let y = 0
    const warm = round ? Math.min(x.length, Math.round(rate / hz)) : 0
    for (let i = x.length - warm; i < x.length; i += 1) {
      y = pole * y + level * (x[i] - zero * was)
      was = x[i]
    }
    for (let i = 0; i < x.length; i += 1) {
      const now = x[i]
      y = pole * y + level * (now - zero * was)
      was = now
      x[i] = y
    }
  }
}

/** The root mean square of a stretch. */
export function rmsOf(x: Float32Array): number {
  let sum = 0
  for (let i = 0, frames = x.length; i < frames; i += 1) sum += x[i] * x[i]
  return x.length === 0 ? 0 : Math.sqrt(sum / x.length)
}

/** `x` brought to a strength, in place. Silence stays silence. */
export function atStrength(x: Float32Array, strength: number): Float32Array {
  const was = rmsOf(x)
  if (was === 0) return x
  const gain = strength / was
  for (let i = 0; i < x.length; i += 1) x[i] *= gain
  return x
}

/** A draw between two amounts. */
export function between(chance: Chance, least: number, most: number): number {
  return least + (most - least) * chance()
}

/** A draw around an amount, as far to each side as `share` of it. */
export function around(chance: Chance, amount: number, share: number): number {
  return amount * (1 + share * (2 * chance() - 1))
}
