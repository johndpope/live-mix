import { describe, expect, it } from 'vitest'

import { createDials, wanted } from '../dials'

describe('a dial', () => {
  it('begins where the bank puts it', () => {
    expect(createDials({ danger: 0, night: 0.3 }).read(0)).toEqual({ danger: 0, night: 0.3 })
  })

  it('glides to what it is set to, two thirds of the way in a second', () => {
    const dials = createDials({ danger: 0 })
    dials.set('danger', 1, 10)
    expect(dials.read(10).danger).toBe(0)
    expect(dials.read(10.5).danger).toBeCloseTo(1 - Math.exp(-0.5), 9)
    expect(dials.read(11).danger).toBeCloseTo(0.632, 3)
    expect(dials.read(12).danger).toBeCloseTo(0.865, 3)
  })

  it('gets there, and not only ever nearer', () => {
    const dials = createDials({ danger: 0.2 })
    dials.set('danger', 1, 0)
    expect(dials.read(4).danger).toBeLessThan(1)
    expect(dials.read(6).danger).toBe(1)
    dials.set('danger', 0, 6)
    expect(dials.read(12).danger).toBe(0)
  })

  it('turns round from where it has come to when it is set again', () => {
    const dials = createDials({ danger: 0 })
    dials.set('danger', 1, 0)
    dials.set('danger', 0, 1)
    const turned = 1 - Math.exp(-1)
    expect(dials.read(1).danger).toBeCloseTo(turned, 9)
    expect(dials.read(2).danger).toBeCloseTo(turned * Math.exp(-1), 9)
  })

  it('is no slower for a game that sets it in every frame', () => {
    const once = createDials({ danger: 0 })
    const often = createDials({ danger: 0 })
    once.set('danger', 0.8, 0)
    for (let frame = 0; frame < 120; frame += 1) often.set('danger', 0.8, frame / 60)
    expect(often.read(2).danger).toBeCloseTo(once.read(2).danger, 9)
  })

  it('stays between 0 and 1', () => {
    const dials = createDials({ danger: 0.5 })
    dials.set('danger', 40, 0)
    expect(dials.read(60).danger).toBe(1)
    dials.set('danger', -3, 60)
    expect(dials.read(120).danger).toBe(0)
  })

  it('says whether there is one of that name, and leaves the rest alone', () => {
    const dials = createDials({ danger: 0.5 })
    expect(dials.set('danger', 0.6, 0)).toBe(true)
    expect(dials.set('dangre', 0.6, 0)).toBe(false)
    expect(dials.set('constructor', 0.6, 0)).toBe(false)
    expect(Object.keys(dials.read(1))).toEqual(['danger'])
  })

  it('does not move for a value that is no number', () => {
    const dials = createDials({ danger: 0.5 })
    expect(dials.set('danger', NaN, 0)).toBe(true)
    expect(dials.read(5).danger).toBe(0.5)
  })
})

describe('what the dials ask for', () => {
  it('is wanted from its mark on', () => {
    expect(wanted({ danger: 0.6 }, { danger: 0.59 })).toBe(false)
    expect(wanted({ danger: 0.6 }, { danger: 0.6 })).toBe(true)
    expect(wanted({ danger: 0.6 }, { danger: 1 })).toBe(true)
  })

  it('is wanted between its two marks', () => {
    const when = { danger: [0.2, 0.5] as [number, number] }
    expect([0.19, 0.2, 0.5, 0.51].map((danger) => wanted(when, { danger }))).toEqual([
      false,
      true,
      true,
      false,
    ])
  })

  it('needs all of its dials to agree', () => {
    const when = { danger: 0.6, night: 0.5 }
    expect(wanted(when, { danger: 0.9, night: 0.1 })).toBe(false)
    expect(wanted(when, { danger: 0.1, night: 0.9 })).toBe(false)
    expect(wanted(when, { danger: 0.9, night: 0.9 })).toBe(true)
  })

  it('is wanted always where it asks for nothing', () => {
    expect(wanted(undefined, {})).toBe(true)
    expect(wanted({}, { danger: 0 })).toBe(true)
  })

  it('keeps what is in already until it is past the mark by a twentieth', () => {
    const least = { danger: 0.6 }
    expect(wanted(least, { danger: 0.56 }, true)).toBe(true)
    expect(wanted(least, { danger: 0.54 }, true)).toBe(false)
    const between = { danger: [0.2, 0.5] as [number, number] }
    expect([0.14, 0.16, 0.54, 0.56].map((danger) => wanted(between, { danger }, true))).toEqual([
      false,
      true,
      true,
      false,
    ])
  })

  it('lets go of what it has near an end of the dial when the dial is back at that end', () => {
    // Wanted as soon as it rains at all: past half of the way back to dry it is not any more.
    const drops = { rain: 0.04 }
    expect([0.03, 0.01, 0].map((rain) => wanted(drops, { rain }, true))).toEqual([
      true,
      false,
      false,
    ])
    const day = { night: [0, 0.98] as [number, number] }
    expect([0, 0.985, 0.995, 1].map((night) => wanted(day, { night }, true))).toEqual([
      true,
      true,
      false,
      false,
    ])
  })
})
