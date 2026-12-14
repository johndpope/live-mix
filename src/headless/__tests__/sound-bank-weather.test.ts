// The starting recipes of the weather. Each is held to what every recipe has
// to keep, and to what its own line says where that can be measured: that a
// wind howls, that light rain is drops and heavy rain a roar.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { swing, waves } from './sound-course'
import {
  band,
  bankOf,
  type Heard,
  levels,
  made,
  part,
  RATE,
  rendered,
  spectrum,
} from './sound-support'

// A dozen seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

/**
 * How clear a note there is in a wind, in dB: how far a semitone of it stands
 * over those two to four away, in a second that is clearer than four out of five.
 */
function howl(sound: Heard): number {
  const clear = Array.from({ length: Math.floor(sound.seconds) }, (_, at) => {
    const { mid, rate } = part(sound, at, at + 1)
    const { power, step } = spectrum(mid, rate)
    // From 200 Hz up, over three octaves.
    const semitones = Array.from({ length: 40 }, (_, n) => {
      const [from, to] = [n, n + 1].map((k) => Math.ceil((200 * 2 ** (k / 12)) / step))
      return 10 * Math.log10(power.subarray(from, to).reduce((sum, one) => sum + one, 1e-20))
    })
    const over = semitones.slice(4, -4).map((level, n) => {
      const beside = [0, 1, 2, 6, 7, 8].map((k) => semitones[n + k]).sort((a, b) => a - b)
      return level - (beside[2] + beside[3]) / 2
    })
    return Math.max(...over)
  })
  return clear.sort((a, b) => a - b)[Math.floor(0.8 * clear.length)]
}

describe('the starting recipes of the weather', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'weather'),
    20,
  )

  it('has what a scene outside asks for first', () => {
    const asked = [
      ...['wind-soft', 'wind-howling', 'wind-leaves', 'rain-light', 'rain-steady', 'rain-heavy'],
      ...['rain-on-roof', 'thunder-close', 'thunder-distant', 'hail', 'snowstorm'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('weather')
  })

  it.each([0, 4])(
    'has a wind that howls on a note and a soft one that has none, as their variation %i',
    async (variation) => {
      const howling = howl(await made('wind-howling', variation))
      expect(howling).toBeGreaterThan(howl(await made('wind-soft', variation)) + 1)
    },
  )

  it('has a wind that howls in gusts, and rain that does not come in any', async () => {
    expect(swing(await made('wind-howling'), 0.5)).toBeGreaterThan(5)
    expect(swing(await made('rain-steady'), 0.5)).toBeLessThan(2)
  })

  it('has drops that stand out of light rain and are lost in a downpour', async () => {
    // How far the loudest twentieth of all 5 ms stands over the middle ones.
    const drops = async (id: string): Promise<number> => {
      const all = levels(await made(id)).sort((a, b) => a - b)
      return all[Math.floor(0.95 * all.length)] - all[Math.floor(0.5 * all.length)]
    }
    const [light, steady, heavy] = await Promise.all(
      ['rain-light', 'rain-steady', 'rain-heavy'].map(drops),
    )
    expect(light).toBeGreaterThan(heavy + 2)
    expect(steady).toBeLessThan(light)
    expect(heavy).toBeLessThan(3)
  })

  it('has rain on a roof that is duller than rain in the street', async () => {
    const [roof, street] = await Promise.all(['rain-on-roof', 'rain-steady'].map((id) => made(id)))
    const top = (sound: typeof roof): number => band(sound, 4000, RATE / 2) - band(sound, 20, 4000)
    expect(top(roof)).toBeLessThan(top(street) - 5)
  })

  it('has thunder close by that cracks before it rolls', async () => {
    const sound = await made('thunder-close')
    const all = levels(sound)
    expect(all.indexOf(Math.max(...all)) * 0.005).toBeLessThan(0.5)
    const fallen = (low: number, high: number): number =>
      band(part(sound, 0, 0.5), low, high) - band(part(sound, 2, 2.5), low, high)
    expect(fallen(3000, 10_000)).toBeGreaterThan(fallen(40, 200) + 8)
  })

  it('has distant thunder that only rolls, in more than one wave, whatever is drawn', async () => {
    const recipe = recipeNamed('thunder-distant')?.recipe
    const sounds = await Promise.all([
      ...[0, 1, 2].map((variation) => made('thunder-distant', variation)),
      ...[4, 5].map((seed) => rendered({ ...recipe, seed }, { sliceMs: 0 })),
    ])
    for (const [n, sound] of sounds.entries()) {
      expect(band(sound, 20, 1000) - band(sound, 2000, RATE / 2)).toBeGreaterThan(25)
      expect(waves(sound, 0.25), `thunder ${n}`).toBeGreaterThanOrEqual(3)
    }
  })
})
