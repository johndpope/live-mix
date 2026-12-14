// The starting recipes of interfaces and games. Each is held to what every
// recipe has to keep, and to what its own line says where that can be measured.

import { describe, expect, it } from 'vitest'

import { recipeNamed, RECIPES } from '../sound'
import { bankOf, loudest, made, octaves, onsets, part, strongest } from './sound-support'

describe('the starting recipes of interfaces and games', () => {
  bankOf(
    RECIPES.filter(({ family }) => family === 'interface'),
    8,
    [
      ...['ui-error', 'level-up', 'pause', 'countdown-beep', 'alarm-beep', 'phone-ring'],
      ...['timer-done', 'sonar-ping'],
    ],
  )

  it('has what an app or a game asks for first', () => {
    const asked = [
      ...['ui-click', 'ui-tick', 'ui-confirm', 'ui-cancel', 'ui-error', 'ui-open', 'ui-close'],
      ...['ui-hover', 'notification', 'message-sent', 'typing-key', 'coin', 'power-up'],
      ...['power-down', 'level-up', 'game-over', 'countdown-beep', 'alarm-beep', 'laser'],
      ...['jump', 'pickup', 'pause'],
    ]
    for (const id of asked) expect(recipeNamed(id)?.family, id).toBe('interface')
  })

  // By how many octaves its tone moves from one stretch to another, in seconds.
  it.each([
    { id: 'ui-confirm', from: [0.02, 0.09], to: [0.12, 0.3], least: 0.3, most: 0.5 },
    { id: 'ui-cancel', from: [0.02, 0.09], to: [0.12, 0.3], least: -0.7, most: -0.5 },
    { id: 'power-up', from: [0.02, 0.12], to: [0.78, 0.88], least: 2, most: 3 },
    { id: 'power-down', from: [0.02, 0.12], to: [1, 1.15], least: -4, most: -2.5 },
    { id: 'laser', from: [0.03, 0.06], to: [0.22, 0.27], least: -3, most: -1.8 },
    { id: 'jump', from: [0.05, 0.08], to: [0.16, 0.19], least: 0.8, most: 2 },
    { id: 'pause', from: [0.01, 0.07], to: [0.14, 0.2], least: -0.45, most: -0.38 },
  ])('$id moves from $from to $to by $least to $most octaves', async ({ id, from, to, ...by }) => {
    const sound = await made(id)
    const stretches = [part(sound, from[0], from[1]), part(sound, to[0], to[1])]
    // The note that came last is the strongest, over those that still ring.
    const [before, after] = stretches.map((one) => strongest(one))
    const moved = octaves(after) - octaves(before)
    expect(moved, `from ${before} Hz to ${after} Hz`).toBeGreaterThan(by.least)
    expect(moved, `from ${before} Hz to ${after} Hz`).toBeLessThan(by.most)
  })

  it('counts down once a second and goes an octave higher, whichever of them it is', async () => {
    for (const variation of [0, 4]) {
      const sound = await made('countdown-beep', variation)
      const at = onsets(sound, 20)
      expect(at.length).toBe(4)
      at.forEach((time, n) => expect(time).toBeCloseTo(n, 1))
      const [wait, go] = [part(sound, 2.02, 2.12), part(sound, 3.02, 3.4)].map((one) =>
        strongest(one),
      )
      expect(go / wait).toBeCloseTo(2, 1)
    }
  })

  it('types six keys that differ and are as loud as each other', async () => {
    const keys = await Promise.all([0, 1, 2, 3, 4, 5].map((n) => made('typing-key', n)))
    const loud = keys.map(loudest)
    expect(Math.max(...loud) - Math.min(...loud)).toBeLessThan(1)
    expect(new Set(keys.map(({ mid }) => mid.slice(0, 2000).join())).size).toBe(6)
  })
})
