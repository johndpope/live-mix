// The starting recipes of fire. Each is held to what every recipe has to keep,
// and to what its own line says where that can be measured: that wood cracks
// when it likes, that a match flares and burns down, that a pan hisses.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { course, middle, waits } from './sound-course'
import {
  band,
  bankOf,
  decibels,
  levels,
  made,
  octaves,
  onsets,
  part,
  strongest,
} from './sound-support'

// The longest of these is made in a second, and in many on a machine with much else to do.
vi.setConfig({ testTimeout: 30_000 })

describe('the starting recipes of fire', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'fire'),
    13,
  )

  it('have what a film and a game ask for first', () => {
    const asked = ['fire-crackle', 'fire-large', 'match-strike', 'torch', 'sizzle', 'fuse']
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('fire')
  })

  it('have wood that cracks in no rhythm', async () => {
    const waited = waits(onsets(await made('fire-crackle'), 9, -40))
    expect(waited.length).toBeGreaterThan(20)
    expect(Math.max(...waited)).toBeGreaterThan(4 * middle(waited))
  })

  it('have a large fire that roars where a small one only crackles', async () => {
    const [small, large] = [await made('fire-crackle'), await made('fire-large')]
    // Both have the same peak, so what is louder has more in it between its cracks.
    expect(decibels(large.mid)).toBeGreaterThan(decibels(small.mid) + 4)
  })

  it('have a torch whose flame flutters more than that of a fireplace', async () => {
    /** How far the loud quarters of a second of a flame stand over the quiet ones, in dB. No crackle lies so low. */
    const flutters = async (id: string): Promise<number> => {
      const sound = await made(id)
      const all = Array.from({ length: 48 }, (_, n) =>
        band(part(sound, n / 4, (n + 1) / 4), 60, 500),
      ).sort((a, b) => a - b)
      return all[43] - all[4]
    }
    expect(await flutters('torch')).toBeGreaterThan((await flutters('fire-crackle')) + 3)
  })

  it('have a match that is drawn, flares up and burns down', async () => {
    const match = await made('match-strike')
    const all = course(match, 0.1)
    expect(Math.max(...all.slice(1, 6))).toBeGreaterThan(all[10] + 10)
    // The flame is lower than the scrape that lights it.
    const low = (from: number): number =>
      band(part(match, from, from + 0.1), 100, 1000) -
      band(part(match, from, from + 0.1), 3000, 12_000)
    expect(low(0.3)).toBeGreaterThan(low(0) + 6)
  })

  it('have a pan that hisses without end', async () => {
    const pan = await made('sizzle')
    expect(band(pan, 2000, 12_000)).toBeGreaterThan(band(pan, 20, 2000) + 6)
    const all = course(pan, 0.5)
    expect(Math.min(...all)).toBeGreaterThan(Math.max(...all) - 10)
  })

  it('have a fuse that burns for three seconds and is out', async () => {
    const all = course(await made('fuse'), 0.25)
    const loud = all.slice(0, 11)
    expect(Math.max(...loud) - Math.min(...loud)).toBeLessThan(14)
    expect(all[13]).toBeLessThan(Math.min(...loud) - 10)
  })

  it('have a firework that climbs, bursts and crackles', async () => {
    for (const variation of [0, 3]) {
      const rocket = await made('firework', variation)
      // It whistles on several tones, and now one is the strongest and now another. Each climbs.
      const first = strongest(part(rocket, 0, 0.1), 800, 6000)
      let hz = first
      for (const at of [0.1, 0.2, 0.3, 0.4]) {
        hz = strongest(part(rocket, at, at + 0.1), 0.9 * hz, 1.25 * hz)
      }
      expect(octaves(hz / first), `variation ${variation}`).toBeGreaterThan(0.3)
    }
    const rocket = await made('firework')
    const all = levels(rocket)
    const top = all.indexOf(Math.max(...all)) * 0.005
    expect(top).toBeGreaterThan(1.3)
    expect(top).toBeLessThan(1.7)
    expect(band(part(rocket, top, top + 0.3), 20, 500)).toBeGreaterThan(
      band(part(rocket, top, top + 0.3), 1000, 12_000) + 6,
    )
    expect(onsets(part(rocket, 1.9, 4), 4, -50).length).toBeGreaterThan(8)
  })
})
