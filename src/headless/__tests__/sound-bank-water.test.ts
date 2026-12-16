// The starting recipes of water. Each is held to what every recipe has to
// keep, and to what its own line says where that can be measured: one drop
// is one, a glass fills, a calm sea comes in waves.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { course, felt, swing } from './sound-course'
import {
  band,
  bankOf,
  bright,
  lasting,
  levels,
  made,
  onsets,
  part,
  RATE,
  strongest,
} from './sound-support'

// A dozen seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

describe('the starting recipes of water', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'water'),
    20,
  )

  it('has what a scene at the water asks for first', () => {
    const asked = [
      ...['sea-calm', 'sea-rough', 'stream', 'river', 'waterfall', 'drip', 'splash-small'],
      ...['splash-big', 'pour-glass', 'bubbles', 'boil', 'underwater', 'sink-drain'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('water')
  })

  it('has a drip that is one drop, on a note, and gone at once', async () => {
    const sound = await made('drip')
    expect(onsets(sound, 20, -20)).toHaveLength(1)
    expect(lasting(sound, 20)).toBeLessThan(0.35)
    const hz = strongest(part(sound, 0, 0.2))
    expect(hz).toBeGreaterThan(250)
    expect(hz).toBeLessThan(2500)
  })

  it('has a glass whose note climbs as it fills', async () => {
    const sound = await made('pour-glass')
    const leans = (from: number, to: number): number =>
      band(part(sound, from, to), 1000, 4000) - band(part(sound, from, to), 250, 700)
    expect(leans(2.2, 2.8)).toBeGreaterThan(leans(0.2, 0.8) + 8)
  })

  it('has a bottle whose glugs sink as it empties', async () => {
    // What has run out leaves room for air, and more air sings lower. Each glug is two semitones
    // under the one before, so the last three lie an octave under the first three. Chance moves
    // each of them as well, and evens out over four bottles.
    const bottles = await Promise.all([0, 1, 2, 3].map((n) => made('bottle-glug', n)))
    const falls = bottles.map((one) => bright(part(one, 0, 0.95)) - bright(part(one, 1.95, 3)))
    expect(falls.reduce((sum, fall) => sum + fall, 0) / falls.length).toBeCloseTo(1, 0)
  })

  it('has a calm sea that comes in three waves', async () => {
    const sound = await made('sea-calm')
    const all = course(sound, 0.5)
    const high = Math.max(...all) - 3
    const low = Math.max(...all) - 6
    // Waves counted as a tide would be: over the one line, then under the other.
    let [waves, up] = [0, false]
    for (const level of all) {
      if (!up && level > high) [waves, up] = [waves + 1, true]
      else if (up && level < low) up = false
    }
    expect(waves).toBe(3)
  })

  it('has bubbles that are heard one by one in a stream and not in a waterfall', async () => {
    const peaks = async (id: string): Promise<number> => {
      const all = levels(await made(id)).sort((a, b) => a - b)
      return all[Math.floor(0.95 * all.length)] - all[Math.floor(0.5 * all.length)]
    }
    const [stream, river, waterfall] = await Promise.all(
      ['stream', 'river', 'waterfall'].map(peaks),
    )
    expect(stream).toBeGreaterThan(waterfall + 1.5)
    expect(river).toBeLessThan(stream)
  })

  it('has a waterfall that is felt in the ground, and a river that is not', async () => {
    const low = async (id: string): Promise<number> => {
      const sound = await made(id)
      return band(sound, 20, 300) - band(sound, 20, RATE / 2)
    }
    expect(await low('waterfall')).toBeGreaterThan((await low('river')) + 2)
  })

  it('has a crater of lava that is felt, and a pan of water that is not', async () => {
    expect(felt(await made('lava'))).toBeGreaterThan(-12)
    expect(felt(await made('boil'))).toBeLessThan(-20)
  })

  it('has little left over 2 kHz under water', async () => {
    const sound = await made('underwater')
    expect(band(sound, 20, 2000) - band(sound, 2000, RATE / 2)).toBeGreaterThan(20)
  })

  it('has a jump that is lower and longer than a stone', async () => {
    const [big, small] = await Promise.all(['splash-big', 'splash-small'].map((id) => made(id)))
    expect(lasting(big, 25)).toBeGreaterThan(1.5 * lasting(small, 25))
    const low = (sound: typeof big): number => band(sound, 20, 400) - band(sound, 20, RATE / 2)
    expect(low(big)).toBeGreaterThan(low(small))
  })

  it('has breakers that swing further than a river flows', async () => {
    const [sea, river] = await Promise.all(['sea-rough', 'river'].map((id) => made(id)))
    expect(swing(sea, 0.5)).toBeGreaterThan(swing(river, 0.5) + 3)
  })
})
