// Steps. What is measured is what a foot does and what is under it: that it
// comes down heel first and rolls over, that loose ground goes on giving way
// after it, and that a walk is made of steps of which no two are alike.

import { describe, expect, it, vi } from 'vitest'

import { KINDS } from '../sound'
import { lowPass } from '../sound/shape'
import { GROUND_NAMES } from '../sound/shapes/grounds'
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
  loudest,
  octaves,
  onsets,
  part,
  rendered,
  spectrum,
  strongest,
  turnsOf,
} from './sound-support'

// Several steps are made in some of these, and the machine may have more to do.
vi.setConfig({ testTimeout: 30_000 })

/** When each step begins, in seconds. A heel and its toe are one step. */
function steps(sound: Heard): number[] {
  const at: number[] = []
  for (const time of onsets(sound, 9, -20)) {
    if (at.length === 0 || time - at[at.length - 1] > 0.25) at.push(time)
  }
  return at
}

/** A step from the moment it is heard, however early or late it came. */
function landed(walk: Heard, at: number): Float32Array {
  const { mid, rate } = part(walk, Math.max(0, at - 0.03), at + 0.3)
  const peak = mid.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0)
  const first = mid.findIndex((sample) => Math.abs(sample) > 0.2 * peak)
  return mid.slice(Math.max(0, first - 60), first + Math.round(0.17 * rate))
}

/** How alike two steps are, whatever their strength: 1 for the same. */
function same(a: Float32Array, b: Float32Array): number {
  let most = 0
  for (let lag = -60; lag <= 60; lag += 1) {
    let [both, one, two] = [0, 0, 0]
    for (let i = 60; i < Math.min(a.length, b.length) - 60; i += 1) {
      both += a[i] * b[i + lag]
      one += a[i] ** 2
      two += b[i + lag] ** 2
    }
    most = Math.max(most, Math.abs(both) / Math.sqrt(one * two + 1e-20))
  }
  return most
}

/** The mean of what is measured in so many variations of one step. */
async function mean(
  layer: object,
  measure: (sound: Heard) => number,
  { takes = 4, sampleRate = 24_000 } = {},
): Promise<number> {
  const recipe = { layers: { one: { kind: 'walking', ...layer } } }
  let sum = 0
  for (let variation = 0; variation < takes; variation += 1) {
    sum += measure(await rendered(recipe, { variation, sampleRate })) / takes
  }
  return sum
}

/** How far the highest sample of a sound stands over its loudest 50 ms, in dB. */
function needle(sound: Heard): number {
  const most = (x: Float32Array): number =>
    x.reduce((y, sample) => Math.max(y, Math.abs(sample)), 0)
  return 20 * Math.log10(Math.max(most(sound.left), most(sound.right))) - loudest(sound)
}

describe('steps', () => {
  turnsOf(KINDS.walking.handles, { kind: 'walking' }, [
    {
      handle: 'ground',
      says: 'gravel goes on giving way under a foot, and stone does not',
      from: { ground: 'stone' },
      to: { ground: 'gravel' },
      measure: (sound) => lasting(sound),
      more: [0.1, 0.9],
    },
    {
      handle: 'weight',
      says: 'a giant is lower than a child',
      from: { weight: 0.1 },
      to: { weight: 0.9 },
      measure: bright,
      more: [-6, -0.7],
    },
    {
      handle: 'shoe',
      says: 'a heel clicks where a bare foot does not',
      from: { shoe: 'bare' },
      to: { shoe: 'heel' },
      measure: bright,
      more: [0.7, 6],
    },
    {
      handle: 'pace',
      says: 'twice the pace is twice as many steps',
      from: { pace: 60, seconds: 6 },
      to: { pace: 120, seconds: 6 },
      measure: (sound) => steps(sound).length,
      more: [6, 6],
    },
    {
      handle: 'wet',
      says: 'what was thrown up comes down after a step on wet ground',
      from: { wet: 0, scuff: 0 },
      to: { wet: 1, scuff: 0 },
      measure: (sound) => decibels(part(sound, 0.15, 0.3).mid) - loudest(sound),
      more: [6, 100],
    },
    {
      handle: 'wet',
      says: 'water that is thrown up is brighter than the stone it was on',
      from: { wet: 0, scuff: 0 },
      to: { wet: 1, scuff: 0 },
      measure: (sound) => bright(part(sound, 0.05, 0.3)),
      more: [1.5, 5],
    },
    {
      handle: 'scuff',
      says: 'a foot that drags is heard for longer',
      from: { scuff: 0 },
      to: { scuff: 1 },
      measure: (sound) => lasting(sound),
      more: [0.08, 0.6],
    },
  ])

  it.each(GROUND_NAMES)('are heard on %s', async (ground) => {
    const step = await layered({ kind: 'walking', ground })
    expect(loudest(step)).toBeGreaterThan(-40)
    expect(step.seconds).toBeGreaterThan(0.1)
    expect(step.seconds).toBeLessThan(1.3)
  })

  it('are stopped short by stones that ring on gravel, and by nothing on sand', async () => {
    /** How far the strongest tone stands over the rest of its hundredths of a second, in dB, once the foot is down. */
    const rings = (sound: Heard): number => {
      const all: number[] = []
      for (let at = 0.1; at < Math.min(0.5, sound.seconds - 0.02); at += 0.02) {
        const { power, step } = spectrum(part(sound, at, at + 0.02).mid, sound.rate)
        const inner = [...power.subarray(1500 / step, 9000 / step)]
        const mean = inner.reduce((sum, y) => sum + y, 0) / inner.length
        all.push(10 * Math.log10(Math.max(...inner) / mean))
      }
      return all.reduce((sum, y) => sum + y, 0) / all.length
    }
    const mean = async (ground: string, measure: (sound: Heard) => number): Promise<number> => {
      const recipe = { layers: { one: { kind: 'walking', ground, scuff: 0 } } }
      const steps = [0, 1, 2, 3].map(async (variation) =>
        measure(await rendered(recipe, { variation })),
      )
      return (await Promise.all(steps)).reduce((sum, y) => sum + y / 4, 0)
    }
    expect((await mean('gravel', rings)) - (await mean('sand', rings))).toBeGreaterThan(1)
    const knock = (sound: Heard): number => band(part(sound, 0, 0.03), 100, 1000) - loudest(sound)
    expect((await mean('gravel', knock)) - (await mean('sand', knock))).toBeGreaterThan(4)
  })

  it('are one where nothing says how long, and as many as fit where something does', async () => {
    expect(steps(await layered({ kind: 'walking' }))).toHaveLength(1)
    const walk = steps(await layered({ kind: 'walking', pace: 120, seconds: 4 }))
    expect(walk).toHaveLength(8)
    // Each half a second after the one before it, give or take what a person is late or early.
    for (const [n, at] of walk.slice(1).entries()) {
      expect(Math.abs(at - walk[n] - 0.5)).toBeLessThan(0.05)
    }
  })

  it('have weight in them, and nothing too low to be heard', async () => {
    // Nothing of a carpet rings, so what is low in a step on it is the weight alone.
    for (const ground of ['stone', 'carpet']) {
      const step = await layered({ kind: 'walking', ground, shoe: 'boot', weight: 0.7 })
      const all = band(step, 1, 12_000)
      expect(band(step, 30, 200), ground).toBeGreaterThan(all - 12)
      expect(band(step, 1, 30), ground).toBeLessThan(all - 15)
    }
  })

  it('come down on a heel and then on a toe, the sooner the faster they go', async () => {
    const roll = async (pace: number): Promise<number> => {
      const step = { kind: 'walking', ground: 'stone', shoe: 'heel', scuff: 0, pace }
      const [heel, toe] = onsets(await layered(step), 6, -40)
      return toe - heel
    }
    const [strolls, runs] = [await roll(80), await roll(180)]
    expect(strolls).toBeGreaterThan(0.08)
    expect(strolls).toBeLessThan(0.16)
    expect(runs).toBeLessThan(0.75 * strolls)
  })

  it('are no needle where a hard sole meets a hard ground', async () => {
    for (const shoe of ['hard', 'heel']) {
      const step = { ground: 'stone', shoe, scuff: 0 }
      expect(await mean(step, needle, { sampleRate: 48_000 }), shoe).toBeLessThan(12.2)
    }
  })

  it('are down on all of the foot at once where they run, and a toe is softer than its heel', async () => {
    /** How far the loudest 5 ms from `from` on stay under the loudest of all, in dB. */
    const under =
      (from: number, to: number) =>
      (sound: Heard): number =>
        Math.max(...levels(sound)) - Math.max(...levels(part(sound, from, to)))
    const step = { ground: 'stone', shoe: 'hard', scuff: 0 }
    expect(await mean({ ...step, pace: 110 }, under(0.07, 0.16))).toBeGreaterThan(7)
    expect(await mean({ ...step, pace: 260 }, under(0.03, 0.16))).toBeGreaterThan(14)
  })

  it('are duller on a wet ground, and what is thrown up is heard after them', async () => {
    const step = { ground: 'stone', shoe: 'hard', scuff: 0 }
    const clicks = (sound: Heard): number =>
      band(part(sound, 0, 0.01), 2000, 12_000) - loudest(sound)
    const [dry, wet] = [await mean(step, clicks), await mean({ ...step, wet: 0.8 }, clicks)]
    expect(wet).toBeLessThan(dry - 8)
    /** Seconds from the start to the loudest 5 ms of what is high. */
    const splash = (sound: Heard): number => {
      const { mid, rate } = sound
      const high = mid.map((sample, i) => sample - (mid[i - 1] ?? 0))
      const all = levels({ ...sound, mid: high, rate })
      return all.indexOf(Math.max(...all)) * 0.005
    }
    expect(await mean({ ...step, wet: 0.8 }, splash)).toBeGreaterThan(0.03)
  })

  it('each have a thump of their own', async () => {
    // Nothing of a carpet rings: what is low in ten steps on it is the weight of ten steps.
    const lows: Float32Array[] = []
    for (let variation = 0; variation < 10; variation += 1) {
      const layers = { one: { kind: 'walking', ground: 'carpet', shoe: 'soft', scuff: 0 } }
      const { mid, rate } = await rendered({ vary: 0.6, layers }, { variation })
      const low = Float32Array.from({ length: 0.3 * rate }, (_, i) => mid[i] ?? 0)
      lows.push(lowPass(low, { rate, frames: low.length, round: false }, 200))
    }
    const alike = lows.flatMap((one, n) => lows.slice(n + 1).map((other) => same(one, other)))
    expect(alike.reduce((sum, y) => sum + y, 0) / alike.length).toBeLessThan(0.8)
  })

  it('are never twice the same', async () => {
    for (const ground of ['stone', 'gravel']) {
      const walk = await layered({ kind: 'walking', ground, pace: 100, seconds: 2.4 })
      // Feet go in pairs, so a step is held to the next one of the same foot.
      expect(same(landed(walk, 0), landed(walk, 1.2)), ground).toBeLessThan(0.9)
    }
  })

  it('set the less going of what is high the softer the sole is', async () => {
    // At the rate of a file, as half of that has no room for what is up there.
    const high = async (ground: string, shoe: string): Promise<number> => {
      const recipe = { layers: { one: { kind: 'walking', ground, shoe, scuff: 0 } } }
      const steps = [0, 1, 2, 3].map(async (variation) => {
        const step = await rendered(recipe, { variation, sampleRate: 48_000 })
        return band(step, 9000, 20_000) - band(step, 100, 9000)
      })
      return (await Promise.all(steps)).reduce((sum, y) => sum + y / 4, 0)
    }
    for (const ground of ['stone', 'wood']) {
      expect(await high(ground, 'bare'), ground).toBeLessThan((await high(ground, 'heel')) - 3)
    }
    // A sheet comes down again on what holds it, metal on metal, whatever is on the foot.
    expect(await high('metal', 'bare')).toBeLessThan(-25)
  })

  it('come down on one place of a floor after another, and each place has its own tone', async () => {
    const walk = { kind: 'walking', ground: 'wood', scuff: 0, pace: 100, seconds: 3 }
    const sound = await layered(walk)
    const tones = [0, 0.6, 1.2, 1.8, 2.4].map((at) =>
      strongest(part(sound, at + 0.03, at + 0.35), 150, 3000),
    )
    // The lowest and the highest of five steps are no one board.
    expect(octaves(Math.max(...tones)) - octaves(Math.min(...tones))).toBeGreaterThan(0.3)
  })

  it('go round as a whole number of them, with no seam', async () => {
    // The first is late, so that the join lies between two steps and not under a foot.
    const walk = { kind: 'walking', pace: 110, at: 0.12, seconds: 2 }
    const round = (ground: string): Promise<Heard> =>
      rendered({ loop: true, seconds: 2, layers: { walk: { ...walk, ground } } })
    joins(await round('gravel'))
    const stone = await round('stone')
    joins(stone)
    // 110 a minute would be 3.7 of them.
    const at = steps(stone)
    expect(at).toHaveLength(4)
    const waits = at.map((time, n) => (at[n + 1] ?? at[0] + 2) - time)
    for (const wait of waits) expect(Math.abs(wait - 0.5)).toBeLessThan(0.07)
  })

  it('are others in every variation, and as loud', async () => {
    const recipe = { layers: { one: { kind: 'walking', ground: 'wood' } } }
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
