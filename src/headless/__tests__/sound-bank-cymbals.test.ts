// The starting recipes of cymbals. Each is held to what every recipe has to
// keep, and to what its own line says where that can be measured: that it has no
// note, that a crash opens up, that a swell comes from nothing, and that a soft
// stroke of it is another sound and not a quiet one.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES, ringsOn, type SoundRecipe, strokesOf } from '../sound'
import {
  band,
  bankOf,
  brightness,
  decibels,
  type Heard,
  lasting,
  levels,
  loudest,
  made,
  over,
  part,
  rendered,
} from './sound-support'
import { standsOut } from './sound-tones'

// Each of them is a thousand tones that ring for seconds.
vi.setConfig({ testTimeout: 120_000 })

const DRUMS = RECIPES.filter(({ family }) => family === 'drums')
const recipeOf = (id: string): SoundRecipe => {
  const found = recipeNamed(id)
  if (!found) throw new Error(`There is no recipe "${id}".`)
  return found.recipe
}

/** What it has when the click is over, beside its first hundredth of a second, in dB. */
const washOf = (sound: Heard, at: number): number =>
  decibels(part(sound, at, at + 0.05).mid) - decibels(part(sound, 0, 0.01).mid)

/** The level between two frequencies for a tenth of a second from `at` on, in dB. */
const bandAt = (sound: Heard, at: number, low: number, high: number): number =>
  band(part(sound, at, at + 0.1), low, high)

/** When a sound is at its loudest, in seconds. */
const top = (sound: Heard): number => {
  const all = levels(sound)
  return 0.005 * all.indexOf(Math.max(...all))
}

describe('the starting recipes of cymbals', () => {
  bankOf(DRUMS, 12)

  it('have what a beat asks for, and what it arrives at', () => {
    const asked = [
      ...['ride-cymbal', 'ride-bell', 'crash-cymbal', 'crash-choke'],
      ...['cymbal-swell', 'flat-ride', 'splash-cymbal'],
    ]
    expect(DRUMS.map(({ id }) => id).sort()).toEqual(asked.sort())
  })

  it('have no note, as they stand in any key', async () => {
    for (const { id } of DRUMS) {
      const sound = await made(id)
      const from = id === 'cymbal-swell' ? 2.8 : 0
      for (const at of [0.06, 0.2, 0.5, 1].filter((each) => from + each + 0.2 < sound.seconds)) {
        const clear = standsOut(part(sound, from + at, from + at + 0.17), 800)
        expect(clear, `${id}, ${at} s on`).toBeLessThan(19)
      }
    }
  })

  it('are three cymbals: one with its bell, one that crashes, and what is made of those', () => {
    const plate = (id: string): object => {
      const { seed, layers } = recipeOf(id)
      return { seed, name: Object.keys(layers), size: Object.values(layers)[0].size }
    }
    expect(plate('ride-bell')).toEqual(plate('ride-cymbal'))
    expect(plate('crash-choke')).toEqual(plate('crash-cymbal'))
    expect(plate('cymbal-swell')).toEqual(plate('crash-cymbal'))
  })

  it('have a ride whose click is over at once, with a wash that goes on under it', async () => {
    const ride = await made('ride-cymbal')
    expect(washOf(ride, 0.03)).toBeGreaterThan(-13)
    expect(washOf(ride, 0.03)).toBeLessThan(-4)
    expect(washOf(ride, 1)).toBeGreaterThan(-32)
    // On the bell more is left of it, and a flat one has hardly any.
    expect(washOf(await made('ride-bell'), 0.3)).toBeGreaterThan(washOf(ride, 0.3) + 2)
    expect(washOf(await made('flat-ride'), 0.3)).toBeLessThan(washOf(ride, 0.3) - 3)
  })

  it('have a crash that opens up after the stroke, rings for seconds, and does not hiss', async () => {
    const crash = await made('crash-cymbal')
    const high = [0, 0.1, 0.2, 0.3, 0.5].map((at) => bandAt(crash, at, 2000, 8000))
    expect(high.indexOf(Math.max(...high))).toBeGreaterThan(0)
    expect(lasting(crash, 40)).toBeGreaterThan(3)
    expect(over(8000)(part(crash, 0.1, 0.6))).toBeLessThan(-8)
    expect(lasting(await made('splash-cymbal'), 40)).toBeLessThan(0.7 * lasting(crash, 40))
    const opened = async (id: string): Promise<number> => brightness(part(await made(id), 0, 0.3))
    expect(await opened('splash-cymbal')).toBeGreaterThan(1.1 * (await opened('crash-cymbal')))
  })

  it('have a crash that a hand stops once it has opened up', async () => {
    const choked = await made('crash-choke')
    expect(choked.seconds).toBeLessThan(0.9)
    const open = decibels(part(choked, 0.35, 0.45).mid)
    expect(decibels(part(choked, 0.6, 0.65).mid)).toBeLessThan(open - 20)
  })

  it('have a swell that comes from nothing, is full after three seconds and rings on', async () => {
    const swell = await made('cymbal-swell')
    expect(top(swell)).toBeGreaterThan(2.7)
    expect(top(swell)).toBeLessThan(3.1)
    const full = decibels(part(swell, 2.8, 3).mid)
    expect(decibels(part(swell, 0.1, 0.3).mid)).toBeLessThan(full - 20)
    expect(decibels(part(swell, 4, 4.2).mid)).toBeGreaterThan(full - 16)
  })

  it('are struck as they are written, softly and fully, and softly is darker', async () => {
    for (const id of ['ride-cymbal', 'ride-bell', 'crash-cymbal', 'flat-ride', 'splash-cymbal']) {
      const strokes = strokesOf(recipeOf(id))
      expect(strokes.map(({ strength }) => strength)).toEqual([0.7, 0.4, 1])
      expect(strokes[0].recipe).toEqual(recipeOf(id))
      const [, soft, full] = strokes
      const [quiet, loud] = [await rendered(soft.recipe), await rendered(full.recipe)]
      expect(over(5000)(loud), id).toBeGreaterThan(over(5000)(quiet) + 0.8)
    }
  })

  it('are struck in no other way where two mallets roll, and are none of what is no cymbal', () => {
    expect(strokesOf(recipeOf('cymbal-swell'))).toEqual([])
    expect(strokesOf(recipeOf('door-knock'))).toEqual([])
    expect(DRUMS.every(({ recipe }) => ringsOn(recipe))).toBe(true)
    expect(RECIPES.filter(({ recipe }) => ringsOn(recipe))).toHaveLength(DRUMS.length)
  })

  it('are never struck the same twice, and always as loud', async () => {
    for (const id of ['ride-cymbal', 'crash-cymbal']) {
      const [first, ...later] = [await made(id), await made(id, 1), await made(id, 2)]
      for (const each of later) {
        expect(loudest(each)).toBeCloseTo(loudest(first), 0)
        const both = first.mid.reduce((sum, x, i) => sum + x * (each.mid[i] ?? 0), 0)
        const own = [first, each].map(({ mid }) => mid.reduce((sum, x) => sum + x * x, 0))
        expect(Math.abs(both) / Math.sqrt(own[0] * own[1])).toBeLessThan(0.7)
      }
    }
  })
})
