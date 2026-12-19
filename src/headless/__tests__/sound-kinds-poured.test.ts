// Water. What is measured is what tells a drip from a stream and a stream
// from a fall: how many drops there are, how large their bubbles, what they
// fall on and what they fall into.

import { describe, expect, it } from 'vitest'

import { KINDS } from '../sound'
import { felt } from './sound-course'
import {
  apart,
  band,
  bright,
  decibels,
  type Heard,
  joins,
  lasting,
  layered,
  levels,
  likeness,
  loudest,
  octaves,
  onsets,
  over,
  part,
  RATE,
  rendered,
  rms,
  strongest,
  tone,
  turnsOf,
} from './sound-support'

/** How far the highest sample of each tenth of a second stands over its level, in dB: 11 for a hiss, more for single drops. */
function peaky({ mid, rate }: Heard): number {
  const size = Math.round(rate * 0.1)
  let sum = 0
  let count = 0
  for (let at = 0; at + size <= mid.length; at += size) {
    const x = mid.subarray(at, at + size)
    const peak = x.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0)
    if (peak === 0) continue
    sum += 20 * Math.log10(peak / rms(x))
    count += 1
  }
  return sum / count
}

/** How far the level of every fiftieth of a second strays from the middle of them, in dB. */
function strays(sound: Heard): number {
  // Without its two ends, where it is faded.
  const { mid, rate } = part(sound, 0.1, sound.seconds - 0.1)
  const size = Math.round(rate * 0.05)
  const all: number[] = []
  for (let at = 0; at + size <= mid.length; at += size)
    all.push(decibels(mid.subarray(at, at + size)))
  const mean = all.reduce((sum, level) => sum + level, 0) / all.length
  return Math.sqrt(all.reduce((sum, level) => sum + (level - mean) ** 2, 0) / all.length)
}

/** The share of all drops that fall within 12 ms of the one before. */
function bunched({ mid, rate }: Heard): number {
  const size = rate / 1000
  const power = Array.from({ length: Math.floor(mid.length / size) }, (_, ms) =>
    rms(mid.subarray(ms * size, (ms + 1) * size)),
  ).map((level) => level ** 2 + 1e-16)
  const near = (ms: number): number => Math.max(...power.slice(Math.max(0, ms - 250), ms + 250))
  const at: number[] = []
  for (let ms = 2; ms < power.length; ms += 1) {
    const starts = power[ms] > 4 * Math.max(power[ms - 1], power[ms - 2])
    if (starts && power[ms] > near(ms) / 3000) at.push(ms)
  }
  return at.filter((ms, n) => n > 0 && ms - at[n - 1] <= 12).length / at.length
}

/** The share of what is heard that lies within a third of an octave of its strongest tone, in dB. */
function rings(sound: Heard): number {
  const hz = strongest(sound, 120)
  return band(sound, hz / 2 ** (1 / 6), hz * 2 ** (1 / 6)) - band(sound, 20, RATE / 2)
}

describe('water', () => {
  turnsOf(KINDS.poured.handles, { kind: 'poured', seconds: 2 }, [
    {
      handle: 'amount',
      says: 'the single drops of a drip run together in a waterfall',
      from: { amount: 0.1 },
      to: { amount: 1 },
      measure: peaky,
      more: [-20, -3],
    },
    {
      handle: 'size',
      says: 'a glug is far lower than fizz',
      from: { size: 0, depth: 1, foam: 0 },
      to: { size: 1, depth: 1, foam: 0 },
      measure: bright,
      more: [-6, -1.5],
    },
    {
      handle: 'depth',
      says: 'a drop is a tick on a hard floor, and a bubble that rings in deep water',
      from: { amount: 0, depth: 0, foam: 0, seconds: 0.3 },
      to: { amount: 0, depth: 1, foam: 0, seconds: 0.3 },
      measure: (sound) => lasting(sound, 25),
      more: [0.01, 0.25],
    },
    {
      handle: 'vessel',
      says: 'in a bottle the air over the water rings',
      from: { vessel: 0, amount: 0.7 },
      to: { vessel: 0.8, amount: 0.7 },
      measure: rings,
      more: [3, 20],
    },
    {
      handle: 'splash',
      says: 'what breaks is at times loud and at times not',
      from: { splash: 0, amount: 0.8, seconds: 4 },
      to: { splash: 1, amount: 0.8, seconds: 4 },
      measure: strays,
      more: [2, 14],
    },
    {
      handle: 'foam',
      says: 'foam hisses over the water',
      from: { foam: 0, size: 0.5 },
      to: { foam: 1, size: 0.5 },
      measure: over(5000),
      more: [4, 40],
    },
  ])

  it('is one drop that is heard at once where there is none to spare', async () => {
    const drip = await layered({
      kind: 'poured',
      amount: 0,
      depth: 1,
      splash: 0,
      foam: 0,
      seconds: 0.4,
    })
    expect(onsets(drip, 9, -20)[0]).toBeLessThan(0.02)
    expect(lasting(drip, 30)).toBeLessThan(0.3)
  })

  it('drips in one place, and runs all around', async () => {
    const water = { kind: 'poured', depth: 1, splash: 0, seconds: 1 }
    for (let seed = 1; seed <= 6; seed += 1) {
      const { left, right } = await rendered({ seed, layers: { one: { ...water, amount: 0 } } })
      expect(Math.abs(decibels(left) - decibels(right)), `seed ${seed}`).toBeLessThan(1)
    }
    expect(likeness(await layered({ ...water, amount: 0.5 }))).toBeLessThan(0.8)
  })

  it('has a drop in it where it goes round, however short it is', async () => {
    for (let seed = 1; seed <= 6; seed += 1) {
      // Little more than a drop a second, in a fifth of a second: most of these have none of their own.
      const drip = await rendered({
        seed,
        loop: true,
        seconds: 0.2,
        layers: { one: { kind: 'poured', amount: 0.01, splash: 0, foam: 0 } },
      })
      expect(drip.mid.every(Number.isFinite), `seed ${seed}`).toBe(true)
      expect(decibels(drip.mid), `seed ${seed}`).toBeGreaterThan(-60)
    }
  })

  it('is heard though some of its drops climb out of reach', async () => {
    const drip = await layered({
      kind: 'poured',
      amount: 0,
      depth: 0,
      splash: 0,
      foam: 0,
      seconds: 0.1,
      // No tick of it is lower than 890 Hz, and four octaves over that is more than 24 kHz can hold.
      repeat: { times: 3, every: 0.2, climb: 24, vary: 0 },
    })
    expect(drip.mid.every(Number.isFinite)).toBe(true)
    expect(decibels(part(drip, 0, 0.02).mid)).toBeGreaterThan(-40)
  })

  it('has more drops in a second the more of it there is', async () => {
    const count = async (amount: number): Promise<number> =>
      onsets(await layered({ kind: 'poured', amount, foam: 0, splash: 0, seconds: 8 }), 6, -40)
        .length
    const [few, more] = [await count(0.1), await count(0.3)]
    // 4500 to the power of 0.2 is five times as many, though those that come together are counted as one.
    expect(more / few).toBeGreaterThan(2)
    expect(few / 8).toBeGreaterThan(0.8)
    expect(few / 8).toBeLessThan(6)
  })

  it('makes bubbles no two of which are alike', async () => {
    const drops = await layered({
      kind: 'poured',
      amount: 0.2,
      depth: 1,
      splash: 0,
      foam: 0,
      seconds: 6,
    })
    const at = onsets(drops, 9, -30).filter((time) => time < 5.9)
    const tones = at.map((time) => octaves(strongest(part(drops, time, time + 0.05), 200)))
    expect(tones.length).toBeGreaterThan(12)
    const mean = tones.reduce((sum, hz) => sum + hz, 0) / tones.length
    const spread = Math.sqrt(tones.reduce((sum, hz) => sum + (hz - mean) ** 2, 0) / tones.length)
    expect(spread).toBeGreaterThan(0.25)
    // A bubble of 10 mm sings near 300 Hz and one of 0.3 mm near 10 kHz: nothing of water is outside of that.
    expect(2 ** Math.min(...tones)).toBeGreaterThan(200)
  })

  it('has bubbles that sing higher as they near the top, though not all of them do', async () => {
    const drop = { kind: 'poured', amount: 0, size: 0.9, depth: 1, splash: 0, foam: 0 }
    let climb = 0
    for (let seed = 1; seed <= 10; seed += 1) {
      const sound = await rendered({ seed, seconds: 0.4, layers: { one: drop } })
      const [early, late] = [0.015, 0.035].map((at) => tone(part(sound, at, at + 0.02)))
      if (late > 1.02 * early) climb += 1
    }
    expect(climb).toBeGreaterThanOrEqual(3)
    expect(climb).toBeLessThan(10)
  })

  it('sings higher as what it is poured into fills', async () => {
    const glass = await layered({
      kind: 'poured',
      amount: 0.75,
      vessel: [0.2, 0.9],
      size: 0.5,
      splash: 0,
      foam: 0,
      seconds: 4,
    })
    // A little water leaves a long column of air, which sings low, and much of it a short one.
    const [start, middle, end] = [0.1, 1.6, 3.2].map((at) => part(glass, at, at + 0.7))
    const low = (now: Heard): number => band(now, 300, 450) - band(now, 600, 900)
    const high = (now: Heard): number => band(now, 1100, 1500) - band(now, 600, 900)
    expect(low(start)).toBeGreaterThan(low(middle) + 4)
    expect(high(end)).toBeGreaterThan(high(middle) + 4)
  })

  it('falls in bunches of drops only where it breaks, as that moves', async () => {
    const rain = { kind: 'poured', amount: 0.3, depth: 0, foam: 0, splash: [0, 0, 1, 1] }
    let more = 0
    for (let seed = 1; seed <= 3; seed += 1) {
      const sound = await rendered({ seed, layers: { rain: { ...rain, seconds: 24 } } })
      more += (bunched(part(sound, 16, 24)) - bunched(part(sound, 0, 8))) / 3
    }
    expect(more).toBeGreaterThan(0.12)
  })

  it('comes in and draws back as its amount moves', async () => {
    const wave = await layered({ kind: 'poured', amount: [0.5, 1, 0.5], splash: 0.2, seconds: 4 })
    const level = (at: number): number => decibels(part(wave, at, at + 0.4).mid)
    expect(level(1.8)).toBeGreaterThan(level(0) + 8)
    expect(level(1.8)).toBeGreaterThan(level(3.6) + 8)
  })

  it('foams, and rings in a vessel, though it does so for only a moment of a long move', async () => {
    const once = [0, 1, 0, 0, 0, 0, 0, 0, 0]
    const water = { kind: 'poured', amount: 0.75, splash: 0, foam: 0, seconds: 4 }
    const foams = await layered({ ...water, foam: once })
    expect(over(5000)(part(foams, 0.3, 0.7))).toBeGreaterThan(over(5000)(part(foams, 2, 2.4)) + 3)
    const held = await layered({ ...water, vessel: once })
    expect(rings(part(held, 0.4, 0.6))).toBeGreaterThan(rings(part(held, 2, 2.2)) + 3)
  })

  it('goes round with no seam, whether it drips or falls', async () => {
    for (const amount of [0.6, 1]) {
      const water = { kind: 'poured', amount, splash: 0.6, foam: 0.5, vessel: 0.3 }
      const sound = await rendered({ loop: true, seconds: 3, layers: { water } })
      expect(decibels(sound.mid)).toBeGreaterThan(-50)
      joins(sound)
    }
  })

  it('is felt where much of it falls into deep water, and not where it meets a floor', async () => {
    const fall = { kind: 'poured', amount: 1, size: 0.75, seconds: 4 }
    const [deep, floor] = [
      await layered({ ...fall, depth: 1 }),
      await layered({ ...fall, depth: 0 }),
    ]
    expect(felt(deep)).toBeGreaterThan(felt(floor) + 3)
  })

  it('is never quiet where much of it falls', async () => {
    const fall = await layered({ kind: 'poured', amount: 1, splash: 0, seconds: 2 })
    const all = levels(part(fall, 0.1, 1.9))
    const top = Math.max(...all)
    expect(top).toBeGreaterThan(-40)
    expect(top - Math.min(...all)).toBeLessThan(14)
  })

  it('is other water in every variation, and as loud', async () => {
    const recipe = { layers: { one: { kind: 'poured', amount: 0.6, seconds: 2 } } }
    const [first, again, other] = [
      await rendered(recipe),
      await rendered(recipe),
      await rendered(recipe, { variation: 1 }),
    ]
    expect(apart(first.left, again.left)).toBe(0)
    expect(apart(first.left, other.left)).toBeGreaterThan(0.05)
    expect(Math.abs(loudest(first) - loudest(other))).toBeLessThan(1)
  })

  it('is one drop where there is no time for a second, and a clean one', async () => {
    const drop = { kind: 'poured', amount: 0, size: 0.3, depth: 0, seconds: 0.4 }
    const recipe = { vary: 0.6, layers: { drop } }
    for (let variation = 0; variation < 8; variation += 1) {
      const sound = await rendered(recipe, { variation, sampleRate: 48_000 })
      const most = (x: Float32Array): number => x.reduce((y, z) => Math.max(y, Math.abs(z)), 0)
      const { left, right } = sound
      const peak = 20 * Math.log10(Math.max(most(left), most(right)))
      // It is over at once, and nothing falls after it.
      const after = part(sound, 0.08, 0.4)
      expect(decibels(after.mid), `variation ${variation}`).toBeLessThan(peak - 40)
      // No needle, and no push to one side under it.
      expect(peak - loudest(sound), `variation ${variation}`).toBeLessThan(18)
      expect(band(sound, 1, 60), `variation ${variation}`).toBeLessThan(
        band(sound, 60, 20_000) - 25,
      )
    }
  })
})
