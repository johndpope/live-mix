// What was read as a note in a take and is a noise: by how much of it is that
// note at all, and by how far it lies from all that was played there. No note
// that somebody played may be taken for one, however low, soft or short it is.

import { describe, expect, it, vi } from 'vitest'

import { dullNoise, laid, noise, RATE, shaped, thump } from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { type Place } from '../../hear/places'
import { strokesIn } from '../strokes'
import { farUnder, isBareIn, noiseIn, type Played } from '../strays'
import { pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

const A3 = 57

/** A place in a sound with lines at some multiples of 220 Hz, and so much of its power in no line. */
const place = (lines: Readonly<Record<number, number>>, inPeaks = 1): Place => ({
  ...{ power: 1, inPeaks, repeats: new Float64Array(0) },
  peaks: Object.entries(lines).map(([ratio, power]) => ({ hz: 220 * Number(ratio), power })),
})

describe('how much of a sound is the note that was read in it', () => {
  it('tells it for a noise where all that is no line is louder than that', () => {
    // A fifth of it is a line, and all of that line is the note: four fifths are noise.
    expect(noiseIn([place({ 1: 1 }, 0.2)], A3)).toEqual({ share: 0.2 })
    // As loud as each other they can be in a string that is plucked far up.
    expect(noiseIn([place({ 1: 1 }, 0.45)], A3)).toBeUndefined()
    // It is told over all of its places, each as loud as it is.
    const loud = { ...place({ 1: 1 }), power: 9 }
    expect(noiseIn([place({ 1: 1 }, 0), loud], A3)).toBeUndefined()
  })

  it('speaks against no note that something else is louder in, as the body of a bass is', () => {
    expect(noiseIn([place({ 1: 0.1, 1.31: 0.9 }, 0.95)], A3)).toBeUndefined()
    expect(noiseIn([place({ 1.31: 1 }, 0.95)], A3)).toEqual({ share: 0 })
  })
})

describe('a note that nothing is heard of but its lowest partial', () => {
  it('has fewer than two of those over it in half of its places', () => {
    expect(isBareIn([place({ 1: 1, 2: 1e-3 })], A3)).toBe(true)
    expect(isBareIn([place({ 1: 1, 2: 1e-3, 3: 1e-3 })], A3)).toBe(false)
    // One that is 50 dB down is not heard, and one that lies between two is no partial.
    expect(isBareIn([place({ 1: 1, 2: 1e-3, 3: 1e-5, 4.4: 1e-2 })], A3)).toBe(true)
    const row = place({ 1: 1, 2: 1e-3, 3: 1e-3 })
    expect(isBareIn([row, place({ 1: 1 })], A3)).toBe(false)
    expect(isBareIn([row, place({ 1: 1 }), place({ 1: 1 })], A3)).toBe(true)
  })
})

describe('what lies far under all else in a take', () => {
  const played = (key: number, loudestDb: number, over: Partial<Played> = {}): Played => ({
    ...{ key, stroke: { loudestDb, ringsSec: 2 }, isSure: true, isBare: false, ...over },
  })
  const HIGH = [played(67, -14), played(72, -12), played(76, -13)]
  const isOut = (...low: Played[]): number[] =>
    [...farUnder([...low, ...HIGH]).keys()].map(({ key }) => key)
  const soon = (loudestDb: number) => ({ stroke: { loudestDb, ringsSec: 0.4 }, isBare: true })

  it('is a noise where it is far softer and nobody would hear a note in it by itself', () => {
    const hum = played(31, -33, { isSure: false })
    expect([...farUnder([...HIGH, hum])]).toEqual([[hum, { under: 36, softer: 20 }]])
  })

  it('is a noise where it is one bare tone that is over soon, or is hardly there', () => {
    expect(isOut(played(31, -30, soon(-30)))).toEqual([31])
    expect(isOut(played(31, -40, { isBare: true }))).toEqual([31])
  })

  it.each([
    ['as loud as the others', played(31, -14, { ...soon(-14), isSure: false })],
    ['10 dB under them', played(31, -23, { ...soon(-23), isSure: false })],
    ['soft and held', played(31, -30, { isBare: true })],
    ['soft and short, with its overtones', played(31, -30, { ...soon(-30), isBare: false })],
    ['hardly there, with its overtones', played(31, -45)],
    ['no octave under them', played(56, -33, { ...soon(-33), isSure: false })],
  ])('is a note where it is %s', (_, low) => {
    expect(isOut(low)).toEqual([])
  })

  it('is a noise where it is one bare tone among notes that somebody holds, however long it is heard', () => {
    const steps = [played(31, -26, { isBare: true }), played(33, -31, { isBare: true })]
    expect([...farUnder([...steps, ...HIGH], true).keys()]).toEqual(steps)
    expect(farUnder([played(31, -26), ...HIGH], true).size).toBe(0)
  })

  it('is a note where another lies there that is one', () => {
    const noises = [played(31, -30, soon(-30)), played(38, -33, soon(-33))]
    expect(isOut(...noises)).toEqual([31, 38])
    expect(isOut(...noises, played(36, -16))).toEqual([])
  })

  it('is nothing that anybody can tell with fewer than three others', () => {
    expect(farUnder([played(31, -40, soon(-40)), ...HIGH.slice(1)]).size).toBe(0)
  })
})

describe('a take', () => {
  const KEYS = [67, 72, 69, 76]
  const LAST = 4.3
  /** Four notes, one every second, in a room, and what comes after them. */
  const found = (
    seconds: number,
    after: readonly (readonly [atSec: number, sound: Float32Array, gain?: number])[],
  ) => {
    const audio = laid(seconds, [
      [0, noise(seconds, 0.0004, 4)],
      ...KEYS.map((key, i) => [0.2 + i, pluck({ key, db: -4, rings: 4 }, 0.95)] as const),
      ...after,
    ])
    return strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE)).strokes
  }

  it('that somebody walks away from has no key for the step', () => {
    const step = laid(0.7, [
      [0, thump(77, 55, 0.7)],
      [0, shaped(dullNoise(0.7, 0.9, 0.2, 9), (sec) => Math.exp(-sec / 0.05))],
    ])
    const strokes = found(5.1, [[LAST, step, 0.05]])
    expect(strokes.map(({ kept, left }) => kept?.key ?? left)).toEqual([...KEYS, 'noise'])
    const { stray } = strokes[4]
    expect(stray).toMatchObject({ key: 33, sign: { under: 67 - 33 } })
    expect((stray?.from ?? 0) / RATE).toBeCloseTo(LAST, 1)
  })

  it('keeps a low note that is played softly, whether it is short or rings on', () => {
    const strokes = found(7, [
      [LAST, pluck({ key: 40, db: -20, rings: 1 }, 0.9)],
      [LAST + 1, pluck({ key: 36, db: -22, rings: 5 }, 1.6)],
    ])
    expect(strokes.map(({ kept, left }) => kept?.key ?? left)).toEqual([...KEYS, 40, 36])
  })
})
