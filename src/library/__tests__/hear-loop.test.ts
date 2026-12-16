// Whether a sound is made to go round, and what it most likely is.

import { describe, expect, it } from 'vitest'

import { hearSound } from '../hear'
import {
  dullNoise,
  dying,
  harmonics,
  hertz,
  laid,
  noise,
  RATE,
  shaped,
  thump,
  tick,
  tone,
} from './fixtures/made-audio'

const KICK = thump(150, 55, 0.25)
const SNARE = tick(0.2)

/** Two bars at 100 with a hit on every beat, the last of them long gone at the end. */
const BEAT = laid(
  4.8,
  Array.from({ length: 8 }, (_, i) => [0.6 * i, i % 2 === 0 ? KICK : SNARE]),
)

/** A whole number of cycles, so its end runs on into its start. */
const held = (sec: number, hz: number): Float32Array =>
  tone(sec, Math.round(hz * sec) / sec, harmonics(1, 5))

/** A level that falls by so many dB in so many seconds. */
const falling =
  (db: number, sec: number) =>
  (at: number): number =>
    10 ** ((-db * at) / sec / 20)

const swell = (sec: number): Float32Array =>
  shaped(tone(sec, 220, harmonics(1, 5)), (at) => Math.sin((Math.PI * at) / sec) ** 2)

const CHORD = laid(4, [
  [0, held(4, 220)],
  [0, held(4, 277)],
  [0, held(4, 330)],
])

describe('a sound made to go round', () => {
  const round: Readonly<Record<string, Float32Array>> = {
    'a drum loop whose last hit has died away': BEAT,
    'a held tone whose end runs on into its start': held(3, 220),
    'a held chord': CHORD,
    'steady noise': noise(4),
  }

  it.each(Object.entries(round))('is heard as one: %s', (_, sound) => {
    expect(hearSound([sound], RATE).loop.value).toBe(true)
  })
})

describe('how sure it is that a sound goes round', () => {
  const goesRound = (sound: Float32Array): number => {
    const { value, sure } = hearSound([sound], RATE).loop
    return value ? sure : 1 - sure
  }

  it('is less where the wave jumps from its end to its start', () => {
    // A third of a cycle more than a whole number of them.
    const jumps = tone(3, 220 + 1 / 9, harmonics(1, 5))
    expect(goesRound(jumps)).toBeLessThan(goesRound(held(3, 220)) - 0.1)
  })

  it('is less where the sound is another at its end than at its start', () => {
    const dark = dullNoise(4, 0.97)
    const opens = noise(4).map((value, i, all) => {
      const open = i / all.length
      return 0.5 * (open * value + (1 - open) * dark[i])
    })
    expect(goesRound(opens)).toBeLessThan(goesRound(noise(4)) - 0.03)
  })
})

describe('a sound made to be played once', () => {
  const once: Readonly<Record<string, Float32Array>> = {
    'a hit': KICK,
    'a hit with a second of nothing after it': laid(1.25, [[0, KICK]]),
    'a note that rings out': shaped(tone(3, 220, harmonics(1, 6)), dying(2.5)),
    'a tone that swells from nothing and goes back to it': swell(3),
    'noise that rises and stops': shaped(noise(4), (sec) => (sec / 4) ** 2),
    'a held tone let go': shaped(tone(1.5, hertz(60), harmonics(1, 5)), (sec) =>
      Math.min(1, sec / 0.02, Math.exp(-(sec - 1) / 0.06)),
    ),
    'a crash cut off when it has fallen by 12 dB': shaped(noise(4), falling(12, 4)),
    'a bell cut off when it has fallen by 15 dB': shaped(
      tone(4, hertz(76.3), [
        [1, 0.4],
        [2.76, 0.2],
        [5.4, 0.1],
      ]),
      falling(15, 4),
    ),
    // Some recorders leave a constant in every sample, which the tail then ends on.
    'a boom in a file that comes to rest over the middle': thump(90, 45, 5).map((v) => v + 0.03),
  }

  it.each(Object.entries(once))('is not heard as a loop: %s', (_, sound) => {
    expect(hearSound([sound], RATE).loop.value).toBe(false)
  })
})

describe('what a sound is', () => {
  const plain: Readonly<Record<string, readonly [family: string, sound: Float32Array]>> = {
    'a low thump': ['kick', thump(170, 50, 0.35)],
    'a short hiss': [
      'hat',
      shaped(noise(0.08), dying(0.06)).map((v, i, all) => v - (all[i - 1] ?? 0)),
    ],
    'drums in time': ['beat', BEAT],
    'noise that opens up to a stop': [
      'riser',
      shaped(noise(4), (sec) => 10 ** (2 * (sec / 4 - 1))),
    ],
    'a low held note': ['bass', shaped(tone(1.5, 49, harmonics(1, 5)), dying(2.5))],
    'a chord held all the way round': ['pad', CHORD],
    'a chord that comes up slowly and is let go': [
      'pad',
      shaped(CHORD, (sec) => Math.min(1, sec / 0.8, Math.max(0, 3.8 - sec) / 1.5)),
    ],
  }

  it.each(Object.entries(plain))('is said where the figures say it: %s', (_, [family, sound]) => {
    expect(hearSound([sound], RATE).family.value).toBe(family)
  })

  it('is said to be a guess where they do not', () => {
    // A held tone in the middle of the keys is any of a dozen instruments.
    const middle = shaped(tone(1.2, hertz(64), harmonics(1, 6)), (sec) =>
      Math.min(1, sec / 0.03, (1.2 - sec) / 0.2),
    )
    expect(hearSound([middle], RATE).family.sure).toBeLessThan(0.5)
  })
})
