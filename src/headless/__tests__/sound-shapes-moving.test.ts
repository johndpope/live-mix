// What the kinds that blow, pour, run and call are made of: when each stroke
// of a machine comes, how a wind gusts, what a bubble sings and how people
// talk. Each is held to what is known of it outside of this package.

import { describe, expect, it } from 'vitest'

import { MOST_POINTS } from '../sound/handles'
import { curve, type Span } from '../sound/shape'
import { bubble, rising } from '../sound/shapes/bubbles'
import { chatter } from '../sound/shapes/chatter'
import { cycles } from '../sound/shapes/cycles'
import { gusts } from '../sound/shapes/gusts'
import { mostOf } from '../sound/shapes/most'
import { squealing } from '../sound/shapes/squeal'
import { bandOf, puff, smallness } from '../sound/shapes/throat'
import { apart, decibels, loudest, part, RATE, rendered } from './sound-support'

/** The same chances every time. */
function chances(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 48_271) % 2_147_483_647
    return state / 2_147_483_647
  }
}

const span = (seconds: number, round = false): Span => ({
  rate: RATE,
  frames: seconds * RATE,
  round,
})

/** A hundred places of a curve, from its start on. */
const places = (read: (share: number) => number): number[] =>
  Array.from({ length: 100 }, (_, n) => read(n / 100))

describe('cycles', () => {
  it('begin as often as the pitch says', () => {
    const at = cycles(span(1), 100)
    // A hundred begin, and the last entry is where the last of them ends.
    expect(at).toHaveLength(101)
    at.forEach((frame, n) => expect(frame).toBeCloseTo(n * 240, 3))
  })

  it('come closer as the pitch goes up', () => {
    // From 100 to 199 times a second over a second is 149 and a half of them.
    const at = cycles(span(1), (share) => 100 + 99 * share)
    expect(at.length - 1).toBe(150)
    expect(at[1] - at[0]).toBeCloseTo(RATE / 100, -1)
    expect(at[149] - at[148]).toBeCloseTo(RATE / 199, -1)
  })

  it('come no closer than the sample rate can hold, however high the pitch', () => {
    // 440 Hz after seven climbs of two octaves is 7 MHz. A wave needs two frames at the least.
    expect(cycles(span(0.1), 7e6).length - 1).toBeLessThanOrEqual((0.1 * RATE) / 2)
    expect(cycles(span(0.1, true), 7e6).length - 1).toBeLessThanOrEqual((0.1 * RATE) / 2)
  })

  it('fit into a loop, a whole number of rounds of a machine', () => {
    const at = cycles(span(2, true), 30.7, 4)
    expect((at.length - 1) % 4).toBe(0)
    expect(Math.abs((at.length - 1) / 2 - 30.7)).toBeLessThan(1.1)
    expect(at[at.length - 1]).toBe(2 * RATE)
    for (let n = 1; n < at.length; n += 1) {
      expect(at[n] - at[n - 1]).toBeCloseTo((2 * RATE) / (at.length - 1), 3)
    }
  })
})

describe('gusts', () => {
  it('come and go, and are never faster than a few times the middle of them', () => {
    const all = places(gusts(chances(3), span(40)))
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(1)
    expect(Math.max(...all)).toBeLessThan(2.5)
    expect(Math.min(...all)).toBeGreaterThan(-2.5)
  })

  it('go on over the join of a loop', () => {
    const wind = gusts(chances(3), span(12, true))
    expect(wind(1)).toBeCloseTo(wind(0), 5)
    // Beside the join as anywhere: it moves by less than a tenth in a hundredth of a second.
    expect(Math.abs(wind(1 - 1 / 1200) - wind(1 / 1200))).toBeLessThan(0.2)
  })
})

describe('a squeal', () => {
  const TONES = [600, 1000, 1700]

  it('keeps near a tone of the thing, and leaps to the next when it is pulled too far', () => {
    const at = squealing((share) => 600 * 2 ** (1.5 * share), TONES, span(1))
    // Near the middle of the way to the next it is still on the first, and only a little higher.
    expect(at(0.24) / 600).toBeGreaterThan(1.03)
    expect(at(0.24) / 600).toBeLessThan(1.12)
    expect(at(0.5) / 1000).toBeCloseTo(1, 1)
    expect(at(1) / 1700).toBeCloseTo(1, 1)
    // On its way down it holds on to the second there, which it has just sung.
    const down = squealing((share) => 600 * 2 ** (1.5 - 1.5 * share), TONES, span(1))
    expect(down(1 - 0.24) / at(0.24)).toBeGreaterThan(1.3)
  })

  it('is on the tone at the end of a loop that it begins on', () => {
    // Pulled to between two tones it stands on the one it came from.
    const pulled = (share: number): number => (share > 0.5 && share < 0.8 ? 1000 : 770)
    const loop = squealing(pulled, TONES, span(1, true))
    expect(loop(0) / loop(1)).toBeCloseTo(1, 1)
    const once = squealing(pulled, TONES, span(1))
    expect(once(0) / once(1)).toBeLessThan(0.75)
  })
})

describe('a bubble', () => {
  it('sings at three metres a second over its radius, and dies the sooner the smaller it is', () => {
    const [small, large] = [1, 10].map((radius) => bubble(radius, 1, 0))
    expect(small.hz).toBeCloseTo(3000, 6)
    expect(large.hz).toBeCloseTo(300, 6)
    // A bubble of a millimetre is gone in some 20 ms, which is what has been measured of them.
    expect(small.ring).toBeGreaterThan(0.01)
    expect(small.ring).toBeLessThan(0.03)
    expect(large.ring).toBeGreaterThan(3 * small.ring)
  })

  it('goes up where it nears the surface, and never down', () => {
    const chance = chances(5)
    const all = Array.from({ length: 200 }, () => rising(chance, 0.5))
    const up = all.filter((times) => times > 1).length
    expect(Math.min(...all)).toBe(1)
    expect(up).toBeGreaterThan(70)
    expect(up).toBeLessThan(130)
  })
})

describe('a mouth', () => {
  it('stands between two vowels on its way from one to the other', () => {
    const [a, i] = [bandOf('a', 'i', 0, 1), bandOf('a', 'i', 1, 1)]
    const middle = bandOf('a', 'i', 0.5, 1)
    expect(middle.hz).toBeCloseTo(Math.sqrt(a.hz * i.hz), 6)
    expect(middle.level).toBeLessThan(Math.max(a.level, i.level))
    expect(middle.level).toBeGreaterThan(Math.min(a.level, i.level))
  })

  it('is as high as a grown person has it in the middle, and lower in a giant', () => {
    expect(smallness(0.5)).toBe(1)
    expect(smallness(0)).toBeGreaterThan(4)
    expect(smallness(1)).toBeLessThan(0.5)
  })

  it('gets its air in puffs that add up to nothing, as what goes out comes back', () => {
    let sum = 0
    for (let n = 0; n < 10_000; n += 1) sum += puff((n + 0.5) / 10_000, 0.6, 400) / 10_000
    expect(Math.abs(sum)).toBeLessThan(0.02)
  })
})

describe('talk', () => {
  it('has four to nine syllables in a second while it lasts, and stops to listen', () => {
    const { voice } = chatter(chances(11), span(60), false)
    const levels = Array.from({ length: 6000 }, (_, n) => voice(n / 6000))
    let syllables = 0
    for (let n = 1; n < levels.length; n += 1) {
      if (levels[n - 1] < 0.12 && levels[n] >= 0.12) syllables += 1
    }
    const silent = levels.filter((level) => level < 0.02).length / levels.length
    expect(syllables / (60 * (1 - silent))).toBeGreaterThan(3.5)
    expect(syllables / (60 * (1 - silent))).toBeLessThan(9)
    expect(silent).toBeGreaterThan(0.15)
    expect(silent).toBeLessThan(0.7)
  })

  it('goes on over the join of a loop, and calls are held longer', () => {
    for (const held of [false, true]) {
      const { voice, tune, mouth } = chatter(chances(4), span(8, true), held)
      for (const read of [voice, tune, mouth]) expect(read(1)).toBeCloseTo(read(0), 5)
    }
    const changes = (held: boolean): number => {
      const { voice } = chatter(chances(4), span(30), held)
      const all = Array.from({ length: 3000 }, (_, n) => voice(n / 3000) > 0.12)
      return all.filter((now, n) => now && !all[n - 1]).length
    }
    expect(changes(true)).toBeLessThan(changes(false) / 2)
  })
})

describe('the most of a move', () => {
  it('is found wherever it lies, in the longest move there is', () => {
    for (let top = 0; top < MOST_POINTS; top += 1) {
      const points = Array.from({ length: MOST_POINTS }, (_, n) => (n === top ? 1 : 0))
      // No point is further from a place that is looked at than an eighth of the way to the next point.
      expect(mostOf(curve(points)), `point ${top}`).toBeGreaterThan(0.87)
    }
    expect(mostOf(curve([0.2, 0.2]))).toBeCloseTo(0.2, 9)
  })
})

describe('the kinds made of them', () => {
  const four = ['blown', 'poured', 'humming', 'voiced']

  it.each(four)(
    '%s is as loud as a tone at its level, and 12 dB under that at -12',
    async (kind) => {
      // The tone is the louder one by far, so that it alone decides how the whole is scaled.
      const tone = { kind: 'tone', seconds: 0.2, level: 12 }
      for (const level of [0, -12]) {
        const sound = await rendered({ seconds: 3, layers: { tone, one: { kind, at: 1, level } } })
        const under = loudest(part(sound, 0, 0.5)) - loudest(part(sound, 0.95, 3))
        expect(Math.abs(under - (12 - level)), `${level} dB, ${under} under`).toBeLessThan(1)
      }
    },
  )

  it('come out the same in one go, in slices, and while others are made beside them', async () => {
    const all = four.map((kind) => ({ seconds: 1, layers: { one: { kind } } }))
    const beside = await Promise.all(all.map((recipe) => rendered(recipe, { sliceMs: 1 })))
    for (const [n, recipe] of all.entries()) {
      const whole = await rendered(recipe, { sliceMs: 0 })
      expect(decibels(whole.mid), four[n]).toBeGreaterThan(-50)
      expect(apart(beside[n].left, whole.left), four[n]).toBe(0)
      expect(apart(beside[n].right, whole.right), four[n]).toBe(0)
    }
  })
})
