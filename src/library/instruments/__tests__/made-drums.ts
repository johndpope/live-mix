// The drums that a loop is laid out of where it has to be known what is struck
// in it, and how much of each is in what is cut out of it.

import {
  dullNoise,
  dying,
  laid,
  noise,
  RATE,
  shaped,
  thump,
  tick,
  tone,
} from '../../__tests__/fixtures/made-audio'

/** The highs of a noise: what changes in it from one sample to the next, twice over. */
function hiss(seconds: number, gain: number, seed: number): Float32Array {
  const white = noise(seconds, gain, seed)
  return white.map((value, i) => value - 2 * (white[i - 1] ?? 0) + (white[i - 2] ?? 0))
}

/** A kick: a tone that falls to 52 Hz at once, with the click of its beater. */
export const kick = (rings = 0.3): Float32Array =>
  laid(rings, [
    [0, thump(150, 52, rings, 0.012)],
    [0, tick(0.012, 0.12, 5)],
  ])

/** A snare: a skin at 190 Hz with a rattle over it, which is loudest between 1 and 6 kHz. */
export const snare = (rings = 0.25, seed = 7): Float32Array =>
  laid(rings, [
    [
      0,
      shaped(
        tone(rings, 190, [
          [1, 0.4],
          [1.6, 0.2],
        ]),
        dying(rings),
      ),
    ],
    [0, shaped(dullNoise(rings, 0.6, 0.3, seed), dying(rings))],
  ])

/** A hat that is shut after so many seconds: nothing but highs. */
export const hat = (rings = 0.08, seed = 11): Float32Array =>
  shaped(hiss(rings, 0.08, seed), dying(rings))

/** A hat that is left open, or a cymbal: as bright as a hat, and hardly softer after a tenth of a second. */
export const open = (rings = 0.5, seed = 13): Float32Array =>
  hat(4 * rings, seed).slice(0, rings * RATE)

/** Hands: three short bursts and what rings after them, which are loudest around 1 kHz. */
export function clap(rings = 0.18, seed = 31): Float32Array {
  let [low, lowest] = [0, 0]
  const between = noise(rings, 1, seed).map((value) => {
    low += 0.1 * (value - low)
    lowest += 0.03 * (low - lowest)
    return low - lowest
  })
  return shaped(between, (at) =>
    at < 0.03 ? Math.exp(-(at % 0.01) / 0.004) : dying(rings)(at - 0.03),
  )
}

/** Two sticks that are struck together: high tones that are over at once, and no hiss. */
export const sticks = (): Float32Array =>
  shaped(
    tone(0.1, 2500, [
      [1, 0.5],
      [1.08, 0.2],
    ]),
    dying(0.08),
  )

/** The skin of a tom at 150 Hz with the stick on it, which rings on. */
export const tom = (rings = 0.6): Float32Array =>
  laid(rings, [
    [
      0,
      shaped(
        tone(rings, 150, [
          [1, 0.5],
          [1.5, 0.25],
          [2.1, 0.12],
        ]),
        dying(rings),
      ),
    ],
    [0, tick(0.01, 0.1, 5)],
  ])

/** The same sound with most of its highs taken away. */
export function muffled(sound: Float32Array): Float32Array {
  let held = 0
  return sound.map((value) => (held = 0.95 * held + 0.05 * value))
}
