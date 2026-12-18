// How loud and how high a tone is from frame to frame, how much of it is left
// out of one speaker, and the figures that this is reckoned with. Each is held
// against the same thing written plainly, and has to come to the same, to the
// last bit.

import { describe, expect, it } from 'vitest'

import { courseByEar, courseGiven, type Partials, pitchIn } from '../report/tones-course'
import { middle, quantile, Row } from '../report/tones-figures'
import { HOP } from '../report/tones-looks'
import { lostOf } from '../report/tones-sides'
import { soundOf } from './harmony-support'
import {
  byChance,
  coursePlainly,
  lostPlainly,
  middlePlainly,
  pitchPlainly,
  quantilePlainly,
} from './tones-plain'

const { random, oneOf, noise } = byChance('a tone from frame to frame')

describe('a tone from frame to frame', () => {
  /** What the partials of a tone say in so many frames: some are not there now and then, or are those of another tone. */
  function partialsOf(frames: number, note: number): Partials {
    const [level, says] = [new Float64Array(8 * frames), new Float64Array(8 * frames)]
    const [own, there] = [new Uint8Array(8 * frames), new Uint8Array(8 * frames)]
    for (let h = 0; h < 8; h += 1) {
      const [loud, off] = [-60 * random(), random() < 0.3 ? 0.6 * random() : 0.02 * random()]
      const [isThere, isOwn] = [oneOf(5) / 4, oneOf(3) / 2]
      for (let at = h * frames; at < (h + 1) * frames; at += 1) {
        there[at] = random() < isThere ? 1 : 0
        own[at] = there[at] === 1 && random() < isOwn ? 1 : 0
        level[at] = loud - 12 * random()
        says[at] = note + off + 0.05 * random()
      }
    }
    return { frames, level, says, own, there, mine: new Float64Array(0), most: new Float64Array(0) }
  }

  it('is as loud as most of its partials say', () => {
    let known = 0
    for (let turn = 0; turn < 200; turn += 1) {
      const frames = 5 + oneOf(60)
      const partials = partialsOf(frames, 60)
      const mine = Float64Array.from(noise(frames, 10), (each) => each - 30)
      const down = oneOf(frames + 10)
      const [heard, given] = [courseByEar(partials, mine), courseGiven(partials, mine, down)]
      expect(heard).toEqual(coursePlainly(partials, mine))
      expect(given).toEqual(coursePlainly(partials, mine, down))
      known += heard === mine || given === mine ? 0 : 1
    }
    expect(known).toBeGreaterThan(100)
    expect(known).toBeLessThan(200)
  })

  it('is as high as those of its partials say that agree about it, or all of them where none does', () => {
    let alone = 0
    for (let turn = 0; turn < 200; turn += 1) {
      const frames = 5 + oneOf(60)
      const partials = partialsOf(frames, 60)
      const from = oneOf(frames - 3)
      const span = { from, to: from + 1 + oneOf(frames - from) }
      const isFar = random() < 0.3
      const said = Float64Array.from(
        noise(8, isFar ? 3 : 0.2),
        (each) => 60 + each + (isFar ? 9 : 0),
      )
      const weight = Float64Array.from({ length: 8 }, () => Math.max(0, random() - 0.3))
      const pitch = pitchIn(partials, span, { said, weight, note: 60 })
      expect([...pitch]).toEqual(pitchPlainly(partials, span, { said, weight, note: 60 }))
      alone += isFar && pitch.some((each) => each !== 60) ? 1 : 0
    }
    expect(alone).toBeGreaterThan(20)
  })
})

describe('the figures', () => {
  it('have the middle of their numbers where it is when all of them are in order', () => {
    const rows = [
      ...Array.from({ length: 200 }, (_, i) => noise(1 + i)),
      // Few that are not the same, and all of them the same.
      ...Array.from({ length: 200 }, (_, i) => noise(1 + i, 3).map((each) => 0 + Math.round(each))),
      ...[new Float32Array(100).fill(2), Float32Array.from({ length: 999 }, (_, i) => i)],
      noise(5000),
      Float32Array.from({ length: 999 }, (_, i) => -i),
    ]
    for (const values of rows) {
      const row = new Row()
      values.forEach((value) => {
        row.push(value)
      })
      expect(middle(values)).toBe(middlePlainly(values))
      expect(row.middle()).toBe(middlePlainly(values))
      for (const hundredths of [0, 10, 37, 90, 100]) {
        expect(quantile(values, hundredths)).toBe(quantilePlainly(values, hundredths))
        expect(row.quantile(hundredths)).toBe(quantilePlainly(values, hundredths))
      }
      expect(row.done()).toEqual(Float64Array.from(values))
    }
  })

  it('put what is no number last', () => {
    const values = noise(100).map((each, i) => (i % 3 === 0 ? NaN : each))
    expect(middle(values)).toBe(middlePlainly(values))
    expect(quantile(values, 10)).toBe(quantilePlainly(values, 10))
    expect(quantile(values, 90)).toBeNaN()
    expect([middle([]), quantile([], 50)]).toEqual([NaN, NaN])
  })
})

describe('a tone out of one speaker', () => {
  it('loses what its partials lose', () => {
    const frames = 40
    const sides = [noise(frames * HOP - 50, 0.01), noise(frames * HOP - 50, 0.01)]
    soundOf([[57, 0, 3]], { beats: 2 }).forEach((side, i) => {
      side.forEach((value, n) => {
        if (n < sides[i].length) sides[i][n] += (i === 1 && n > 4000 ? -0.8 : 1) * value
      })
    })
    for (let turn = 0; turn < 60; turn += 1) {
      // Some begin so early that a look at them begins before the sound does, and some go on when it is over.
      const from = turn < 20 ? 0 : oneOf(frames - 1)
      const partials = Array.from({ length: 8 }, () => (random() < 0.4 ? NaN : 1))
      const lasts = turn < 20 ? oneOf(6) : turn < 50 ? oneOf(frames - from) : 20
      const tone = {
        ...{ from, to: from + 1 + lasts, partials },
        note: turn % 3 === 0 ? 57 : 40 + 65 * random(),
      }
      expect(lostOf(sides, tone)).toBe(lostPlainly(sides, tone))
    }
    const tone = { from: 0, to: frames, note: 57, partials: new Float64Array(8) }
    expect(lostOf(sides.slice(0, 1), tone)).toBe(0)
    expect(lostOf([new Float32Array(9000), new Float32Array(9000)], tone)).toBe(0)
  })
})
