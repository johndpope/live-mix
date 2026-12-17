// Which drum each stroke is, with kits that make it hard to tell.

import { describe, expect, it } from 'vitest'
import { burst, heardIn, kicksAndHats, type Metal, skin, type Tone, tones } from './played-set'

/** A sixteenth of 120 beats a minute. */
const STEP = 0.125
/** Every so many of the sixteenths of two bars. */
const every = (steps: number): number[] => Array.from({ length: 32 / steps }, (_, i) => i * steps)

/** One drum of a kit: the sixteenths it is struck on, and what it sounds of. */
interface Part {
  /** None for what is heard of the drum beside it. */
  readonly name?: string
  readonly at: readonly number[]
  readonly skin?: (atSec: number) => Tone
  readonly noise?: readonly [level: number, dies: number]
  readonly metal?: (atSec: number) => Metal
}

/** A drum with a skin, and the noise that its stick or its wires bring with it. */
const skinned = (
  name: string,
  at: readonly number[],
  [hz, level, dies]: readonly [hz: number, level: number, dies: number],
  noise?: readonly [level: number, dies: number],
): Part => ({ name, at, skin: (atSec) => skin(atSec, hz, level, dies), ...(noise && { noise }) })

/** Hats, each of which is shut after so many sixteenths. */
const hats = (
  name: string,
  at: readonly number[],
  level: number,
  dies: number,
  until = 2,
): Part => ({
  name,
  at,
  metal: (atSec) => ({ atSec, level, dies, shutSec: atSec + until * STEP }),
})

/** Two bars of a kit. */
function loopOf(kit: readonly Part[]): Float32Array {
  const each = <T>(make: (part: Part) => ((atSec: number) => T) | undefined): T[] =>
    kit.flatMap((part) => {
      const one = make(part)
      return one ? part.at.map((at) => one(at * STEP)) : []
    })
  const loop = kicksAndHats(
    4,
    [],
    each(({ metal }) => metal),
  )
  const skins = tones(
    4,
    each((part) => part.skin),
  )
  skins.forEach((value, i) => (loop[i] += value))
  kit.forEach(({ at, noise }, i) => {
    if (noise) for (const step of at) burst(loop, step * STEP, ...noise, 40 * i + step)
  })
  return loop
}

const heardOf = (kit: readonly Part[]) =>
  heardIn([loopOf(kit)], { bpm: 120, beats: 8, beatsPerBar: 4 }).strokes

/** On which sixteenths each drum is, with the drums in the order they are first heard. */
function placesOf(all: readonly Pick<Part, 'name' | 'at'>[]): Record<string, number[]> {
  const places: Record<string, number[]> = {}
  for (const { name, at } of all) if (name) places[name] = [...(places[name] ?? []), ...at]
  for (const its of Object.values(places)) its.sort((a, b) => a - b)
  return places
}

const backbeats = [4, 12, 20, 28]
const beats = [0, 8, 16, 24]
const offbeats = [2, 10, 18, 26]

describe('the drums of a loop', () => {
  const kits: Record<string, readonly Part[]> = {
    'a tom struck once': [
      skinned('kick', [0, 16], [69, 2.9, 0.07], [0.4, 0.01]),
      skinned('snare', [8, 24], [233, 1.5, 0.05], [0.45, 0.06]),
      skinned('tom', [30], [108, 2.5, 0.18], [0.05, 0.01]),
      hats('hat', every(2).slice(0, 15), 0.06, 0.025),
    ],
    'snares as bright as hats, and no hats': [
      skinned('kick', beats, [55, 3.1, 0.06]),
      skinned('snare', backbeats, [213, 2.2, 0.09], [0.48, 0.05]),
    ],
    'two snares, of which one goes deeper than the other, and no hats': [
      skinned('snare', [0, 3, 4, 8, 11, 12, 16, 19, 20, 24, 27, 28], [200, 2.2, 0.05], [0.3, 0.06]),
      skinned('snare', [6, 14, 22, 30], [150, 2.5, 0.06], [0.3, 0.06]),
    ],
    'kicks that each have a snare on them, and no hats': [
      skinned(
        'snare',
        [0, 3, 4, 6, 8, 11, 12, 14, 16, 19, 20, 22, 24, 28],
        [190, 2, 0.05],
        [0.2, 0.06],
      ),
      skinned('kick', beats, [60, 3, 0.08]),
      { at: beats, skin: (atSec) => skin(atSec, 500, 0.5, 0.05) },
    ],
    'kicks on every beat, of which every second one is softer and has a snare on it': [
      skinned('kick', beats, [60, 3, 0.08]),
      skinned('kick', backbeats, [60, 2.2, 0.08]),
      skinned('snare', backbeats, [190, 3, 0.05], [0.35, 0.06]),
      hats(
        'hat',
        every(4).map((at) => at + 2),
        0.06,
        0.025,
      ),
    ],
    'snares that go nearly as low as the kicks and are louder than they are': [
      skinned('kick', beats, [60, 1, 0.08]),
      skinned('snare', backbeats, [130, 2.5, 0.06], [0.5, 0.06]),
      hats('hat', every(2), 0.06, 0.025),
    ],
    'snares with a thump in them that is a third as loud as the kicks': [
      skinned('kick', beats, [60, 3, 0.08]),
      skinned('snare', backbeats, [190, 1.5, 0.05], [0.5, 0.06]),
      { at: backbeats, skin: (atSec) => skin(atSec, 60, 1, 0.08) },
      hats('hat', every(2), 0.06, 0.025),
    ],
    'kicks with a stick nearly as loud as their skin, beside snares and hats': [
      skinned('kick', beats, [60, 3, 0.1], [0.9, 0.008]),
      skinned('snare', backbeats, [190, 1.5, 0.05], [0.5, 0.06]),
      hats('hat', every(2), 0.06, 0.025),
    ],
    'kicks that knock, beside snares and hats': [
      skinned('kick', beats, [60, 3, 0.08]),
      { at: beats, skin: (atSec) => skin(atSec, 1200, 2, 0.02) },
      skinned('snare', backbeats, [190, 1.5, 0.05], [0.5, 0.06]),
      hats('hat', every(2), 0.06, 0.025),
    ],
    'kicks under hats that are louder on them than between them, and no snares': [
      skinned('kick', beats, [60, 3, 0.08], [0.3, 0.008]),
      hats('hat', every(4), 0.2, 0.03),
      hats(
        'hat',
        every(4).map((at) => at + 2),
        0.06,
        0.03,
      ),
    ],
    'the same under dull hats': [
      skinned('kick', beats, [60, 3, 0.08], [0.3, 0.008]),
      { name: 'hat', at: every(4), noise: [0.9, 0.045] },
      { name: 'hat', at: every(4).map((at) => at + 2), noise: [0.4, 0.045] },
    ],
    'kicks of which each has a hat on it, and no snares': [
      skinned('kick', [0, 3, 8, 10, 16, 19, 24, 26], [50, 2.5, 0.14], [0.05, 0.003]),
      hats(
        'hat',
        every(1).filter((at) => at % 8 !== 2),
        0.2,
        0.04,
      ),
      hats('open hat', offbeats, 0.2, 0.1, 1),
    ],
    'kicks of which every second one has a hat on it, and none between them': [
      skinned('kick', every(4), [60, 3, 0.08]),
      hats('hat', backbeats, 0.06, 0.015),
    ],
    'the same with a hat that is as loud as they are': [
      skinned('kick', every(4), [60, 3, 0.08]),
      hats('hat', backbeats, 0.5, 0.04),
    ],
    'the same with a hat that goes down to where a snare rattles': [
      skinned('kick', every(4), [60, 3, 0.08]),
      { ...hats('hat', backbeats, 0.2, 0.04), noise: [0.3, 0.04] },
    ],
    'the same with a hat on every one': [
      skinned('kick', every(4), [60, 3, 0.08]),
      hats('hat', every(4), 0.2, 0.04),
    ],
    'deep snares, and nothing else': [skinned('snare', every(4), [130, 3, 0.06], [0.3, 0.06])],
    'the same with a brighter rattle': [
      { ...hats('snare', every(4), 0.1, 0.06), skin: (atSec) => skin(atSec, 130, 3, 0.06) },
      { at: every(4), noise: [0.6, 0.06] },
    ],
    'kicks and snares, of which the kicks have a stick that is half as loud as the rattle': [
      skinned('kick', [0, 6, 8, 16, 22, 24], [65, 2.7, 0.1], [0.2, 0.003]),
      skinned('snare', [4, 7, 12, 20, 23, 28], [220, 2.1, 0.08], [0.43, 0.06]),
    ],
    'the same with a short hat on each sixteenth': [
      skinned('kick', beats, [48, 2.7, 0.1], [0.4, 0.006]),
      skinned('snare', [4, 7, 12, 20, 23, 28], [171, 1.2, 0.08], [0.53, 0.04]),
      hats('hat', every(1), 0.3, 0.015),
    ],
    'a kick between two others, and a tom after them': [
      skinned('kick', [0, 10, 16, 26], [49, 2.1, 0.14]),
      skinned('snare', [8, 24], [207, 1.9, 0.05], [0.2, 0.09]),
      skinned('tom', [30], [91, 2.5, 0.2], [0.05, 0.01]),
      hats('hat', every(4), 0.1, 0.025),
    ],
    'kicks of which the first is far deeper than the others': [
      skinned('kick', [0], [30, 3.5, 0.11], [0.2, 0.003]),
      skinned('kick', [3, 8, 10, 16, 19, 24, 26], [88, 3.5, 0.11], [0.2, 0.003]),
      skinned('snare', backbeats, [168, 1.2, 0.08], [0.31, 0.05]),
      hats('hat', every(2), 0.2, 0.04),
    ],
    'hats beside the snares that do not go on through them': [
      skinned('kick', beats, [60, 3, 0.08]),
      skinned('snare', backbeats, [190, 1.5, 0.05], [0.5, 0.06]),
      hats('hat', [3, 6, 11, 14, 19, 22, 27, 30], 0.06, 0.025),
    ],
    'hats that stop where the second bar begins, on a snare': [
      skinned('kick', [0, 8, 20, 28], [60, 3, 0.08]),
      skinned('snare', [16, 24], [190, 1.5, 0.05], [0.5, 0.06]),
      hats('hat', every(2).slice(0, 8), 0.06, 0.025),
    ],
    'hats a second apart, and a snare where one might be': [
      skinned('kick', backbeats, [60, 3, 0.08]),
      skinned('snare', [16], [190, 1.5, 0.05], [0.5, 0.06]),
      hats('hat', [0, 8, 24], 0.06, 0.025),
    ],
    'short hats, every second one of them shorter still': [
      skinned('kick', beats, [66, 3.2, 0.08]),
      hats('hat', every(4), 0.2, 0.04),
      hats(
        'hat',
        every(4).map((at) => at + 2),
        0.2,
        0.008,
      ),
    ],
    'hats that ring on a little, every second one a little less': [
      skinned('kick', beats, [66, 3.2, 0.08]),
      hats('hat', every(4), 0.2, 0.085),
      hats(
        'hat',
        every(4).map((at) => at + 2),
        0.2,
        0.06,
      ),
    ],
  }
  for (const [name, kit] of Object.entries(kits)) {
    it(`are told of ${name}`, () => {
      const heard = heardOf(kit).flatMap(({ atSec, drums }) =>
        drums.map((drum) => ({ name: drum, at: [Math.round(atSec / STEP)] })),
      )
      expect(placesOf(heard)).toEqual(placesOf(kit))
    })
  }
})

describe('a hat under a snare', () => {
  it('is as loud as the hats are, whatever the snare rattles over it', () => {
    const strokes = heardOf([
      skinned('kick', beats, [60, 3, 0.08]),
      skinned('snare', backbeats, [190, 1.5, 0.05], [0.5, 0.06]),
      hats('hat', every(2), 0.06, 0.025),
    ])
    const under = strokes.filter(({ drums }) => drums.includes('snare'))
    expect(under).toHaveLength(4)
    const levelsOf = (its: typeof strokes): number[] =>
      its.map(({ drums, drumsDb }) => drumsDb[drums.indexOf('hat')])
    const others = levelsOf(strokes.filter(({ drums }) => !drums.includes('snare')))
    for (const level of levelsOf(under)) {
      expect(level).toBeGreaterThanOrEqual(Math.min(...others))
      expect(level).toBeLessThanOrEqual(Math.max(...others))
    }
  })
})

describe('a kick under a crash', () => {
  it('is told as well, though the crash is louder than it nearly everywhere', () => {
    const strokes = heardOf([
      skinned('kick', beats, [60, 1.5, 0.08]),
      { ...hats('cymbal', [0, 16], 0.6, 0.6, 32), noise: [1, 0.6] },
      skinned('snare', backbeats, [190, 1.5, 0.05], [0.5, 0.06]),
    ])
    const onBeats = strokes.filter(({ atSec }) => beats.includes(Math.round(atSec / STEP)))
    const crash = ['kick', 'cymbal']
    expect(onBeats.map(({ drums }) => drums)).toEqual([crash, ['kick'], crash, ['kick']])
  })
})

describe('a snare on a kick', () => {
  it('is named after it, whichever of the two is easier to tell', () => {
    const strokes = heardOf([
      skinned('kick', every(4), [60, 3, 0.08]),
      skinned('snare', backbeats, [190, 3, 0.05], [0.35, 0.06]),
    ])
    const both = ['kick', 'snare']
    expect(strokes.map(({ drums }) => drums)).toEqual([
      ['kick'],
      both,
      ['kick'],
      both,
      ['kick'],
      both,
      ['kick'],
      both,
    ])
  })

  it('is less sure than a snare by itself', () => {
    const strokes = heardOf([
      skinned('kick', beats, [60, 3, 0.08]),
      skinned('kick', [12, 28], [60, 3, 0.08]),
      skinned('snare', backbeats, [190, 1.5, 0.05], [0.5, 0.06]),
      hats('hat', every(2), 0.06, 0.025),
    ])
    const snares = strokes.filter(({ drums }) => drums.includes('snare'))
    expect(snares.map(({ drums }) => drums.includes('kick'))).toEqual([false, true, false, true])
    const [alone, onKick] = snares.map(({ sure }) => sure)
    expect(alone).toBeGreaterThan(0.95)
    expect(onKick).toBeLessThan(0.93)
  })
})
