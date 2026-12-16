// Many small things that happen by themselves. What is measured is what tells
// them apart from a machine and from each other: how many there are, how they
// are gathered, how unlike each other they are, and what of them rings.

import { describe, expect, it } from 'vitest'

import { KINDS } from '../sound'
import { SMALL_MATERIALS } from '../sound/kinds/scattered'
import {
  apart,
  band,
  bright,
  decibels,
  type Heard,
  joins,
  layered,
  levels,
  loudest,
  octaves,
  onsets,
  part,
  RATE,
  rendered,
  turnsOf,
} from './sound-support'

/** How much of a sound lies under a frequency, in dB of the whole. */
const under =
  (hz: number) =>
  (sound: Heard): number =>
    band(sound, 20, hz) - band(sound, 20, RATE / 2)

/** The share of its time in which a sound is within so many dB of its loudest: one that rings is seldom quiet. */
const filled =
  (db: number) =>
  (sound: Heard): number => {
    const all = levels(sound)
    const top = all.reduce((most, level) => Math.max(most, level), -Infinity)
    return all.filter((level) => level > top - db).length / all.length
  }

/** How far single snaps stand out of a twentieth of a second: 3 is an even hiss, and 20 is one snap and then another. */
function snappy({ left: x }: Heard): number {
  const long = RATE / 20
  const all: number[] = []
  for (let from = 0; from + long <= x.length; from += long) {
    const squares = [...x.subarray(from, from + long)].map((y) => y * y)
    const power = squares.reduce((sum, y) => sum + y, 0)
    const spread = squares.reduce((sum, y) => sum + y * y, 0)
    if (power > 0) all.push((long * spread) / power ** 2)
  }
  return all.sort((a, b) => a - b)[Math.floor(all.length / 2)]
}

/** The share of all quarters of a second in which nothing happens. */
function idle(sound: Heard): number {
  const busy = new Set(onsets(sound, 5, -60).map((at) => Math.floor(at / 0.25)))
  return 1 - busy.size / (sound.seconds / 0.25)
}

describe('many small things', () => {
  turnsOf(KINDS.scattered.handles, { kind: 'scattered', seconds: 3 }, [
    {
      handle: 'material',
      says: 'metal rings on between the hits, and stone does not',
      from: { material: 'stone', density: 0.25 },
      to: { material: 'metal', density: 0.25 },
      measure: filled(40),
      more: [0.15, 1],
    },
    {
      handle: 'size',
      says: 'what is the size of a fist is lower than what is the size of a pea',
      from: { size: 0.1 },
      to: { size: 0.9 },
      measure: bright,
      more: [-5, -1],
    },
    {
      handle: 'density',
      says: 'one now and then becomes many in a second',
      from: { density: 0.1 },
      to: { density: 0.4 },
      measure: (sound) => octaves(onsets(sound, 5, -60).length),
      more: [1.5, 6],
    },
    {
      handle: 'on',
      says: 'what they land on is heard under them',
      from: { material: 'metal', size: 0.2, hardness: 0.8, on: 'nothing' },
      to: { material: 'metal', size: 0.2, hardness: 0.8, on: 'wood' },
      measure: under(1000),
      more: [10, 80],
    },
    {
      handle: 'hardness',
      says: 'a hard landing is brighter than a soft one',
      from: { hardness: 0.1 },
      to: { hardness: 0.95 },
      measure: bright,
      more: [0.4, 4],
    },
    {
      handle: 'ring',
      says: 'what is free to ring is quiet less often than what is held',
      from: { material: 'glass', density: 0.25, ring: 0 },
      to: { material: 'glass', density: 0.25, ring: 1 },
      measure: filled(40),
      more: [0.3, 1],
    },
    {
      handle: 'clumps',
      says: 'they come in bunches with gaps between',
      from: { density: 0.2, clumps: 0, seconds: 15 },
      to: { density: 0.2, clumps: 1, seconds: 15 },
      measure: idle,
      more: [0.12, 0.6],
    },
  ])

  it('can be made of each of the materials, and land on each of them', async () => {
    const loud = (sound: Heard): number => decibels(sound.mid)
    const nowhere = await layered({ kind: 'scattered', seconds: 0.5 })
    for (const material of SMALL_MATERIALS) {
      const alone = await layered({ kind: 'scattered', material, seconds: 0.5 })
      expect(loud(alone), material).toBeGreaterThan(-60)
      const landing = await layered({ kind: 'scattered', on: material, seconds: 0.5 })
      expect(loud(landing), material).toBeGreaterThan(-60)
      expect(apart(landing.mid, nowhere.mid), material).toBeGreaterThan(0.001)
    }
  })

  it('are nearly all small, and a large one is seldom', async () => {
    for (const material of ['embers', 'stone']) {
      const sound = await layered({ kind: 'scattered', material, density: 0.4, seconds: 10 })
      const all = levels(sound)
      const peaks = onsets(sound, 5, -60)
        .map((at) => Math.max(...all.slice(Math.round(at / 0.005), Math.round(at / 0.005) + 3)))
        .sort((a, b) => b - a)
      expect(peaks.length, material).toBeGreaterThan(40)
      // Half of them are at least 10 dB under the largest.
      expect(peaks[0] - peaks[Math.floor(peaks.length / 2)], material).toBeGreaterThan(10)
    }
  })

  it('bounce where hard ones land on something hard', async () => {
    // How many waits are shorter than a bounce takes, among events that otherwise come at any time.
    const short = async (on: string): Promise<number> => {
      const layer = { kind: 'scattered', material: 'stone', size: 0.9, on, density: 0.15 }
      const hard = { ...layer, clumps: 0, hardness: 0.9, seconds: 20 }
      // A low rate serves where only their times are read, and is three times as quick.
      const at = onsets(await layered(hard, { sampleRate: 8000 }), 4, -60)
      const waits = at.slice(1).map((time, n) => time - at[n])
      return waits.filter((wait) => wait < 0.15).length / waits.length
    }
    expect(await short('stone')).toBeGreaterThan((await short('nothing')) + 0.2)
  })

  it('grow more while their density rises', async () => {
    const layer = { kind: 'scattered', material: 'embers', density: [0, 0.4], clumps: 0 }
    const sound = await layered({ ...layer, seconds: 16 })
    const count = (from: number, to: number): number => onsets(part(sound, from, to), 5, -60).length
    expect(count(8, 16)).toBeGreaterThan(2 * count(0, 8))
  })

  it('crackle where paper is handled, and hiss as one where it is torn', async () => {
    const sheet = { kind: 'scattered', material: 'paper', clumps: 0.2, seconds: 2 }
    expect(snappy(await layered({ ...sheet, density: 0.7 }))).toBeGreaterThan(20)
    expect(snappy(await layered({ ...sheet, density: [0.8, 1] }))).toBeLessThan(8)
  })

  it('snap where they are stiff, and slide where they are limp', async () => {
    const cloth = { kind: 'scattered', material: 'cloth', density: 0.5, seconds: 2 }
    const limp = snappy(await layered({ ...cloth, hardness: 0.1 }))
    expect(snappy(await layered({ ...cloth, hardness: 0.95 }))).toBeGreaterThan(2 * limp)
  })

  it('begin with the first of them where the sound ends', async () => {
    const sound = await layered({ kind: 'scattered', density: 0, seconds: 3, ring: 0.5 })
    expect(decibels(sound.mid.subarray(0, 0.01 * RATE))).toBeGreaterThan(-50)
  })

  it('go round with no seam', async () => {
    for (const material of ['stone', 'metal', 'paper', 'cloth', 'leaves', 'water', 'embers']) {
      const on = material === 'metal' ? 'wood' : 'nothing'
      const rain = { kind: 'scattered', material, on, density: 0.8 }
      joins(await rendered({ loop: true, seconds: 2, layers: { rain } }))
    }
  })

  it('are others in every variation, and as loud', async () => {
    const recipe = { layers: { one: { kind: 'scattered', material: 'leaves', seconds: 1 } } }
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
