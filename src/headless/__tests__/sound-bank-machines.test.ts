// The starting recipes of machines. Each is held to what every recipe has to
// keep, and to what its own line says where that can be measured: how often
// a rotor beats and a clock ticks, where a car is, that an engine settles.

import { describe, expect, it, vi } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { beat, course, felt, leftward, middle, swing, waits } from './sound-course'
import {
  band,
  bankOf,
  decibels,
  made,
  octaves,
  onsets,
  part,
  RATE,
  strongest,
  tone,
} from './sound-support'

// A dozen seconds of sound take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

describe('the starting recipes of machines', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'machines'),
    20,
    ['clock-tick', 'foghorn'],
  )

  it('has what a film and a game ask for first', () => {
    const asked = [
      ...['engine-idle', 'engine-start', 'motor-small', 'car-pass', 'fan', 'hum-electric'],
      ...['clock-tick', 'gears', 'steam-hiss', 'server-room', 'spaceship-hum', 'computer-bleeps'],
      ...['drill', 'helicopter', 'train-pass', 'radio-static'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('machines')
  })

  it('has a clock that keeps time, whichever of them it is, and a counter that does not', async () => {
    for (const variation of [0, 4]) {
      const clock = await made('clock-tick', variation)
      // The two clicks of one tick are 26 ms apart, and some of them are told from each other.
      const ticks = waits(onsets(clock, 15, -30)).filter((wait) => wait > 0.1)
      expect(ticks.length).toBeGreaterThan(10)
      for (const wait of ticks) expect(Math.abs(wait - 0.5)).toBeLessThan(0.008)
    }
    const clicks = waits(onsets(await made('geiger-counter'), 6, -35))
    expect(clicks.length).toBeGreaterThan(20)
    expect(Math.max(...clicks)).toBeGreaterThan(3 * middle(clicks))
  })

  // How often a second each of them beats.
  it.each([
    { id: 'helicopter', least: 8, most: 20, beats: 12 },
    { id: 'film-projector', least: 15, most: 40, beats: 24 },
  ])('$id beats $beats times a second', async ({ id, least, most, beats }) => {
    expect(beat(await made(id), least, most)).toBeCloseTo(beats, 0)
  })

  it('has a hum on the note of the mains that does not change, whichever of them it is', async () => {
    for (const variation of [0, 3]) {
      const sound = await made('hum-electric', variation)
      expect(tone(part(sound, 0, 2))).toBeCloseTo(100, 0)
      expect(swing(sound, 0.25)).toBeLessThan(1)
    }
  })

  it('has a car that comes from the left, is loudest as it passes and sinks in pitch', async () => {
    const sound = await made('car-pass')
    const all = course(sound, 0.25)
    const top = all.indexOf(Math.max(...all)) * 0.25
    expect(top).toBeGreaterThan(0.3 * sound.seconds)
    expect(top).toBeLessThan(0.7 * sound.seconds)
    expect(leftward(part(sound, 0.5, 1.5))).toBeGreaterThan(3)
    expect(leftward(part(sound, sound.seconds - 1.5, sound.seconds - 0.5))).toBeLessThan(-3)
    const hz = (at: number): number => strongest(part(sound, at, at + 0.6), 140, 260)
    expect(octaves(hz(0.8) / hz(sound.seconds - 1.6))).toBeGreaterThan(0.1)
  })

  it('has a car that is felt as it passes', async () => {
    // Of what comes off a road, about a quarter lies around 100 Hz.
    expect(felt(part(await made('car-pass'), 1.5, 3.5))).toBeGreaterThan(-10)
  })

  it('has an engine that catches, revs and settles', async () => {
    const sound = await made('engine-start')
    const hz = (from: number): number => tone(part(sound, from, from + 0.4))
    expect(hz(1.4)).toBeGreaterThan(1.5 * hz(3.2))
  })

  it.each([
    ['fan', 0],
    ['fan', 1],
    ['server-room', 0],
    ['spaceship-hum', 0],
  ])('has a %s that never changes, as its variation %i', async (id, variation) => {
    expect(swing(await made(id, variation), 0.5)).toBeLessThan(2)
  })

  it('has steam that is air and no tone, gone in two seconds', async () => {
    const sound = await made('steam-hiss')
    expect(band(sound, 1500, RATE / 2) - band(sound, 20, 1500)).toBeGreaterThan(6)
    const all = course(sound, 0.25)
    expect(all[0]).toBeGreaterThan(all[all.length - 1] + 12)
  })

  it('has a train that clatters over a joint every half second or so', async () => {
    const sound = await made('train-pass')
    /** How far what is heard at a joint stands over what is heard between two, in dB. */
    const clatters = Array.from({ length: 10 }, (_, n) => {
      const at = 1.3 + 0.55 * n
      const [joint, rail] = [part(sound, at, at + 0.15), part(sound, at + 0.3, at + 0.5)]
      return decibels(joint.mid) - decibels(rail.mid)
    })
    expect(clatters.reduce((sum, one) => sum + one, 0) / clatters.length).toBeGreaterThan(2)
  })
})
