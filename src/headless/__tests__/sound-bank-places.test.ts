// The starting recipes of places. Each is held to what every recipe has to
// keep, and to what its own line says where that can be measured: that a
// room is quiet and a cave rings, that a crowd talks on every side.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { course, felt, share, swing } from './sound-course'
import {
  band,
  bankOf,
  levels,
  likeness,
  made,
  onsets,
  part,
  RATE,
  strongest,
  truePeak,
} from './sound-support'

// A dozen seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

describe('the starting recipes of places', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'places'),
    30,
  )

  it('has the places a story goes to first, and every one of them is a bed', () => {
    const asked = [
      ...['forest-day', 'night', 'city-distant', 'room-tone', 'cave-drips', 'crowd-murmur'],
      ...['harbour', 'cellar', 'jungle', 'battlefield-distant'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('places')
    for (const { id, family, recipe } of RECIPES) {
      if (family !== 'places') continue
      expect(recipe.loop, id).toBe(true)
      expect(recipe.seconds, id).toBeGreaterThanOrEqual(12)
      expect(recipe.seconds, id).toBeLessThanOrEqual(30)
    }
  })

  it('has a room that is nearly silent and never changes', async () => {
    const sound = await made('room-tone')
    expect(truePeak(sound)).toBeLessThan(-24)
    expect(swing(sound, 0.5)).toBeLessThan(2)
  })

  it('has birds over a forest, and crickets over an owl at night', async () => {
    const day = await made('forest-day')
    expect(strongest(day, 1000)).toBeGreaterThan(2000)
    expect(onsets(day, 9, -30).length).toBeGreaterThan(8)
    const night = await made('night')
    expect(strongest(night, 1000)).toBeGreaterThan(3500)
  })

  it('has drops in a cave that ring on', async () => {
    const sound = await made('cave-drips')
    const at = onsets(sound, 12, -20)
    expect(at.length).toBeGreaterThan(4)
    expect(at.length).toBeLessThan(40)
    // What is left a third of a second after the first of them, over what was there before it.
    const all = levels(sound)
    const quiet = [...all].sort((a, b) => a - b)[Math.floor(0.1 * all.length)]
    const after = all.slice(Math.round((at[0] + 0.2) / 0.005), Math.round((at[0] + 0.3) / 0.005))
    expect(Math.max(...after)).toBeGreaterThan(quiet + 6)
  })

  it('has a crowd on every side that talks and never stops', async () => {
    const sound = await made('crowd-murmur')
    expect(likeness(sound)).toBeLessThan(0.7)
    expect(band(sound, 200, 4000) - band(sound, 20, 200)).toBeGreaterThan(6)
    const all = course(sound, 0.25)
    expect(Math.max(...all) - Math.min(...all)).toBeLessThan(14)
  })

  it('has a city and a battle far off, of which only the low end is left', async () => {
    for (const id of ['city-distant', 'battlefield-distant']) {
      const sound = await made(id)
      expect(band(sound, 20, 1500) - band(sound, 1500, RATE / 2), id).toBeGreaterThan(12)
    }
  })

  it('has a beach whose waves are felt as they break, and wash over the sand more than they boom', async () => {
    const sound = await made('beach')
    expect(felt(sound)).toBeGreaterThan(-15)
    expect(share(sound, 2000, RATE / 2)).toBeGreaterThan(felt(sound) + 4)
  })

  it('has a horn in the mist of the harbour', async () => {
    const sound = await made('harbour')
    const low = (from: number): number => band(part(sound, from, from + 1), 80, 400)
    expect(low(8)).toBeGreaterThan(low(4) + 6)
  })
})
