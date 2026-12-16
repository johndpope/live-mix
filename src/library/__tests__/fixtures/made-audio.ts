// Sounds made by arithmetic, so that what should be heard in them is known
// from their making: tones of chosen partials, noise, hits, and a gain drawn
// over any of them.

import { seededRandom } from '../../../core/clips/chance'

export const RATE = 44100

/** A partial of a tone: how many times the tone's frequency, and how loud. */
export type Partial = readonly [ratio: number, gain: number]

/** The frequency of a MIDI note with its fraction, 69 being 440 Hz. */
export const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** Harmonics `from` to `to`, each as loud as one over its number. */
export const harmonics = (from: number, to: number): Partial[] =>
  Array.from({ length: to - from + 1 }, (_, i) => [from + i, 1 / (from + i)] as const)

/**
 * A steady tone. Partials at or over nine tenths of half the rate are left
 * out, and each starts at a phase of its own, so that they do not pile up.
 */
export function tone(
  seconds: number,
  hz: number,
  partials: readonly Partial[] = [[1, 0.5]],
  rate = RATE,
): Float32Array {
  const out = new Float32Array(Math.round(seconds * rate))
  partials.forEach(([ratio, gain], index) => {
    if (hz * ratio >= 0.45 * rate) return
    const step = (2 * Math.PI * hz * ratio) / rate
    for (let i = 0; i < out.length; i += 1) out[i] += gain * Math.sin(step * i + 2.4 * index)
  })
  return out
}

/** White noise, -`gain` to `gain`. */
export function noise(seconds: number, gain = 0.5, seed = 1, rate = RATE): Float32Array {
  const random = seededRandom(seed, 'noise')
  return Float32Array.from({ length: Math.round(seconds * rate) }, () => gain * (2 * random() - 1))
}

/** Noise that loses `share` of its top at each sample: near 1, a rumble. */
export function dullNoise(seconds: number, share = 0.95, gain = 0.5, seed = 2): Float32Array {
  const out = noise(seconds, gain, seed)
  let held = 0
  for (let i = 0; i < out.length; i += 1) {
    held = share * held + (1 - share) * out[i]
    out[i] = held * Math.sqrt((1 + share) / (1 - share))
  }
  return out
}

/** The same sound with a gain drawn over it, by the second. */
export function shaped(
  sound: Float32Array,
  gainAt: (sec: number) => number,
  rate = RATE,
): Float32Array {
  return sound.map((value, i) => value * gainAt(i / rate))
}

/** A gain that is there at once and falls by 60 dB every `sec` seconds. */
export const dying =
  (sec: number) =>
  (at: number): number =>
    10 ** ((-3 * at) / sec)

/** Sounds laid over one another, each from its own second, in a file `seconds` long. */
export function laid(
  seconds: number,
  sounds: readonly (readonly [atSec: number, sound: Float32Array, gain?: number])[],
  rate = RATE,
): Float32Array {
  const out = new Float32Array(Math.round(seconds * rate))
  for (const [atSec, sound, gain = 1] of sounds) {
    const from = Math.round(atSec * rate)
    const count = Math.min(sound.length, out.length - from)
    for (let i = 0; i < count; i += 1) out[from + i] += gain * sound[i]
  }
  return out
}

/** A drum that falls in pitch: a sine from `fromHz` to `toHz`, gone after `sec` seconds. */
export function thump(fromHz: number, toHz: number, sec: number, fallSec = 0.03): Float32Array {
  const out = new Float32Array(Math.round(sec * RATE))
  let phase = 0
  for (let i = 0; i < out.length; i += 1) {
    const at = i / RATE
    out[i] = 0.8 * Math.sin(phase) * dying(sec)(at)
    phase += (2 * Math.PI * (toHz + (fromHz - toHz) * Math.exp(-at / fallSec))) / RATE
  }
  return out
}

/** A short burst of noise, gone after `sec` seconds: a hat, or the rattle of a snare. */
export const tick = (sec: number, gain = 0.5, seed = 3): Float32Array =>
  shaped(noise(sec, gain, seed), dying(sec))
