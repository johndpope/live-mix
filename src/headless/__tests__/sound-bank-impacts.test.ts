// The starting recipes of heavy things that meet, and of weapons. Each is held
// to what every recipe has to keep, and to what its own line says where that
// can be measured: what comes before a blow, and what comes after it.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { beat, course, felt, sung, waits } from './sound-course'
import {
  band,
  bankOf,
  brightness,
  decibels,
  lasting,
  levels,
  made,
  octaves,
  onsets,
  part,
  strongest,
} from './sound-support'

// The longest of these is made in a second, and in many on a machine with much else to do.
vi.setConfig({ testTimeout: 30_000 })

/** When a sound is at its loudest, in seconds. */
const top = (all: readonly number[]): number => all.indexOf(Math.max(...all)) * 0.005

describe('the starting recipes of impacts', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'impacts'),
    4,
  )

  it('have what a film and a game ask for first', () => {
    const asked = [
      ...['impact-heavy', 'impact-metal', 'impact-wood', 'stone-fall', 'debris'],
      ...['sword-clash', 'arrow-hit', 'whip-crack', 'car-crash'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('impacts')
  })

  it('have a blow of great weight, which is lower than one on wood or metal', async () => {
    const heavy = brightness(await made('impact-heavy'))
    expect(brightness(await made('impact-wood'))).toBeGreaterThan(1.2 * heavy)
    expect(brightness(await made('impact-metal'))).toBeGreaterThan(2 * heavy)
  })

  it('have metal that rings on after wood has fallen silent', async () => {
    const silent = lasting(await made('impact-wood'), 50)
    for (const id of ['impact-metal', 'sword-clash']) {
      expect(lasting(await made(id), 50), id).toBeGreaterThan(1.5 * silent)
    }
  })

  it('have stones and rubble that thin out', async () => {
    for (const id of ['stone-fall', 'debris']) {
      const sound = await made(id)
      const half = sound.seconds / 2
      const count = (from: number): number =>
        levels(part(sound, from, from + half)).filter((level) => level > -45).length
      expect(count(half), id).toBeLessThan(0.7 * count(0))
      expect(sound.seconds, id).toBeGreaterThan(2)
    }
  })

  it('have an arrow and a whip that are heard before they arrive', async () => {
    for (const [id, at] of [
      ['arrow-hit', 0.25],
      ['whip-crack', 0.3],
    ] as const) {
      const all = levels(await made(id))
      expect(top(all), id).toBeCloseTo(at, 1)
      const air = all.slice(Math.round((at - 0.1) / 0.005), Math.round((at - 0.02) / 0.005))
      expect(Math.max(...air), id).toBeLessThan(Math.max(...all) - 6)
      expect(Math.min(...air), id).toBeGreaterThan(Math.max(...all) - 40)
    }
  })

  it('have an arrow whose shaft is heard shaking once it has struck', async () => {
    const arrow = await made('arrow-hit')
    const shaking = decibels(part(arrow, 0.35, 0.5).mid)
    expect(shaking).toBeGreaterThan(Math.max(...levels(arrow)) - 36)
    expect(beat(part(arrow, 0.3, 0.8), 15, 60)).toBeCloseTo(30, -1)
  })

  it('have a whip whose air rises to its crack', async () => {
    const whip = await made('whip-crack')
    const air = (from: number): number => brightness(part(whip, from, from + 0.08))
    expect(octaves(air(0.21) / air(0.08))).toBeGreaterThan(0.3)
  })

  it('have tyres that squeal lower the slower the car is', async () => {
    const car = await made('car-skid')
    const hz = (from: number): number => strongest(part(car, from, from + 0.3), 500, 1200)
    expect(octaves(hz(0.2) / 950)).toBeCloseTo(0, 0)
    expect(octaves(hz(1.4) / hz(0.2))).toBeLessThan(-0.15)
    expect(sung(part(car, 0.2, 0.8), 500, 1200)).toBeGreaterThan(-3)
  })

  it('have a crash with tyres before it and glass after it', async () => {
    const crash = await made('car-crash')
    expect(top(levels(crash))).toBeCloseTo(1.2, 1)
    expect(strongest(part(crash, 0.3, 0.9), 500, 1200)).toBeGreaterThan(700)
    const after = part(crash, 1.7, 2.6)
    expect(onsets(after, 6, -40).length).toBeGreaterThanOrEqual(3)
    expect(band(after, 2500, 12_000)).toBeGreaterThan(band(after, 500, 2500))
  })

  it('have what is heavy felt as it comes down, and not only heard', async () => {
    expect(felt(part(await made('car-crash'), 1.1, 1.8))).toBeGreaterThan(-10)
    for (const id of ['debris', 'stone-fall']) {
      expect(felt(await made(id)), id).toBeGreaterThan(-14)
    }
  })

  it('have heavy pieces of rubble that come down at no pace', async () => {
    const sound = await made('debris')
    const low: number[] = []
    for (let at = 0; at + 0.04 <= sound.seconds; at += 0.02) {
      low.push(band(part(sound, at, at + 0.04), 20, 125))
    }
    // One has landed where what is felt of them grows by 6 dB within 0.04 s.
    const landed = low.flatMap((level, n) =>
      n > 1 && level > low[n - 2] + 6 && level > Math.max(...low) - 20 ? [n * 0.02] : [],
    )
    const between = waits(landed).filter((wait) => wait > 0.05)
    expect(between.length).toBeGreaterThan(3)
    expect(Math.max(...between)).toBeGreaterThan(2 * Math.min(...between))
  })

  it('have a crack in the ice that runs on after it has split', async () => {
    const all = course(await made('ice-crack'), 0.1)
    expect(all[0]).toBe(Math.max(...all))
    expect(all[3]).toBeGreaterThan(all[0] - 35)
    expect(all[5]).toBeLessThan(all[1] - 6)
  })
})
