// Hats and cymbals: which strokes are one, and whether it is shut, open or a cymbal.

import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { burst, drum, drumsOf, kicksAndHats, SAMPLE_RATE, skin, tones } from './played-set'

describe('a hat that is the same noise each time', () => {
  it('is the same drum each time, also where it is hardly brighter than a snare', () => {
    for (const [seed, dullness] of [
      [1, 0.85],
      [2, 0.65],
      [6, 0.7],
    ]) {
      let hats = new Float32Array(4 * SAMPLE_RATE)
      // Each begins a little later between two looks than the one before it.
      for (let i = 0; i < 8; i += 1) {
        burst(hats, i / 2 + 0.25 + (i % 4) * 0.00125, 0.2, 0.025, seed)
      }
      for (let pass = 0; pass < 2; pass += 1) {
        hats = hats.map((value, i) => value + (dullness / 2) * ((hats[i - 1] ?? 0) - value))
      }
      const kicks = tones(
        4,
        Array.from({ length: 8 }, (_, i) => drum(i / 2, 0.08)),
      )
      const said = drumsOf(kicks.map((value, i) => value + hats[i]))
      expect(said, `noise ${seed}`).toEqual(
        Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? 'kick' : 'hat')),
      )
    }
  })
})

describe('a hat far under the kicks around it', () => {
  it('is heard, where it is struck by itself', () => {
    const kicks = [0, 1, 3, 4, 6, 8, 9, 11, 12, 14]
    const hats = [2, 5, 7, 10, 13, 15]
    const sound = kicksAndHats(
      4,
      kicks.map((at) => at / 4),
      hats.map((at) => ({ atSec: at / 4, level: 0.01 })),
    )
    expect(drumsOf(sound)).toEqual(
      Array.from({ length: 16 }, (_, i) => (kicks.includes(i) ? 'kick' : 'hat')),
    )
  })
})

describe('a hat that lies lower than others do', () => {
  it('is no kick and no snare, by itself or beside them', () => {
    // An old box makes its hats of a noise that is loudest at four kHz, with next to nothing under one.
    const chance = seededRandom(1, 'low hats')
    let noise = Float32Array.from({ length: 2 * SAMPLE_RATE }, () => 2 * chance() - 1)
    for (let pass = 0; pass < 2; pass += 1) {
      noise = noise.map((value, i) => value - (noise[i - 1] ?? 0))
    }
    for (let pass = 0; pass < 5; pass += 1) {
      let value = 0
      noise = noise.map((each) => (value += 0.43 * (each - value)))
    }
    const hats = noise.map((value, i) => {
      const since = (i / SAMPLE_RATE) % 0.25
      return value * Math.min(1, since / 0.002) * Math.exp(-since / 0.03)
    })
    expect(drumsOf(hats)).toEqual(Array(8).fill('hat'))
    const skins = [0.5, 1.5].map((at) => skin(at, 190, 1.5, 0.05))
    const beat = tones(2, [drum(0, 0.08), drum(1, 0.08), ...skins])
    for (const at of [0.5, 1.5]) burst(beat, at, 0.4, 0.06, 20)
    const bar = ['hat kick', 'hat', 'hat snare', 'hat']
    expect(drumsOf(beat.map((value, i) => value + hats[i]))).toEqual([...bar, ...bar])
  })
})

describe('how long a hat rings', () => {
  const eighths = Array.from({ length: 16 }, (_, i) => i / 4)
  const beats = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]

  it('tells open ones from the shut ones between them', () => {
    // The foot shuts the open ones as the next one is struck.
    const hats = eighths.map((atSec, i) =>
      i % 2 === 0
        ? { atSec, level: 0.06 }
        : { atSec, level: 0.06, dies: 0.1, shutSec: atSec + 0.25 },
    )
    expect(drumsOf(kicksAndHats(4, beats, hats))).toEqual(
      eighths.map((_, i) => (i % 2 === 0 ? 'hat kick' : 'open hat')),
    )
  })

  it('leaves a shut one shut where a cymbal rings on under it', () => {
    const crash = { atSec: 0, level: 0.12, dies: 0.5 }
    const hats = eighths.slice(1)
    const all = [crash, ...hats.map((atSec) => ({ atSec, level: 0.12 }))]
    const sound = kicksAndHats(4, beats, all)
    hats.forEach((atSec, i) => burst(sound, atSec, 0.2, 0.004, i))
    const [first, ...others] = drumsOf(sound)
    expect(first).toBe('cymbal kick')
    expect(others).toEqual(hats.map((_, i) => (i % 2 === 0 ? 'hat' : 'hat kick')))
  })

  it('makes a cymbal of one that is struck again and again and never dies away', () => {
    const at = [0, 0.5, 0.75, 1, 1.5, 1.75, 2, 2.5, 2.75, 3, 3.5, 3.75]
    const rides = kicksAndHats(
      4,
      [0, 2],
      at.map((atSec) => ({ atSec, level: 0.05, dies: 0.4 })),
    )
    at.forEach((atSec, i) => burst(rides, atSec, 0.2, 0.004, i))
    expect(drumsOf(rides)).toEqual(at.map((sec) => (sec % 2 === 0 ? 'cymbal kick' : 'cymbal')))
  })
})

describe('a soft hat on a kick', () => {
  /** A kick on each beat, a hat on each eighth, and those on the kicks as loud as `onKicks`. */
  const loop = (onKicks: number): Float32Array =>
    kicksAndHats(
      2,
      [0, 0.5, 1, 1.5],
      Array.from({ length: 8 }, (_, i) => ({ atSec: i / 4, level: i % 2 === 0 ? onKicks : 0.06 })),
    )

  it('is heard where the others are twice as loud, and none where there is none', () => {
    expect(drumsOf(loop(0.03))).toEqual(
      Array.from({ length: 8 }, (_, i) => (i % 2 === 0 ? 'hat kick' : 'hat')),
    )
    expect(drumsOf(loop(0))).toEqual(
      Array.from({ length: 8 }, (_, i) => (i % 2 === 0 ? 'kick' : 'hat')),
    )
  })
})

describe('a loop that is hats for the most part, every second one very soft', () => {
  it('is drums, with every one of them', () => {
    const hats = Array.from({ length: 32 }, (_, i) => ({
      atSec: i / 8,
      level: i % 2 === 0 ? 0.05 : 0.015,
    }))
    expect(drumsOf(kicksAndHats(4, [0, 1, 2, 3], hats))).toEqual(
      hats.map((_, i) => (i % 8 === 0 ? 'hat kick' : 'hat')),
    )
  })
})
