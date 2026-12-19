// A note by itself where another seems to be in it: a voice wanders about its
// note, and long after a soft stroke one comes in that nobody heard begin.

import { describe, expect, it, vi } from 'vitest'

import { hertz, laid, noise, RATE, shaped, tone } from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { strokesIn } from '../strokes'
import { pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

const found = (audio: Float32Array) =>
  strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE)).strokes

/** A vowel, each partial as loud as a throat lets it through, that wanders about its note once a second. */
function sung(key: number, seconds: number, cents: number): Float32Array {
  const hz = hertz(key)
  const partials = Array.from({ length: Math.floor(4000 / hz) }, (_, i) => {
    const through = (at: number, wide: number, loud: number): number =>
      loud / (1 + (((i + 1) * hz - at) / wide) ** 2)
    const loud = through(660, 80, 1) + through(1100, 90, 0.8) + through(2500, 120, 0.3)
    return [i + 1, (0.1 * loud) / Math.sqrt(i + 1)] as const
  })
  const steady = tone(1.1 * seconds, hz, partials)
  let at = 0
  const wandering = Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
    const before = Math.floor(at)
    const value = steady[before] + (at - before) * (steady[before + 1] - steady[before])
    at += 2 ** ((cents * Math.cos((2 * Math.PI * i) / RATE)) / 1200)
    return value
  })
  return shaped(wandering, (sec) => Math.min(1, sec / 0.04, (seconds - sec) / 0.06))
}

describe('a voice that wanders about its note', () => {
  it('sings that one, though none of its partials is where it belongs for a moment', () => {
    const keys = [48, 53, 50, 55]
    for (const cents of [45, -45]) {
      const audio = laid(
        6.4,
        keys.map((key, i) => [0.2 + 1.5 * i, sung(key, 1.2, cents)] as const),
      )
      const told = found(audio).map(({ kept, left }) => kept?.key ?? left)
      expect(told, `${cents}`).toEqual(keys)
    }
  })
})

describe('a soft stroke that is held for long', () => {
  it('is over before one comes in that nobody heard begin', () => {
    const another = shaped(pluck({ key: 69, db: -36, rings: 4 }, 3), (sec) =>
      Math.min(1, sec / 0.4),
    )
    const strokes = found(
      laid(15, [
        [0, noise(15, 0.0003)],
        [0.1, pluck({ key: 45 }, 2.5)],
        [3, pluck({ key: 57, db: -24, rings: 3 }, 5)],
        [9, another],
        [13, pluck({ key: 52 }, 2)],
      ]),
    )
    expect(strokes.map(({ kept, left }) => kept?.key ?? left)).toEqual([45, 57, 52])
    const ends = strokes.map(({ kept }) => (kept?.stroke.to ?? 0) / RATE)
    expect(ends[0]).toBeCloseTo(3, 1)
    // It rings for 3 s and more, and all of that is there.
    expect(ends[1]).toBeGreaterThan(6.5)
    expect(ends[1]).toBeLessThan(9)
  })
})

/** A rod that is struck: the tones of one that swings freely, which lie in no row and die away the sooner the higher they are. */
function rod(key: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.round(seconds * RATE))
  const tones = [
    [1, 0.2],
    [2.756, 0.12],
    [5.404, 0.06],
    [8.933, 0.03],
  ] as const
  for (const [i, [ratio, gain]] of tones.entries()) {
    const sounds = shaped(tone(seconds, ratio * hertz(key), [[1, gain]]), (sec) =>
      Math.exp(-(2 + i) * sec),
    )
    for (let at = 0; at < out.length; at += 1) out[at] += sounds[at]
  }
  return shaped(out, (sec) => Math.min(1, sec / 0.001))
}

describe('a rod that is struck', () => {
  const told = (audio: Float32Array) => found(audio).map(({ kept, left }) => kept?.key ?? left)

  it('is its lowest tone, and those over it are no other note', () => {
    const keys = [72, 76, 79, 83]
    const audio = laid(
      8.4,
      keys.map((key, i) => [0.2 + 2 * i, rod(key, 2)] as const),
    )
    expect(told(audio)).toEqual(keys)
  })

  // The second tone of a rod lies between the keys that are 17 and 18 half steps over it.
  it('is told from a string with a softer one so near to where such a tone would be', () => {
    for (const over of [17, 18]) {
      const audio = laid(4.2, [
        [0.2, pluck({ key: 60 }, 2)],
        [0.2, pluck({ key: 60 + over, db: -6 }, 2)],
        [2.2, pluck({ key: 64 }, 2)],
      ])
      expect(told(audio), `${over} half steps`).toEqual(['beside', 64])
    }
  })
})
