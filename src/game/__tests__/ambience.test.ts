import { describe, expect, it } from 'vitest'

import { createAmbiences, type Ambiences, type Happening } from '../ambience'
import { type Readings } from '../dials'
import { type BankAmbience, type BankMoment } from '../types'

/** Moves time on in steps of a tenth of a second, up to `to`, and gathers what happens. */
function run(
  ambiences: Ambiences,
  from: number,
  to: number,
  dials: (now: number) => Readings = () => ({}),
): (Happening & { said: number })[] {
  const all: (Happening & { said: number })[] = []
  for (let tenth = Math.round(from * 10); tenth < Math.round(to * 10); tenth += 1) {
    const now = tenth / 10
    all.push(...ambiences.step(now, dials(now)).map((each) => ({ ...each, said: now })))
  }
  return all
}

const only = (moment: BankMoment): Record<string, BankAmbience> => ({
  wood: { now_and_then: { owl: moment } },
})

/** Twelve sounds that come every ten to thirty seconds. */
const many = (when?: BankMoment['when']): Record<string, BankAmbience> => ({
  wood: {
    now_and_then: Object.fromEntries(
      Array.from({ length: 12 }, (_, index): [string, BankMoment] => [
        `bird ${index}`,
        { every: [10, 30], when },
      ]),
    ),
  },
})

/** The most of them that come within half a second. */
const together = (all: readonly Happening[]): number =>
  Math.max(...all.map(({ at }) => all.filter((each) => each.at >= at && each.at < at + 0.5).length))

describe('the beds of an ambience', () => {
  const bank: Record<string, BankAmbience> = {
    wood: { beds: { leaves: { level: -6 }, rain: { level: -6, dial: 'rain' }, air: {} } },
    shore: { beds: { surf: {} } },
  }

  it('are on while it is, each at its level', () => {
    const ambiences = createAmbiences(bank, 1)
    expect(ambiences.beds({ rain: 1 })).toEqual({})
    ambiences.set('wood', 0)
    const half = 10 ** (-6 / 20)
    expect(ambiences.beds({ rain: 1 })).toEqual({
      leaves: expect.closeTo(half, 9) as number,
      rain: expect.closeTo(half, 9) as number,
      air: 1,
    })
    ambiences.set('shore', 10)
    expect(ambiences.beds({ rain: 1 })).toEqual({ surf: 1 })
    ambiences.set(null, 20)
    expect(ambiences.beds({ rain: 1 })).toEqual({})
  })

  it('are turned up by their dial, whose square is what is heard', () => {
    const ambiences = createAmbiences({ wood: { beds: { rain: { dial: 'rain' } } } }, 1)
    ambiences.set('wood', 0)
    expect([0, 0.5, 1].map((rain) => ambiences.beds({ rain }).rain)).toEqual([0, 0.25, 1])
  })

  // The second is a name that every object knows, and no reading of a dial.
  it.each(['rain', 'toString'])('are silent by a dial that nobody has: %s', (dial) => {
    const ambiences = createAmbiences({ wood: { beds: { drops: { dial } } } }, 1)
    ambiences.set('wood', 0)
    expect(ambiences.beds({})).toEqual({ drops: 0 })
  })
})

describe('what happens now and then', () => {
  it('keeps inside its range, and does not keep time', () => {
    const ambiences = createAmbiences(only({ every: [5, 9], level: -4 }), 1)
    ambiences.set('wood', 100)
    const owls = run(ambiences, 100, 4100)
    expect(owls[0].at - 100).toBeLessThanOrEqual(9)
    const waits = owls.slice(1).map((owl, index) => owl.at - owls[index].at)
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(5)
    expect(Math.max(...waits)).toBeLessThanOrEqual(9)
    // Seven seconds apart in the middle, and as often near one end of the range as near the other.
    expect(waits.reduce((sum, wait) => sum + wait, 0) / waits.length).toBeCloseTo(7, 0)
    expect(waits.filter((wait) => wait < 6).length).toBeGreaterThan(waits.length / 8)
    expect(waits.filter((wait) => wait > 8).length).toBeGreaterThan(waits.length / 8)
  })

  it('is said a little before it happens, as one of the sounds of the bank', () => {
    const ambiences = createAmbiences(only({ every: [5, 9], level: -4 }), 1)
    ambiences.set('wood', 0)
    const owls = run(ambiences, 0, 300)
    for (const owl of owls) {
      expect(owl).toMatchObject({ sound: 'owl', level: -4 })
      // A quarter of a second ahead at most, by steps that are a tenth apart.
      expect(owl.at - owl.said).toBeGreaterThan(0.15 - 1e-9)
      expect(owl.at - owl.said).toBeLessThanOrEqual(0.25)
    }
    // Each has an id of its own, and with it a side of its own.
    expect(new Set(owls.map((owl) => owl.id)).size).toBe(owls.length)
  })

  it('is silent while its dial does not ask for it', () => {
    const ambiences = createAmbiences(only({ every: [5, 9], when: { night: 0.5 } }), 1)
    ambiences.set('wood', 0)
    const owls = run(ambiences, 0, 900, (now) => ({ night: now >= 300 && now < 600 ? 1 : 0 }))
    expect(owls.length).toBeGreaterThan(30)
    expect(owls.every((owl) => owl.said >= 300 && owl.said < 600)).toBe(true)
    // Nor is it heard by a dial that has only just fallen under its mark.
    expect(run(ambiences, 900, 930, () => ({ night: 0.5 })).length).toBeGreaterThan(2)
    expect(run(ambiences, 930, 1000, () => ({ night: 0.49 }))).toEqual([])
  })

  it('does not come all at once when the wait is over', () => {
    const ambiences = createAmbiences(many({ night: 0.5 }), 1)
    ambiences.set('wood', 0)
    const birds = run(ambiences, 0, 631, (now) => ({ night: now < 600 ? 0 : 1 }))
    expect(together(birds)).toBeLessThanOrEqual(3)
    // Each has come by the most it may wait.
    expect(new Set(birds.map((bird) => bird.sound)).size).toBe(12)
  })

  it.each([9, 600])('does not come all at once when nobody asked for %d seconds', (pause) => {
    const ambiences = createAmbiences(many(), 1)
    ambiences.set('wood', 0)
    run(ambiences, 0, 60)
    const birds = run(ambiences, 60 + pause, 60 + pause + 31)
    expect(together(birds)).toBeLessThanOrEqual(3)
    expect(birds.filter((bird) => bird.at < bird.said)).toEqual([])
    expect(new Set(birds.map((bird) => bird.sound)).size).toBe(12)
  })

  it.each([
    // The first that is asked after those ten minutes is that all of them stand still.
    ['another ambience', (ambiences: Ambiences) => ambiences.set('shore', 660)],
    ['the day', (ambiences: Ambiences) => ambiences.step(660, { night: 0 })],
  ])('does not come all at once after ten such minutes and %s', (_, interrupt) => {
    const ambiences = createAmbiences({ ...many({ night: 0.5 }), shore: {} }, 1)
    ambiences.set('wood', 0)
    run(ambiences, 0, 60, () => ({ night: 1 }))
    interrupt(ambiences)
    ambiences.set('wood', 700)
    const birds = run(ambiences, 700, 731, () => ({ night: 1 }))
    expect(together(birds)).toBeLessThanOrEqual(3)
    expect(new Set(birds.map((bird) => bird.sound)).size).toBe(12)
  })

  it('comes no sooner than its least after one that was late', () => {
    const ambiences = createAmbiences(only({ every: [0.5, 0.6] }), 1)
    ambiences.set('wood', 0)
    const drips: number[] = []
    // Every third frame takes nearly a second, as in a game that loads something.
    for (let frame = 0, now = 0; frame < 300; frame += 1, now += frame % 3 === 0 ? 0.9 : 0.1) {
      drips.push(...ambiences.step(now, {}).map((drip) => drip.at))
    }
    const waits = drips.slice(1).map((at, index) => at - drips[index])
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(0.5 - 1e-9)
    expect(Math.max(...waits)).toBeLessThanOrEqual(0.6 + 0.9)
  })

  it('counts only the time it is wanted in, so that it comes all the same', () => {
    const ambiences = createAmbiences(only({ every: [10, 12], when: { night: 0.5 } }), 1)
    ambiences.set('wood', 0)
    // Four seconds of night and four of day in turn: none of the nights is as long as the wait.
    const night = (now: number) => Math.floor(now / 4) % 2 === 0
    const owls = run(ambiences, 0, 800, (now) => ({ night: night(now) ? 1 : 0 }))
    const nights = (from: number, to: number) => {
      let sum = 0
      for (let tenth = Math.round(from * 10); tenth < to * 10; tenth += 1) {
        if (night(tenth / 10)) sum += 0.1
      }
      return sum
    }
    // 400 seconds of night have 33 waits of 12 in them, and 40 of 10.
    expect(owls.length).toBeGreaterThanOrEqual(33)
    expect(owls.length).toBeLessThanOrEqual(41)
    owls.slice(1).forEach((owl, index) => {
      expect(nights(owls[index].at, owl.at)).toBeGreaterThan(9.5)
      expect(nights(owls[index].at, owl.at)).toBeLessThan(12.5)
    })
  })

  it('goes on waiting where it was when its ambience comes back', () => {
    const bank = { ...only({ every: [20, 24] }), shore: {} }
    const ambiences = createAmbiences(bank, 1)
    // Ten seconds in the wood and ten at the shore in turn: never there for as long as it takes to
    // hear one.
    const owls: Happening[] = []
    for (let visit = 0; visit < 40; visit += 1) {
      ambiences.set('wood', visit * 20)
      owls.push(...run(ambiences, visit * 20, visit * 20 + 10))
      ambiences.set('shore', visit * 20 + 10)
      expect(run(ambiences, visit * 20 + 10, visit * 20 + 20)).toEqual([])
    }
    const inTheWood = owls.map(({ at }) => Math.floor(at / 20) * 10 + Math.min(10, at % 20))
    // Four hundred seconds in the wood have fifteen waits of 24 in them at least.
    expect(owls.length).toBeGreaterThanOrEqual(15)
    inTheWood.slice(1).forEach((at, index) => {
      expect(at - inTheWood[index]).toBeGreaterThan(20 - 0.5)
      expect(at - inTheWood[index]).toBeLessThan(24 + 0.5)
    })
  })

  it('waits no longer for a game that says its ambience in every frame', () => {
    const owls = (inEveryFrame: boolean) => {
      const ambiences = createAmbiences(only({ every: [5, 9] }), 1)
      const all: number[] = []
      for (let frame = 0; frame < 6000; frame += 1) {
        if (frame === 0 || inEveryFrame) ambiences.set('wood', frame / 60)
        if (frame % 6 === 0) all.push(...ambiences.step(frame / 60, {}).map((owl) => owl.at))
      }
      return all
    }
    expect(owls(true)).toEqual(owls(false))
  })

  it('is drawn the same with the same seed, and otherwise with another', () => {
    const heard = (seed: number, name = 'wood') => {
      const { wood } = many()
      const ambiences = createAmbiences({ wood, shore: wood }, seed)
      ambiences.set(name, 0)
      return run(ambiences, 0, 120).map((bird) => [bird.sound, bird.at])
    }
    expect(heard(4)).toEqual(heard(4))
    expect(heard(4)).not.toEqual(heard(5))
    expect(heard(4)).not.toEqual(heard(4, 'shore'))
  })

  it('begins anew for a game that begins again', () => {
    const ambiences = createAmbiences(many(), 4)
    ambiences.set('wood', 0)
    const before = run(ambiences, 0, 60)
    ambiences.reset()
    const after = run(ambiences, 1000, 1060)
    expect(after.map((bird) => bird.sound)).toEqual(before.map((bird) => bird.sound))
  })
})
