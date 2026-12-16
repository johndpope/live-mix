// The starting recipes of creatures. Each is held to what every recipe has
// to keep, and to what its own line says where that can be measured: how
// often a dog barks, where an owl hoots, how fast a cat purrs.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { beat, calls, course, felt, leftward, share, waits } from './sound-course'
import { band, bankOf, made, octaves, onsets, part, RATE, strongest, tone } from './sound-support'

// A dozen seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

describe('the starting recipes of creatures', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'creatures'),
    20,
  )

  it('has the beasts and the monsters that are asked for first', () => {
    const asked = [
      ...['crickets', 'bird-chirp', 'birdsong', 'owl', 'frog', 'bees', 'fly', 'cat-purr'],
      ...['dog-bark', 'monster-growl', 'monster-roar', 'ghost', 'snake-hiss', 'horse-gallop'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('creatures')
  })

  it.each([
    { id: 'dog-bark', times: 2 },
    { id: 'crow-caw', times: 3 },
    { id: 'owl', times: 2 },
    { id: 'seagull', times: 6 },
  ])('$id calls $times times', async ({ id, times }) => {
    expect(calls(await made(id), 10)).toBe(times)
  })

  it('has a duck that is less sure each of four times', async () => {
    const sound = await made('duck-quack')
    const loud = [0, 1, 2, 3].map((n) =>
      Math.max(...course(part(sound, n * 0.39, n * 0.39 + 0.36), 0.04)),
    )
    for (let n = 1; n < 4; n += 1) expect(loud[n]).toBeLessThan(loud[n - 1])
  })

  it('has a gull that cries with a full voice and is no flute', async () => {
    const gull = await made('seagull')
    // A beak sends out little of the first tone, and more of those over it.
    expect(share(gull, 1600, 6000)).toBeGreaterThan(share(gull, 500, 1500) + 3)
  })

  it('has an owl that hoots low and clear, and crickets far over it', async () => {
    const owl = await made('owl')
    const hoot = strongest(part(owl, 0.1, 0.4))
    expect(hoot).toBeGreaterThan(280)
    expect(hoot).toBeLessThan(420)
    expect(band(owl, 250, 500) - band(owl, 800, RATE / 2)).toBeGreaterThan(15)
    expect(strongest(await made('crickets'))).toBeGreaterThan(3500)
  })

  it('has a cat that purrs some 26 times a second', async () => {
    const sound = await made('cat-purr')
    const rate = beat(part(sound, 0.2, 5), 18, 40)
    expect(rate).toBeGreaterThan(22)
    expect(rate).toBeLessThan(30)
  })

  it('has a wolf whose howl climbs and sinks again', async () => {
    const sound = await made('wolf-howl')
    const hz = (at: number): number => octaves(tone(part(sound, at, at + 0.15)))
    expect(hz(1.5) - hz(0.15)).toBeGreaterThan(0.5)
    expect(hz(1.5) - hz(3.1)).toBeGreaterThan(0.4)
  })

  it('has monsters that are lower than any dog, and a roar that is higher than a growl', async () => {
    const hz = async (id: string, from: number, to: number): Promise<number> =>
      tone(part(await made(id), from, to))
    const growl = await hz('monster-growl', 0.6, 1.2)
    const roar = await hz('monster-roar', 0.8, 1.4)
    expect(growl).toBeLessThan(110)
    expect(roar).toBeGreaterThan(growl)
    expect(roar).toBeLessThan(260)
  })

  it('has a horse whose hooves fall in threes, each stride near to half a second and none a copy', async () => {
    const at = onsets(await made('horse-gallop'), 8, -30)
    // Eight strides fit into its 4 seconds.
    expect(at).toHaveLength(24)
    const strides = Array.from({ length: 8 }, (_, n) => at.slice(3 * n, 3 * n + 3))
    for (const [n, [first, second, third]] of strides.entries()) {
      expect(Math.abs(second - first - 0.12), `stride ${n}`).toBeLessThan(0.008)
      expect(Math.abs(third - first - 0.25), `stride ${n}`).toBeLessThan(0.008)
    }
    const long = waits(strides.map(([first]) => first))
    for (const wait of long) expect(Math.abs(wait - 0.5)).toBeLessThan(0.025)
    expect(Math.max(...long) - Math.min(...long)).toBeGreaterThan(0.008)
  })

  it('has a horse that weighs something', async () => {
    expect(felt(await made('horse-gallop'))).toBeGreaterThan(-14)
  })

  it('has a snake that is all hiss', async () => {
    const sound = await made('snake-hiss')
    expect(band(sound, 3000, RATE / 2) - band(sound, 20, 3000)).toBeGreaterThan(8)
  })

  it('has a fly that goes round the head', async () => {
    const sound = await made('fly')
    const sides = [0.3, 0.9, 1.5, 2.1, 2.7].map((at) => leftward(part(sound, at, at + 0.3)))
    expect(Math.max(...sides)).toBeGreaterThan(3)
    expect(Math.min(...sides)).toBeLessThan(-3)
  })
})
