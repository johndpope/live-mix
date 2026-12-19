// The starting recipes of what a body does. Each is held to what every recipe
// has to keep, and to what its own line says where that can be measured: that
// a heart beats twice, a hall swells, boots are in step.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { beat, course, felt, middle, waits } from './sound-course'
import {
  apart,
  band,
  bankOf,
  brightness,
  joins,
  lasting,
  levels,
  loudest,
  made,
  onsets,
  part,
} from './sound-support'

// The longest of these is made in a second, and in many on a machine with much else to do.
vi.setConfig({ testTimeout: 30_000 })

const GROUNDS = [
  ...['gravel', 'wood', 'stone', 'grass', 'snow', 'mud', 'metal', 'leaves', 'water'],
].map((ground) => `footstep-${ground}`)

describe('the starting recipes of what a body does', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'people'),
    13,
  )

  it('have what a film and a game ask for first', () => {
    const asked = [
      ...GROUNDS,
      ...['cloth-rustle', 'hand-clap', 'applause', 'finger-snap', 'heartbeat', 'punch'],
      ...['body-fall', 'bite', 'swallow', 'breathing'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('people')
  })

  it('have one step for each ground, and ask for six of each', async () => {
    for (const id of GROUNDS) {
      expect(recipeNamed(id)?.recipe.variations, id).toBe(6)
      expect((await made(id)).seconds, id).toBeLessThan(1.5)
    }
  })

  it('have steps on gravel of which no two are alike and none is louder', async () => {
    const steps = [0, 2, 5].map((variation) => made('footstep-gravel', variation))
    const [one, two, three] = await Promise.all(steps)
    for (const other of [two, three]) {
      expect(Math.abs(loudest(other) - loudest(one))).toBeLessThan(1)
      expect(apart(other.mid, one.mid)).toBeGreaterThan(0.05)
    }
    expect(apart(two.mid, three.mid)).toBeGreaterThan(0.05)
  })

  it('have steps that go on for longer where the ground is loose', async () => {
    const hard = Math.max(
      lasting(await made('footstep-stone')),
      lasting(await made('footstep-wood')),
    )
    for (const ground of ['gravel', 'grass', 'snow', 'leaves']) {
      const sound = await made(`footstep-${ground}`)
      const all = levels(sound)
      const top = Math.max(...all)
      const within = all.filter((level) => level > top - 25).length * 0.005
      expect(within, ground).toBeGreaterThan(hard)
    }
  })

  it('have a heart that beats seventy times a minute, twice each time', async () => {
    // The blood that runs between them is further down than that.
    const at = onsets(await made('heartbeat'), 9, -24)
    expect(at).toHaveLength(28)
    const [one, two] = [at.filter((_, n) => n % 2 === 0), at.filter((_, n) => n % 2 === 1)]
    expect(60 / middle(waits(one))).toBeCloseTo(60 / 0.86, -1)
    // From the first sound to the second the heart is at work, and takes as long in every beat.
    for (const [n, time] of two.entries()) expect(Math.abs(time - one[n] - 0.3)).toBeLessThan(0.02)
  })

  it('have a heart that is no clock, and beats on over the join', async () => {
    const heart = await made('heartbeat')
    const beats = onsets(heart, 9, -24).filter((_, n) => n % 2 === 0)
    const between = waits([...beats, heart.seconds + beats[0]])
    expect(between).toHaveLength(14)
    const [least, most] = [Math.min(...between), Math.max(...between)]
    expect(most - least).toBeGreaterThan(0.008)
    expect(most - least).toBeLessThan(0.06)
    joins(await made('heartbeat', 1))
  })

  it('have a hall that begins to clap and lets it die away', async () => {
    const all = course(await made('applause'), 1)
    const top = all.indexOf(Math.max(...all))
    expect(top).toBeGreaterThanOrEqual(1)
    expect(top).toBeLessThanOrEqual(3)
    expect(all[0]).toBeLessThan(all[top] - 4)
    expect(all[6]).toBeLessThan(all[top] - 8)
    for (let n = top + 1; n < all.length; n += 1) expect(all[n]).toBeLessThan(all[n - 1] + 1)
  })

  it('have fingers that slide before they snap', async () => {
    const all = levels(await made('finger-snap'))
    const top = all.indexOf(Math.max(...all))
    expect(top * 0.005).toBeCloseTo(0.05, 1)
    for (const level of all.slice(2, top - 1)) {
      expect(level).toBeLessThan(all[top] - 12)
      expect(level).toBeGreaterThan(all[top] - 50)
    }
  })

  it('have blows of which the one through a coat is duller than the one on a cheek', async () => {
    expect(brightness(await made('slap'))).toBeGreaterThan(1.3 * brightness(await made('punch')))
  })

  it('have a punch with the weight of a body in it, where a slap has none', async () => {
    expect(felt(await made('punch'))).toBeGreaterThan(felt(await made('slap')) + 6)
  })

  it('have a fall in which an arm comes down after the body', async () => {
    const at = onsets(await made('body-fall'), 3, -20)
    expect(at.length).toBeGreaterThanOrEqual(2)
    expect(at[1] - at[0]).toBeCloseTo(0.24, 1)
  })

  it('have a mouth that chews eight times, with less in it each time', async () => {
    const chewed = await made('chew-crisps')
    expect(chewed.seconds).toBeGreaterThan(7 * 0.46)
    expect(chewed.seconds).toBeLessThan(9 * 0.46)
    expect(beat(chewed, 1.5, 4)).toBeCloseTo(1 / 0.46, 0)
    const [first, fifth, eighth] = [0, 4, 7].map((n) =>
      band(part(chewed, n * 0.46, (n + 1) * 0.46), 500, 12_000),
    )
    expect(fifth).toBeLessThan(first - 4)
    expect(eighth).toBeLessThan(fifth - 2)
  })

  it('have boots in step, a hundred and ten a minute', async () => {
    expect(60 * beat(await made('march'), 1, 4)).toBeCloseTo(110, -1)
  })
})
