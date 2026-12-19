import { describe, expect, it } from 'vitest'

import { levelDb, placeOf, strengthDb } from '../place'
import { type Spot } from '../types'

const at = (distance: number, more: object = {}) => placeOf({ distance, ...more }, { placed: true })

describe('how far away something is', () => {
  it('is heard as it is a metre away, and nearer is no louder', () => {
    const here = { pan: 0, gainDb: 0, lowpassHz: 16000, room: 1 }
    expect(placeOf({}, { placed: true })).toEqual(here)
    expect(at(1)).toEqual(here)
    expect(at(0.1)).toEqual(here)
    expect(at(0)).toEqual(here)
  })

  it('takes three and a half decibels with each doubling', () => {
    expect([2, 4, 8, 16, 32].map((metres) => at(metres).gainDb)).toEqual([
      expect.closeTo(-3.5, 6),
      expect.closeTo(-7, 6),
      expect.closeTo(-10.5, 6),
      expect.closeTo(-14, 6),
      expect.closeTo(-17.5, 6),
    ])
  })

  it('takes the top end with it, evenly in octaves, down to 5 kHz', () => {
    // From 16 to 5 kHz in the five doublings from 1 to 32 metres: each takes a fifth of the way.
    const fifth = (5000 / 16000) ** (1 / 5)
    expect(at(2).lowpassHz).toBeCloseTo(16000 * fifth, 6)
    expect(at(8).lowpassHz).toBeCloseTo(16000 * fifth ** 3, 6)
    expect(at(32).lowpassHz).toBeCloseTo(5000, 6)
    expect(at(500).lowpassHz).toBeCloseTo(5000, 6)
  })

  it('puts more of it in the room, up to a ceiling', () => {
    expect(at(2).room).toBeCloseTo(1.7411, 4)
    expect(at(4).room).toBe(2.2)
    expect(at(30).room).toBe(2.2)
  })

  it('is further, quieter, darker and wetter all the way', () => {
    const places = [1, 1.4, 2, 2.6].map((metres) => at(metres))
    places.slice(1).forEach((further, index) => {
      expect(further.gainDb).toBeLessThan(places[index].gainDb)
      expect(further.lowpassHz).toBeLessThan(places[index].lowpassHz)
      expect(further.room).toBeGreaterThan(places[index].room)
    })
  })

  it('never takes more than the floor, with a wall or without', () => {
    for (const metres of [32, 100, 5000, Infinity]) {
      expect(at(metres).gainDb).toBeGreaterThanOrEqual(-18)
      expect(at(metres, { behind: true }).gainDb).toBe(-18)
    }
  })

  it('never takes so much of somebody who speaks that the words are lost', () => {
    const spoken = (distance: number, behind = false) =>
      placeOf({ distance, behind }, { placed: true, spoken: true })
    expect(spoken(2).gainDb).toBeCloseTo(-3.5, 6)
    expect(spoken(20).gainDb).toBe(-6)
    expect(spoken(20, true)).toMatchObject({ gainDb: -6, lowpassHz: 3400 })
  })
})

describe('a wall between', () => {
  it('takes three decibels and all that is over 3.4 kHz', () => {
    expect(at(1, { behind: true })).toEqual({ pan: 0, gainDb: -3, lowpassHz: 3400, room: 1 })
    expect(at(4, { behind: true }).gainDb).toBeCloseTo(-10, 6)
    expect(at(32, { behind: true }).lowpassHz).toBe(3400)
    expect(at(1, { behind: false }).gainDb).toBe(0)
  })
})

describe('the side something is on', () => {
  const pan = (x: number) => placeOf({ x }, { placed: true, id: 'well' }).pan

  it('follows the picture, and is never in one ear alone', () => {
    expect([-1, -0.5, 0, 0.5, 1].map(pan)).toEqual([-0.6, -0.3, 0, 0.3, 0.6])
  })

  it('is held at its edge for what is out of sight', () => {
    expect([-40, -1.01, 1.01, 3, Infinity].map(pan)).toEqual([-0.7, -0.7, 0.7, 0.7, 0.7])
  })

  const side = (id: string) => placeOf({}, { placed: true, id }).pan

  it('is worked out from its id where nothing is said of it, and stays', () => {
    expect(side('well')).toBe(side('well'))
    expect(side('well')).not.toBe(side('mill'))
    expect(placeOf({ distance: 9, behind: true }, { placed: true, id: 'well' }).pan).toBe(
      side('well'),
    )
  })

  it('spreads many things over both sides', () => {
    const sides = Array.from({ length: 400 }, (_, index) => side(`thing ${index}`))
    expect(Math.max(...sides)).toBeLessThanOrEqual(0.6)
    expect(Math.min(...sides)).toBeGreaterThanOrEqual(-0.6)
    // Each of these holds a quarter of them when they are spread evenly.
    const quarters = [
      sides.filter((each) => each < -0.3),
      sides.filter((each) => each >= -0.3 && each < 0),
      sides.filter((each) => each >= 0 && each < 0.3),
      sides.filter((each) => each >= 0.3),
    ].map((quarter) => quarter.length)
    for (const count of quarters) expect(Math.abs(count - 100)).toBeLessThan(40)
  })

  it('is the middle for a thing with no id', () => {
    expect(placeOf({ distance: 3 }, { placed: true }).pan).toBe(0)
  })
})

describe('what does not stand in the world', () => {
  it('is in the middle and near, with no room around it, whatever is said of it', () => {
    const near = { pan: 0, gainDb: 0, lowpassHz: 16000, room: 0 }
    expect(placeOf({}, {})).toEqual(near)
    expect(placeOf({ x: 1, distance: 20, behind: true }, { id: 'well' })).toEqual(near)
  })
})

describe('what a game works out wrongly', () => {
  it('is taken for not said, so that no number that is none reaches the sound', () => {
    expect(placeOf({ x: NaN, distance: NaN }, { placed: true })).toEqual({
      pan: 0,
      gainDb: 0,
      lowpassHz: 16000,
      room: 1,
    })
    expect(strengthDb(NaN)).toBe(0)
  })

  it('is taken for not said where it is no number at all, as a game in plain script can hand it in', () => {
    const wrong = { x: 'left', distance: null } as unknown as Spot
    expect(placeOf(wrong, { placed: true })).toEqual(placeOf({}, { placed: true }))
    expect(strengthDb('much' as unknown as number)).toBe(0)
    expect([NaN, null, '-6 dB'].map((level) => levelDb(level as number))).toEqual([0, 0, 0])
  })
})

describe('how strong something is', () => {
  it('turns it down, and a weak one is still heard', () => {
    // 0.3 of the gain is left at none, and the rest of it comes with the strength.
    expect(strengthDb(1)).toBe(0)
    expect(strengthDb(0.5)).toBeCloseTo(20 * Math.log10(0.65), 6)
    expect(strengthDb(0)).toBeCloseTo(20 * Math.log10(0.3), 6)
    expect(strengthDb(-3)).toBe(strengthDb(0))
    expect(strengthDb(7)).toBe(0)
    expect(strengthDb(undefined)).toBe(0)
  })
})

describe('how loud a game says that something is', () => {
  it('is in dB over what the sound has, and no more or less than a bank can give it', () => {
    expect([undefined, -30, 6].map(levelDb)).toEqual([0, -30, 6])
    expect([-Infinity, -200, 90].map(levelDb)).toEqual([-60, -60, 24])
  })
})
