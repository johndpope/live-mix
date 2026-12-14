// The starting recipes of what carries from one moment to the next. Each is
// held to what every recipe has to keep, and to what its own line says where
// that can be measured.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { course, leftward } from './sound-course'
import {
  band,
  bankOf,
  brightness,
  lasting,
  levels,
  loudest,
  made,
  octaves,
  part,
  RATE,
  rendered,
  strongest,
} from './sound-support'

// A dozen seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

/** When it is loudest, as a share of its length. */
async function loudestAt(id: string): Promise<number> {
  const all = course(await made(id), 0.05)
  return (all.indexOf(Math.max(...all)) + 0.5) / all.length
}

describe('the starting recipes of transitions', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'transitions'),
    15,
    // A circuit that hangs, and a clock.
    ['glitch', 'time-stop'],
  )

  it('has what a trailer and a game ask for first', () => {
    const asked = [
      ...['whoosh', 'whoosh-fast', 'riser', 'downer', 'swell', 'reverse-swell', 'sub-drop'],
      ...['boom', 'glitch', 'sparkle', 'magic-cast', 'teleport', 'freeze', 'explosion'],
      ...['explosion-distant', 'gunshot'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('transitions')
  })

  it.each([0, 2])(
    'have an explosion that is loudest as it goes off and loses its top first, as its variation %i',
    async (variation) => {
      const sound = await made('explosion', variation)
      const rest = part(sound, 0.1, sound.seconds)
      expect(loudest(part(sound, 0, 0.1))).toBeGreaterThan(loudest(rest) + 2)
      // The last of what it threw up has come down after 1.9 s.
      const fallen = (low: number, high: number): number =>
        band(part(sound, 0, 0.5), low, high) - band(part(sound, 2, 2.5), low, high)
      expect(fallen(3000, 10_000)).toBeGreaterThan(fallen(40, 200) + 18)
    },
  )

  // By how many octaves the middle of a sound moves from one stretch to another, in seconds.
  it.each([
    { id: 'riser', from: [0.3, 0.8], to: [3.4, 3.9], least: 1.2, most: 6 },
    { id: 'downer', from: [0.05, 0.3], to: [1.6, 2.1], least: -6, most: -2 },
    { id: 'sub-drop', from: [0.15, 0.35], to: [1.2, 1.9], least: -2, most: -0.3 },
  ])('$id moves by $least to $most octaves', async ({ id, from, to, least, most }) => {
    const sound = await made(id)
    const middles = [from, to].map(([a, b]) => octaves(brightness(part(sound, a, b))))
    expect(middles[1] - middles[0]).toBeGreaterThan(least)
    expect(middles[1] - middles[0]).toBeLessThan(most)
  })

  it('are loudest where their line says', async () => {
    expect(await loudestAt('riser')).toBeGreaterThan(0.9)
    expect(await loudestAt('reverse-swell')).toBeGreaterThan(0.85)
    const swell = await loudestAt('swell')
    expect(swell).toBeGreaterThan(0.3)
    expect(swell).toBeLessThan(0.7)
    expect(await loudestAt('gunshot')).toBeLessThan(0.1)
  })

  it.each(['riser', 'reverse-swell', 'glitch'])('%s stops dead', async (id) => {
    const all = levels(await made(id))
    const top = Math.max(...all)
    const last = all.map((level) => level > top - 9).lastIndexOf(true)
    // What is left after 40 ms is the room answering.
    expect(Math.max(-120, ...all.slice(last + 8, last + 12))).toBeLessThan(top - 25)
  })

  it('have a whoosh that goes from the left to the right', async () => {
    const sound = await made('whoosh')
    expect(leftward(part(sound, 0.1, 0.35))).toBeGreaterThan(2)
    expect(leftward(part(sound, 0.6, 0.85))).toBeLessThan(-2)
  })

  it('have a shot that is shorter and brighter than a cannon, and a blast that is duller far away', async () => {
    const [shot, cannon, near, far] = await Promise.all(
      ['gunshot', 'cannon', 'explosion', 'explosion-distant'].map((id) => made(id)),
    )
    expect(lasting(shot, 20)).toBeLessThan(lasting(cannon, 20))
    expect(brightness(part(shot, 0, 0.3))).toBeGreaterThan(brightness(part(cannon, 0, 0.3)))
    const top = (sound: typeof near): number => band(sound, 2000, RATE / 2) - band(sound, 20, 2000)
    expect(top(far)).toBeLessThan(top(near) - 10)
  })

  it('have magic that shines: bells far over the rest', async () => {
    expect(strongest(await made('sparkle'))).toBeGreaterThan(1200)
    expect(strongest(await made('heal'), 300)).toBeGreaterThan(400)
  })

  it('have a spell whose bells shimmer as they ring', async () => {
    const recipe = recipeNamed('magic-cast')?.recipe
    const lands = { ...recipe?.layers.lands, at: 0, repeat: undefined }
    const bell = await rendered({ seed: recipe?.seed, layers: { lands } }, { sliceMs: 0 })
    // A plain one only falls. Where two of its tones lie side by side it swells again whenever they meet.
    const all = course(part(bell, 0, 1.5), 0.05)
    const swells = all.filter((level, n) => level > all[n - 1] && all[n - 1] < all[n - 2])
    expect(swells.length).toBeGreaterThanOrEqual(4)
  })

  it('have ice that is bright as it freezes', async () => {
    const ice = await made('freeze')
    // Twice as much of it lies over 2 kHz as under.
    expect(band(ice, 2000, RATE / 2)).toBeGreaterThan(band(ice, 20, 2000) + 3)
  })
})
