// Two things that move past each other while they touch. What is measured is
// what a hand changes: how fast, how hard, how coarse, and whether they slide
// or hold on and slip.

import { describe, expect, it } from 'vitest'

import { KINDS } from '../sound'
import {
  apart,
  bright,
  decibels,
  type Heard,
  joins,
  lasting,
  layered,
  levels,
  loudest,
  octaves,
  onsets,
  part,
  rendered,
  rms,
  strongest,
  turnsOf,
} from './sound-support'

/** How far the highest sample of each tenth of a second stands over its level, in dB: 11 for a hiss, more for single bumps. */
function peaky({ mid, rate }: Heard): number {
  const size = Math.round(rate * 0.1)
  let sum = 0
  let count = 0
  for (let at = 0; at + size <= mid.length; at += size) {
    const x = mid.subarray(at, at + size)
    const peak = x.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0)
    if (peak === 0) continue
    sum += 20 * Math.log10(peak / rms(x))
    count += 1
  }
  return sum / count
}

/** How many times a second a sound starts anew, as octaves. */
const often = (sound: Heard): number => octaves(onsets(sound, 2, -60).length / sound.seconds)

/** How far the level moves up and down from one 5 ms to the next, in dB. */
function unsteady(sound: Heard): number {
  const all = levels(sound)
  let sum = 0
  for (let n = 1; n < all.length; n += 1) sum += Math.abs(all[n] - all[n - 1])
  return sum / (all.length - 1)
}

/** Moved for half of the time, and then held still: what is heard after that rings by itself. */
const STOPS = { speed: [0.6, 0.6, 0.6, 0, 0, 0, 0], seconds: 1.4 }

describe('two things that rub', () => {
  turnsOf(KINDS.rubbed.handles, { kind: 'rubbed', seconds: 1.5 }, [
    {
      handle: 'material',
      says: 'metal rings on after it was rubbed, and wood does not',
      from: { ...STOPS, material: 'wood', ring: 0.8, stick: 0 },
      to: { ...STOPS, material: 'metal', ring: 0.8, stick: 0 },
      measure: (sound) => lasting(sound, 40),
      more: [0.15, 1.4],
    },
    {
      handle: 'size',
      says: 'a gate is lower than a pin',
      from: { size: 0.1 },
      to: { size: 0.9 },
      measure: bright,
      more: [-6, -1.5],
    },
    {
      handle: 'speed',
      says: 'a swipe is brighter than a creep',
      from: { speed: 0.1 },
      to: { speed: 0.9 },
      measure: bright,
      more: [0.5, 4],
    },
    {
      handle: 'pressure',
      says: 'what is pressed harder holds longer before it slips',
      from: { size: 0.9, speed: 0.07, stick: 1, pressure: 0.1, seconds: 6 },
      to: { size: 0.9, speed: 0.07, stick: 1, pressure: 1, seconds: 6 },
      measure: often,
      more: [-3, -1],
    },
    {
      handle: 'roughness',
      says: 'a coarse thing is heard bump by bump',
      from: { stick: 0, roughness: 0 },
      to: { stick: 0, roughness: 1 },
      measure: peaky,
      more: [3, 30],
    },
    {
      handle: 'stick',
      says: 'what sticks comes in jerks, and what slides is even',
      from: { size: 0.7, speed: 0.15, stick: 0, roughness: 0.1 },
      to: { size: 0.7, speed: 0.15, stick: 1, roughness: 0.1 },
      measure: unsteady,
      more: [2, 40],
    },
    {
      handle: 'ring',
      says: 'what is free rings on after it was rubbed',
      from: { ...STOPS, material: 'glass', ring: 0, stick: 0 },
      to: { ...STOPS, material: 'glass', ring: 1, stick: 0 },
      measure: (sound) => lasting(sound, 40),
      more: [0.15, 1.4],
    },
  ])

  it('slip more often the faster they are moved', async () => {
    const creak = { kind: 'rubbed', size: 0.8, stick: 1, roughness: 0, seconds: 4 }
    const slow = await layered({ ...creak, speed: 0.08 })
    const fast = await layered({ ...creak, speed: 0.2 })
    expect(often(fast) - often(slow)).toBeGreaterThan(0.8)
  })

  it('are heard where a move takes them, and not where they stand still', async () => {
    const strokes = await layered({ kind: 'rubbed', speed: [0, 0.8, 0, 0.8, 0], seconds: 2 })
    const at = (from: number): number => decibels(part(strokes, from, from + 0.1).mid)
    expect(Math.min(at(0.45), at(1.45))).toBeGreaterThan(at(0.97) + 15)
    const faster = await layered({ kind: 'rubbed', speed: [0.1, 1], stick: 0, seconds: 2 })
    expect(bright(part(faster, 1.5, 2)) - bright(part(faster, 0, 0.5))).toBeGreaterThan(0.6)
  })

  it('squeal on a pitch that fits the thing, and hold on to it though they are moved faster', async () => {
    const squeal = { kind: 'rubbed', material: 'glass', size: 0.3, stick: 1, roughness: 0 }
    const pitch = async (speed: number): Promise<number> => {
      const sound = await layered({ ...squeal, ring: 0.3, speed, seconds: 1 })
      return octaves(strongest(part(sound, 0.4, 0.65), 1200, 6000))
    }
    // A quarter of an octave more of speed: the slips alone would come a third of an octave more often.
    expect(Math.abs((await pitch(0.9)) - (await pitch(0.75)))).toBeLessThan(0.1)
  })

  it('squeal as a hinge does: a tone that is pulled up a little by the speed, and then leaps', async () => {
    const hinge = { kind: 'rubbed', material: 'metal', size: 0.5, stick: 1, roughness: 0.05 }
    const pitch = async (more: object): Promise<number> => {
      const sound = await layered({ ...hinge, seconds: 1, speed: 0.35, ...more })
      return octaves(strongest(part(sound, 0.3, 0.6), 300, 4000))
    }
    const [slow, fast, fastest] = [
      await pitch({}),
      await pitch({ speed: 0.45 }),
      await pitch({ speed: 0.9 }),
    ]
    expect(fast - slow).toBeGreaterThan(0.04)
    expect(fast - slow).toBeLessThan(0.25)
    expect(fastest - fast).toBeGreaterThan(0.5)
    // Pressed harder it holds on for longer, and sings a little lower.
    expect((await pitch({ pressure: 0.7 })) - slow).toBeLessThan(-0.02)
  })

  it('creak, where they are of wood, as slowly as what they are fastened to, and a peg does not', async () => {
    const creak = { kind: 'rubbed', speed: 0.04, stick: 1, roughness: 0.1, seconds: 6 }
    const [board, floor, peg] = await Promise.all(
      [0.5, 0.72, 0.2].map(async (size) => onsets(await layered({ ...creak, size })).length),
    )
    // By itself a board of this size lets go twice as often as the floor: a buzzer, once it is moved.
    expect(board / floor).toBeLessThan(1.5)
    expect(peg / floor).toBeGreaterThan(2)
  })

  it('squeal only while they are moved', async () => {
    const hinge = { kind: 'rubbed', material: 'metal', stick: 1, roughness: 0, ring: 0 }
    const sound = await layered({ ...hinge, speed: [0.4, 0.4, 0, 0, 0, 0, 0], seconds: 3 })
    expect(decibels(part(sound, 1.6, 2.9).mid)).toBeLessThan(
      decibels(part(sound, 0.1, 0.4).mid) - 60,
    )
  })

  it('are moved by a hand, which is never even', async () => {
    const rub = await layered({ kind: 'rubbed', speed: 0.4, stick: 0, roughness: 0, seconds: 6 })
    const quarters = Array.from({ length: 24 }, (_, n) =>
      decibels(part(rub, n / 4, (n + 1) / 4).mid),
    )
    const mean = quarters.reduce((sum, level) => sum + level / 24, 0)
    const strays = Math.sqrt(quarters.reduce((sum, level) => sum + (level - mean) ** 2 / 24, 0))
    expect(strays).toBeGreaterThan(0.35)
    expect(strays).toBeLessThan(3)
  })

  it('never slip twice alike', async () => {
    const creak = { kind: 'rubbed', size: 0.9, stick: 1, speed: 0.1, roughness: 0.2, seconds: 4 }
    const at = onsets(await layered(creak), 2, -60)
    const waits = at.slice(1).map((time, n) => time - at[n])
    const mean = waits.reduce((sum, wait) => sum + wait, 0) / waits.length
    const spread = Math.sqrt(
      waits.reduce((sum, wait) => sum + (wait - mean) ** 2, 0) / waits.length,
    )
    expect(waits.length).toBeGreaterThan(10)
    // As unlike as a hand is: not a clock, and not mere chance either.
    expect(spread / mean).toBeGreaterThan(0.05)
    expect(spread / mean).toBeLessThan(0.8)
  })

  it('are heard to rub though all that rings of them has climbed out of reach', async () => {
    const climbs = { times: 10, every: 0.2, climb: 3, vary: 0 }
    const rub = { kind: 'rubbed', material: 'glass', size: 0.1, stick: 0.5, seconds: 0.1 }
    // The last is more than two octaves over the first, and nothing of that rings lower than 4 kHz.
    const sound = await layered({ ...rub, repeat: climbs })
    expect(sound.mid.every(Number.isFinite)).toBe(true)
    expect(decibels(part(sound, 1.8, 1.9).mid)).toBeGreaterThan(-40)
  })

  it('go round with no seam, whether they slide, stick or squeal', async () => {
    for (const handles of [
      { stick: 0 },
      { stick: 1 },
      { stick: 1, roughness: 0.05, speed: [0.2, 0.9] },
    ]) {
      const rub = { kind: 'rubbed', material: 'metal', ring: 0.9, ...handles }
      joins(await rendered({ loop: true, seconds: 2, layers: { rub } }))
    }
  })

  it('are others in every variation, and as loud', async () => {
    const recipe = { layers: { one: { kind: 'rubbed', stick: 0.5, seconds: 1 } } }
    const [first, again, other] = [
      await rendered(recipe),
      await rendered(recipe),
      await rendered(recipe, { variation: 1 }),
    ]
    expect(apart(first.left, again.left)).toBe(0)
    expect(apart(first.left, other.left)).toBeGreaterThan(0.05)
    expect(Math.abs(loudest(first) - loudest(other))).toBeLessThan(1)
  })
})
