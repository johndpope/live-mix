// Air that moves. What is measured is what tells a wind from a hiss that is
// turned up and down: that it is far stronger when it is a little faster, that
// its pitch goes with its speed, and that it never blows the same twice.

import { describe, expect, it } from 'vitest'

import { KINDS } from '../sound'
import {
  apart,
  band,
  bright,
  decibels,
  type Heard,
  joins,
  layered,
  loudest,
  octaves,
  over,
  part,
  RATE,
  rendered,
  spectrum,
  strongest,
  turnsOf,
} from './sound-support'

/** How far the level of every `seconds` strays from the middle of them, in dB. */
const strays =
  (seconds: number) =>
  (sound: Heard): number => {
    // Without its two ends, where it is faded.
    const { mid, rate } = part(sound, 0.1, sound.seconds - 0.1)
    const size = Math.round(rate * seconds)
    const all: number[] = []
    for (let at = 0; at + size <= mid.length; at += size)
      all.push(decibels(mid.subarray(at, at + size)))
    const mean = all.reduce((sum, level) => sum + level, 0) / all.length
    return Math.sqrt(all.reduce((sum, level) => sum + (level - mean) ** 2, 0) / all.length)
  }

/** How far the strongest tenth of an octave stands over an octave around it, in dB: little for a hiss, much for a howl. */
function sings({ mid, rate }: Heard): number {
  const { power, step } = spectrum(mid, rate)
  const tenths = new Float64Array(80)
  for (let k = Math.ceil(50 / step); k < power.length; k += 1) {
    const place = Math.floor(10 * Math.log2((k * step) / 50))
    if (place < tenths.length) tenths[place] += power[k]
  }
  let most = -Infinity
  for (let n = 5; n < tenths.length - 5; n += 1) {
    let around = 0
    for (let k = n - 5; k <= n + 5; k += 1) around += tenths[k] / 11
    most = Math.max(most, 10 * Math.log10(tenths[n] / around))
  }
  return most
}

describe('air that moves', () => {
  turnsOf(KINDS.blown.handles, { kind: 'blown', seconds: 2 }, [
    {
      handle: 'speed',
      says: 'a storm whistles higher than a breath of air',
      from: { speed: 0.15 },
      to: { speed: 0.95 },
      measure: bright,
      more: [0.8, 3],
    },
    {
      handle: 'pitch',
      says: 'two octaves up is four times as high',
      from: { pitch: 300, whistle: 0, rush: 0 },
      to: { pitch: 1200, whistle: 0, rush: 0 },
      measure: bright,
      more: [1.4, 2.4],
    },
    {
      handle: 'whistle',
      says: 'a howl stands out of the noise as a tone does',
      from: { whistle: 0, pitch: 500, seconds: 4 },
      to: { whistle: 1, pitch: 500, seconds: 4 },
      measure: sings,
      more: [3, 12],
    },
    {
      handle: 'brightness',
      says: 'a bright one has more over 2 kHz',
      from: { brightness: 0 },
      to: { brightness: 1 },
      measure: over(2000),
      more: [12, 60],
    },
    {
      handle: 'gust',
      says: 'what comes and goes is at times loud and at times nearly gone',
      from: { gust: 0, rush: 0, seconds: 16 },
      to: { gust: 1, rush: 0, seconds: 16 },
      measure: strays(0.5),
      more: [2.5, 14],
    },
    {
      handle: 'rush',
      says: 'a torn stream flutters many times a second, and a soft one does not',
      from: { gust: 0, rush: 0, pitch: 2000, whistle: 0, seconds: 4 },
      to: { gust: 0, rush: 1, pitch: 2000, whistle: 0, seconds: 4 },
      measure: strays(0.02),
      more: [2.5, 14],
    },
  ])

  it('is eight times as strong when it blows twice as fast', async () => {
    const wind = await layered({
      kind: 'blown',
      speed: [0.3, 0.3, 0.6, 0.6],
      gust: 0,
      rush: 0,
      whistle: 0,
      seconds: 6,
    })
    const level = (from: number, to: number): number => {
      const { left, right } = part(wind, from, to)
      return 10 * Math.log10((10 ** (decibels(left) / 10) + 10 ** (decibels(right) / 10)) / 2)
    }
    // The third power of two is 18 dB.
    expect(level(4.2, 5.8) - level(0.2, 1.8)).toBeGreaterThan(15)
    expect(level(4.2, 5.8) - level(0.2, 1.8)).toBeLessThan(22)
  })

  it('goes up as what it blows past is moved, and down again', async () => {
    const whoosh = await layered({
      kind: 'blown',
      pitch: [300, 2400, 300],
      gust: 0,
      rush: 0,
      seconds: 3,
    })
    const [before, middle, after] = [0, 1.25, 2.5].map((at) => bright(part(whoosh, at, at + 0.5)))
    expect(middle - before).toBeGreaterThan(1.5)
    expect(middle - after).toBeGreaterThan(1.5)
  })

  it('whistles though it does so for only a moment of a long move', async () => {
    const whistle = [0, 1, 0, 0, 0, 0, 0, 0, 0]
    const wind = { kind: 'blown', speed: 0.6, pitch: 900, gust: 0, rush: 0, seconds: 4 }
    const once = await layered({ ...wind, whistle })
    expect(sings(part(once, 0.3, 0.7))).toBeGreaterThan(sings(part(once, 2, 2.4)) + 3)
  })

  it('whistles at its pitch however hard it blows, and whatever the seed', async () => {
    for (const speed of [0.2, 0.55, 1]) {
      for (const seed of [1, 2, 3, 4]) {
        const hole = { kind: 'blown', whistle: 1, pitch: 1000, speed, seconds: 2.5 }
        const sound = await rendered({ seed, layers: { hole } })
        const off = octaves(strongest(sound, 200, 6000) / 1000)
        expect(Math.abs(off), `seed ${seed} at ${speed}`).toBeLessThan(0.35)
      }
    }
    // A gust is above the pitch and a lull under it.
    const rises = await layered({
      kind: 'blown',
      whistle: 1,
      pitch: 1000,
      speed: [0.3, 0.3, 0.9, 0.9],
      gust: 0,
      seconds: 4,
    })
    const [lull, blow] = [0.2, 3].map((at) => strongest(part(rises, at, at + 0.8), 200, 6000))
    expect(octaves(blow / lull)).toBeGreaterThan(0.5)
  })

  it('sings with no hiss of its own', async () => {
    const howl = await layered({ kind: 'blown', whistle: 0.5, brightness: 0, seconds: 4 })
    // Less than a thousandth of it.
    expect(over(2000)(howl)).toBeLessThan(-30)
  })

  it('leans on a wall where it storms, which is felt more than heard', async () => {
    const low = async (rush: number): Promise<number> => {
      const storm = { kind: 'blown', speed: 0.9, whistle: 0, gust: 0, rush, seconds: 3 }
      const sound = await layered(storm)
      return band(sound, 20, 70) - band(sound, 20, RATE / 2)
    }
    expect(await low(0.9)).toBeGreaterThan((await low(0)) + 2)
  })

  it('is still a sound where its pitch has sunk to nothing', async () => {
    const sinks = await layered({
      kind: 'blown',
      whistle: 1,
      seconds: 0.02,
      // Each of the two hundred is two octaves under the last.
      repeat: { times: 200, every: 0.005, climb: -24, vary: 0 },
    })
    expect(sinks.mid.every(Number.isFinite)).toBe(true)
    expect(decibels(sinks.mid)).toBeGreaterThan(-60)
  })

  it('is wide, and comes from no side more than from the other', async () => {
    const { left, right } = await layered({ kind: 'blown', whistle: 0, seconds: 4 })
    expect(decibels(left)).toBeGreaterThan(-50)
    expect(Math.abs(decibels(left) - decibels(right))).toBeLessThan(1.5)
    let both = 0
    for (let i = 0; i < left.length; i += 1) both += left[i] * right[i]
    expect(both / left.length / 10 ** ((decibels(left) + decibels(right)) / 20)).toBeLessThan(0.75)
  })

  it('goes round with no seam, steady or in gusts', async () => {
    for (const gust of [0, 1]) {
      const wind = { kind: 'blown', gust, rush: 0.6, whistle: 0.5, speed: 0.7 }
      const sound = await rendered({ loop: true, seconds: 6, layers: { wind } })
      expect(decibels(sound.mid)).toBeGreaterThan(-50)
      joins(sound)
    }
  })

  it('is another wind in every variation, and as loud', async () => {
    const recipe = { layers: { one: { kind: 'blown', seconds: 2 } } }
    const [first, again, other] = [
      await rendered(recipe),
      await rendered(recipe),
      await rendered(recipe, { variation: 1 }),
    ]
    expect(apart(first.left, again.left)).toBe(0)
    expect(apart(first.left, other.left)).toBeGreaterThan(0.05)
    expect(Math.abs(loudest(first) - loudest(other))).toBeLessThan(1)
  })
})
