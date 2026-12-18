// How loud a soft and a hard stroke are on the keys of an instrument. Each
// recording here is as loud as its name says, so what a stroke comes to is a
// matter of adding up.

import { describe, expect, it } from 'vitest'

import { levelled, recordedRange } from '../strength'
import { type HeardSound, type InstrumentZone } from '../types'
import { madeHeard } from './made-sounds'

/** A recording that is so many dB loud at its loudest, for the keys around C4 unless told otherwise. */
const zone = (loudestDb: number, over: Partial<InstrumentZone> = {}): InstrumentZone => ({
  ...{ sound: `${loudestDb}`, rootNote: 60, lowNote: 58, highNote: 62 },
  ...over,
})
const heardIn = (sound: string): HeardSound => madeHeard({ loudestDb: Number(sound) })

const SOFT = { highVelocity: 70 }
const HARD = { lowVelocity: 71 }
/** One of so many takes that come in turn. */
const take = (group: number, position: number, of: number): Partial<InstrumentZone> => ({
  turn: { group, position, of },
})
const on = (rootNote: number): Partial<InstrumentZone> => ({
  ...{ rootNote, lowNote: rootNote, highNote: rootNote },
})

describe('how far recordings go from pp to ff', () => {
  const range = (...zones: InstrumentZone[]): number => recordedRange(zones, heardIn)

  it('is from what the one stroke plays to what the other does, with the gains of the file', () => {
    expect(range(zone(-30, SOFT), zone(-12, HARD))).toBeCloseTo(18, 6)
    expect(range(zone(-30, { ...SOFT, gainDb: 5 }), zone(-12, HARD))).toBeCloseTo(13, 6)
    // One that has fewer keys of its own is held against what else they play.
    expect(range(zone(-30, { ...SOFT, ...on(61) }), zone(-12, HARD))).toBeCloseTo(18, 6)
  })

  it('is nothing where both play the same, and where nothing is known', () => {
    expect(range(zone(-30))).toBe(0)
    expect(range()).toBe(0)
    const unheard = [zone(-30, SOFT), zone(-12, HARD)]
    expect(recordedRange(unheard, () => undefined)).toBe(0)
  })

  it('is of all that sounds at once', () => {
    // Two that are as loud as each other are 3 dB louder than one.
    const near = [zone(-30, SOFT), zone(-12, HARD)]
    expect(range(...near, zone(-12.0001, HARD))).toBeCloseTo(18 + 10 * Math.log10(2), 2)
  })

  it('is what most of the keys have, of those that have something for either stroke', () => {
    const keys = [10, 12, 30].flatMap((apart, i) => [
      zone(-10 - apart, { ...SOFT, ...on(50 + i) }),
      zone(-10, { ...HARD, ...on(50 + i) }),
    ])
    expect(range(...keys)).toBeCloseTo(12, 6)
    const alone = [70, 71, 72, 73, 74, 75, 76].map((key) => zone(-10, { ...HARD, ...on(key) }))
    expect(range(...keys, ...alone)).toBeCloseTo(12, 6)
  })

  it('is of one of the takes that come in turn', () => {
    const soft = [1, 2, 3].map((position) => zone(-30, { ...SOFT, ...take(1, position, 3) }))
    const hard = [1, 2].map((position) => zone(-12, { ...HARD, ...take(2, position, 2) }))
    expect(range(...soft, zone(-12, HARD))).toBeCloseTo(18, 6)
    expect(range(zone(-30, SOFT), ...hard)).toBeCloseTo(18, 6)
    expect(range(...soft, ...hard)).toBeCloseTo(18, 6)
  })
})

describe('an instrument of thousands of takes', () => {
  it('is levelled in a moment, and its range is told', () => {
    const takes = Array.from({ length: 40_000 }, (_, i) =>
      i % 2 === 0
        ? zone(-30, { ...SOFT, ...take(1, i / 2, 20_000) })
        : zone(-12, { ...HARD, ...take(2, (i - 1) / 2, 20_000) }),
    )
    expect(recordedRange(takes, heardIn)).toBeCloseTo(18, 6)
    const levels = levelled(takes, heardIn).map(({ gainDb = 0 }) => gainDb)
    expect(new Set(levels)).toEqual(new Set([18, 0]))
  })
})

describe('recordings that are levelled', () => {
  const gains = (...zones: InstrumentZone[]): number[] =>
    levelled(zones, heardIn).map(({ gainDb = 0 }) => gainDb)

  it('are as loud for a soft stroke as for the hardest', () => {
    expect(gains(zone(-30, SOFT), zone(-12, HARD))).toEqual([18, 0])
    expect(gains(zone(-30, { ...SOFT, gainDb: 4 }), zone(-12, { ...HARD, gainDb: -3 }))).toEqual([
      15, -3,
    ])
    // A soft one that is louder is turned down.
    expect(gains(zone(-8, SOFT), zone(-12, HARD))).toEqual([-4, 0])
  })

  it('are as loud beside each other as they were, where several sound at once or by key', () => {
    // Both of the soft ones are as much louder then as the two of them are softer than the hard one.
    const [near, far, hard] = gains(zone(-20, SOFT), zone(-32, SOFT), zone(0, HARD))
    expect(near).toBe(far)
    expect(near).toBeCloseTo(-10 * Math.log10(10 ** -2 + 10 ** -3.2), 2)
    expect(hard).toBe(0)
    expect(gains(zone(-20, on(50)), zone(-12, on(51)))).toEqual([0, 0])
  })

  it('stay as they are where the hardest stroke plays nothing', () => {
    const zones = [
      zone(-30, { highVelocity: 40 }),
      zone(-20, { lowVelocity: 41, highVelocity: 90 }),
    ]
    expect(levelled(zones, heardIn)).toEqual(zones)
  })

  it('are held against one of the takes that come in turn', () => {
    const soft = [1, 2, 3].map((position) => zone(-30, { ...SOFT, ...take(1, position, 3) }))
    const hard = [1, 2].map((position) => zone(-12, { ...HARD, ...take(2, position, 2) }))
    expect(gains(...soft, zone(-12, HARD))).toEqual([18, 18, 18, 0])
    expect(gains(zone(-30, SOFT), ...hard)).toEqual([18, 0, 0])
    expect(gains(...soft, ...hard)).toEqual([18, 18, 18, 0, 0])
    // Each of them comes by itself, so each is as loud as the hard one by itself.
    const uneven = [-30, -24].map((db, i) => zone(db, { ...SOFT, ...take(1, i + 1, 2) }))
    expect(gains(...uneven, zone(-12, HARD))).toEqual([18, 12, 0])
  })
})
