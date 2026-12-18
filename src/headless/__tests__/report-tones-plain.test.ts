// The search for tones is quick because it takes several numbers at a time and
// leaves out what can change nothing. Here each of its loops is held against
// the same thing written plainly, on sounds and lines that are made for it.
// The two have to come to the same, to the last bit.

import { describe, expect, it } from 'vitest'

import { PairedFft } from '../../core/devices/native/cleanup/paired-fft'
import { Bins } from '../report/tones-bins'
import { readingsOf } from '../report/tones-given'
import { follow, Grid, type Line, parted, SOFTEST } from '../report/tones-lines'
import {
  BINS,
  earAt,
  eachLook,
  framesOf,
  HOP,
  Noise,
  PAD,
  powerToEar,
  SIZE,
  TONE_FRAME,
  TONES_RATE,
  type Tops,
  topsOf,
} from '../report/tones-looks'
import { Means } from '../report/tones-means'
import { thinned } from '../report/tones-thinned'
import { noiseOn, soundOf } from './harmony-support'
import {
  besideKeyPlainly,
  byChance,
  followedPlainly,
  laidPlainly,
  looksPlainly,
  middlePlainly,
  partedPlainly,
  type Place,
  powerPlainly,
  swingPlainly,
  thinnedPlainly,
  topsPlainly,
} from './tones-plain'

const { random, oneOf, noise } = byChance('the plain loops')

/** At how many places two rows are not the same number. */
function differs(one: ArrayLike<number>, other: ArrayLike<number>): number {
  let count = Math.abs(one.length - other.length)
  for (let i = 0; i < Math.min(one.length, other.length); i += 1) {
    if (!Object.is(one[i], other[i])) count += 1
  }
  return count
}

/** Lines as one row of numbers. */
const rowOf = (lines: readonly Line[]): number[] =>
  lines.flatMap(({ from, note, level }) => [from, note.length, ...note, ...level])

/**
 * Ten seconds of a part: tones that swing, slide and die away, strokes of
 * noise, a rest with a click on either side in it, one in which next to nothing
 * sounds, noise for a second and a half, and at the end a hum in noise. Right
 * is not left.
 */
function made(): Float32Array[] {
  const sides = soundOf(
    [
      [57, 0, 3, { swings: 0.3 }],
      [60.1, 0, 3, { dies: 40 }],
      [64, 1, 2, { slides: [66, 0.5] }],
      [76.04, 3, 2, { gain: 0.001 }],
      [45, 3.5, 2, { gain: 0.3, partials: 14 }],
      [43, 17, 3, { gain: 0.03, partials: 2 }],
    ],
    { beats: 20 },
  )
  noiseOn([0, 1.5, 4], { long: 20 }).forEach((side, i) => {
    side.forEach((value, n) => (sides[i][n] += (1 - 0.4 * i) * value))
  })
  const second = TONES_RATE
  for (const side of sides) {
    side.fill(0, 3.5 * second, 4.2 * second)
    side.set(noise(0.6 * second, 0.9e-5), 4.2 * second)
    side.set(noise(1.7 * second, 0.02), 6 * second)
    noise(1.5 * second, 0.01).forEach((value, n) => (side[8.5 * second + n] += value))
  }
  // One of the looks ends with the first of them, and another begins with the second.
  sides[0][150 * HOP + SIZE / 2 - 1] = 0.5
  sides[1][164 * HOP - SIZE / 2] = 0.5
  return sides.map((side) => side.subarray(0, side.length - 77))
}

describe('the looks at a part', () => {
  const both = made()
  /** Both sides, one of them, and all of it turned up. */
  const parts = [
    ...[
      { sides: both, gain: 1 },
      { sides: both.slice(0, 1), gain: 1 },
    ],
    { sides: both, gain: 3.7 },
  ]

  it('are taken at the samples that are left when a part is thinned', () => {
    for (const by of [1, 2, 3, 4, 8, 16]) {
      for (const length of [0, 1, by + 1, 10 * by, 20 * by, 20 * by + 1, 733, 1024]) {
        for (const count of [1, 2, 3]) {
          const sides = Array.from({ length: count }, () => noise(length))
          const thin = thinned(sides, by)
          expect(thin).toHaveLength(count)
          sides.forEach((side, i) => {
            expect(differs(thin[i], thinnedPlainly(side, by))).toBe(0)
          })
        }
      }
    }
  })

  it('have the power of both sides in each of their bins', () => {
    for (const { sides, gain } of parts) {
      for (const lens of [
        { size: SIZE, pad: PAD, bins: BINS, gain },
        { size: 1024, pad: 1024, bins: 513, gain },
      ]) {
        const plain = looksPlainly(sides, lens)
        let seen = 0
        eachLook(sides, lens, (frame, power) => {
          seen += differs(power, plain[frame]) === 0 ? 1 : 0
        })
        expect(seen).toBe(framesOf(sides))
        expect(plain.filter((power) => power.every((each) => each === 0)).length).toBeGreaterThan(5)
      }
    }
  })

  it('have the tops that stand out of them, and none where they are noise', () => {
    for (const { sides, gain } of parts) {
      const [tops, plain] = [topsOf(sides, gain), topsPlainly(sides, gain)]
      expect(tops.frames).toBe(plain.frames)
      for (const row of ['start', 'hz', 'power'] as const) {
        expect(differs(tops[row], plain[row])).toBe(0)
      }
      const without = [...plain.start.slice(1)].filter((next, frame) => next === plain.start[frame])
      const silent = looksPlainly(sides, { gain }).filter((power) => power.every((p) => p === 0))
      expect(without.length).toBeGreaterThan(silent.length + 10)
      // A hum in noise is followed on.
      expect(plain.start[plain.frames]).toBeGreaterThan(plain.start[plain.frames - 8])
    }
  })

  /** The bins of a look whose powers are written down by hand, each with how much of it counts to the ear. */
  function binsBy(keeps: number): { bins: Bins; power: Float64Array; weights: Float64Array } {
    const weights = Float64Array.from({ length: BINS }, (_, k) => earAt((k * TONES_RATE) / PAD))
    const fft = new PairedFft(PAD, new Float64Array(SIZE), Bins.bytesFor(BINS, 0))
    return { bins: new Bins(fft, { weights, keeps, sums: 0 }), power: fft.silence(BINS), weights }
  }

  it('have a mean in which each of them counts for less than the one after it', () => {
    const plain = looksPlainly(both)
    for (const keeps of [0.9, 0.5]) {
      const { bins, power } = binsBy(keeps)
      const mean = new Float64Array(BINS)
      const seen = plain.filter((look) => {
        power.set(look)
        bins.takeIn()
        look.forEach((each, k) => (mean[k] = keeps * mean[k] + (1 - keeps) * each))
        return differs(bins.mean, mean) === 0
      })
      expect(seen).toHaveLength(plain.length)
    }
  })

  it('are noise by the last digit of all that is in them', () => {
    // The bins are added up in two halves, and that can end in another digit than one by one.
    const { bins, power, weights } = binsBy(0.9)
    const heard = (): number[] => [...power].map((each, k) => each * weights[k])
    const added = (row: readonly number[]): number => row.reduce((sum, each) => sum + each, 0)
    let [near, broad] = [0, 0]
    for (let turn = 0; turn < 300; turn += 1) {
      // Forty bins beside each other, the loudest of which is a twelfth of them all together.
      const loudest = 500 + (turn % 2)
      power.fill(0)
      power.set(noise(40).map(Math.abs), 480)
      power[loudest] = 0
      power[loudest] = added(heard()) / 11 / weights[loudest]
      power[loudest] *= 1 + (oneOf(5) - 2) * Number.EPSILON
      const [all, bar] = [added(heard()), 12 * heard()[loudest]]
      const inHalves = [0, 1].map((half) => added(heard().filter((_, k) => k % 2 === half)))
      if (all > bar === inHalves[0] + inHalves[1] > bar) continue
      near += 1
      broad += all > bar ? 1 : 0
      const its = new Noise(bins)
      bins.mean.fill(0)
      const without = Array.from({ length: 21 }, () => {
        bins.takeIn()
        return its.hasNoLine(power)
      })
      expect(without.at(-1)).toBe(all > bar)
    }
    expect(broad).toBeGreaterThan(9)
    expect(near - broad).toBeGreaterThan(9)
  })

  it('are as loud to the ear as their bins are', () => {
    const weight = Float64Array.from(
      { length: 513 },
      (_, k) => earAt((k * TONES_RATE) / 1024) / 1.5,
    )
    for (const { sides } of parts.slice(0, 2)) {
      const plain = looksPlainly(sides, { size: 1024, pad: 1024, bins: 513 })
      const loud = plain.map((power) => power.reduce((sum, each, k) => sum + each * weight[k], 0))
      expect(differs(powerToEar(sides), Float32Array.from(loud))).toBe(0)
    }
  })

  it('are added up over the stretches that are asked for', () => {
    const plain = looksPlainly(both)
    // Many at one time, some of them one frame long, and an odd number of bins as well as an even one.
    const inside = Array.from({ length: 60 }, () => {
      const [from, low] = [oneOf(plain.length - 1), oneOf(BINS - 50)]
      const to = Math.min(plain.length, from + 1 + oneOf(random() < 0.3 ? 1 : 40))
      return { from, to, low, high: low + 1 + oneOf(49) }
    })
    // What begins before the first look has that look at the least, and shares it out over all that was asked.
    const early = Array.from({ length: 20 }, (_, i) => ({ from: -3 * i - 5, to: 3 - 3 * i }))
    const asked = [...inside, ...early.map((each) => ({ ...each, low: 40, high: 90 }))]
    const means = new Map<number, Float64Array>()
    const adding = new Means(
      asked.map((each, i) => ({ ...each, then: (mean) => void means.set(i, mean) })),
    )
    topsOf(both, 1, { adding })
    expect(means.size).toBe(asked.length)
    asked.forEach(({ from, to, low, high }, i) => {
      const mean = Float64Array.from(
        { length: high - low },
        (_, k) =>
          plain
            .slice(Math.max(0, from), Math.max(1, to))
            .reduce((sum, power) => sum + power[low + k], 0) /
          (to - from),
      )
      expect(differs(means.get(i) ?? [], mean)).toBe(0)
    })
  })

  it('lead to the same lines where the tops are left out that nobody follows', () => {
    for (const { sides, gain } of parts) {
      const all = topsPlainly(sides, gain)
      const some = topsOf(sides, gain, { softest: SOFTEST })
      expect(some.hz.length).toBeLessThan(0.7 * all.hz.length)
      const lines = follow(some)
      expect(lines.length).toBeGreaterThan(40)
      expect(rowOf(lines)).toEqual(rowOf(followedPlainly(all)))
    }
  })

  it('lead to the same lines where a soft tone fades beside a loud one', () => {
    // One of the two is so low that an ear makes much more of one edge of its bin than of the
    // other. In the last pair the loud one lies in the middle of its bin and the soft one
    // halfway between two, so that nothing is to spare.
    for (const [loud, soft] of [
      [27.9, 1000],
      [1000, 30.7],
      [(512 * TONES_RATE) / PAD, (205.5 * TONES_RATE) / PAD],
    ]) {
      const as = Math.sqrt(earAt(loud) / earAt(soft))
      const side = Float32Array.from({ length: 4 * TONES_RATE }, (_, n) => {
        const sec = n / TONES_RATE
        const [one, other] = [loud, soft].map((hz) => Math.sin(2 * Math.PI * hz * sec))
        return 0.1 * one + 0.1 * as * 10 ** (-(40 + sec) / 20) * other
      })
      const lines = follow(topsOf([side], 1, { softest: SOFTEST }))
      expect(rowOf(lines)).toEqual(rowOf(followedPlainly(topsPlainly([side]))))
      // It is followed until it is 42 dB softer.
      expect(lines.filter(({ note }) => note.length > 60 && note.length < 100)).toHaveLength(1)
    }
  })
})

describe('the lines of a part', () => {
  /** Tops at so few places and of so few strengths that many pairs go together equally well, fewer than `most` in a look. */
  function crowded(frames: number, places: number, most = 9): Tops {
    const rows = Array.from({ length: frames }, () =>
      Array.from({ length: oneOf(most) }, () => 200 * 2 ** (oneOf(places) / 48)).sort(
        (a, b) => a - b,
      ),
    )
    let count = 0
    const start = [0, ...rows.map((row) => (count += row.length))]
    const hz = Float64Array.from(rows.flat())
    return { frames, start: Uint32Array.from(start), hz, power: hz.map(() => 10 ** -oneOf(4)) }
  }

  it('go on with the tops that go together with them best', () => {
    const few = Array.from({ length: 40 }, () => crowded(60, 1 + oneOf(30)))
    // And some with thousands of pairs in a look.
    for (const tops of [...few, crowded(20, 8, 90)]) {
      expect(rowOf(follow(tops))).toEqual(rowOf(followedPlainly(tops)))
    }
  })

  /** A line that wanders from a note, now and then by a step that is hardly one to another pitch. */
  function wandering(from: number, length: number, note: number): Line {
    const by = 0.2 * random()
    let here = note
    const notes = Float32Array.from({ length }, () => {
      const step = random() < 0.1 ? (0.66 + 0.1 * random()) * (random() < 0.5 ? -1 : 1) : 0
      here += step + by * (random() - 0.5)
      return here
    })
    return { from, note: notes, level: noise(length, 1).map((each) => 20 * each - 40) }
  }

  it('are cut where they leave their pitch', () => {
    const lines = Array.from({ length: 300 }, () => wandering(oneOf(50), 1 + oneOf(120), 60))
    const pieces = parted(lines)
    expect(pieces.length).toBeGreaterThan(lines.length + 100)
    expect(rowOf(pieces)).toEqual(rowOf(partedPlainly(lines)))
  })

  /** Some lines laid out, both ways. */
  function laidOut(lines: readonly Line[], frames: number): { grid: Grid; plain: Place[][] } {
    return { grid: new Grid(lines, frames), plain: laidPlainly(lines, frames) }
  }

  it('are laid out so that the loudest of each step of a frame is there', () => {
    const lines = Array.from({ length: 150 }, () => {
      const line = wandering(oneOf(80), 3 + oneOf(17), 20 + 100 * random() ** 3)
      // Many of them are as loud as each other.
      return { ...line, level: line.level.map((each) => Math.round(each / 10)) }
    })
    const { grid, plain } = laidOut(lines, 100)
    plain.forEach((places, frame) => {
      const [first, end] = [grid.from(frame, 0), grid.end(frame)]
      for (const row of ['cell', 'note', 'level'] as const) {
        const own = places.map((place) => place[row])
        expect([...grid[row].subarray(first, end)]).toEqual(own)
      }
      for (let turn = 0; turn < 20; turn += 1) {
        const [note, reach] = [18 + 112 * random() ** 3, random()]
        const at = Math.trunc((note - 20) * 10)
        const under = places.filter(({ cell }) => cell < at).length
        expect(grid.from(frame, at)).toBe(first + under)
        // What lies outside of all steps was laid at the first or the last of them.
        const near = places.filter(
          (place) =>
            Math.abs(place.cell - at) <= Math.ceil(10 * reach) &&
            Math.abs(place.note - note) <= reach,
        )
        const loudest = near.reduce<Place | undefined>(
          (most, place) => (most && most.level >= place.level ? most : place),
          undefined,
        )
        const found = grid.nearest(frame, note, reach)
        expect(found).toBe(loudest ? first + places.indexOf(loudest) : -1)
        const between = places.filter(
          (place) => place.cell >= at && place.note >= note && place.note <= note + 3,
        )
        expect(grid.between(frame, note, note + 3).map((x) => grid.note[x])).toEqual(
          between.map((place) => place.note),
        )
      }
      // The lowest and the highest are between themselves, and over the last step there is nothing.
      const notes = places.map(({ note }) => note)
      const all = grid.between(frame, Math.min(...notes), Math.max(...notes))
      expect(all.map((x) => grid.note[x])).toEqual(notes)
      expect(grid.from(frame, 1200)).toBe(end)
    })
  })

  /** Lines beside the partials of a note, each off by a little, with some that belong to nothing. */
  function beside(note: number, frames: number): Line[] {
    return Array.from({ length: 40 }, (_, i) => {
      const partial = 12 * Math.log2(1 + (i % 8))
      const off = i < 32 ? (random() - 0.5) * (random() < 0.5 ? 0.1 : 1.2) : 30 * random()
      const from = oneOf(frames - 10)
      const length = Math.min(frames - from, 1 + oneOf(60))
      return {
        from,
        note: Float32Array.from(noise(length, 0.03), (each) => note + partial + off + each),
        level: Float32Array.from(noise(length, 6), (each) => each - 20 - 90 * random()),
      }
    })
  }

  /** What is read of a note that is held from the second frame to the 60th, by plain loops: how far it is from its key, how far it swings and how strong it is. */
  function readPlainly(plain: readonly Place[][], key: number, about: number): number[] {
    const looked = { from: 5, to: 45, note: key }
    const off = besideKeyPlainly(plain, looked, about, { reach: 0.25, known: true })
    const note = key + (Number.isNaN(off) ? about : off)
    const swing = swingPlainly(plain, { from: 7, to: 56, note })
    return [note, swing, ...plain.slice(1, 90).map((places) => powerPlainly(places, note))]
  }

  it('say how high a note is, how far it swings and how strong it is', () => {
    const held = { atSec: 2 * TONE_FRAME, durSec: 58 * TONE_FRAME }
    let elsewhere = 0
    for (let turn = 0; turn < 60; turn += 1) {
      const key = 40 + oneOf(30)
      const lines = beside(key + 0.3 * (random() - 0.5), 90)
      // In the last of them there is one line, and that for one look: it says nothing.
      if (turn === 59) lines.splice(0, 40, wandering(20, 1, key + 0.1))
      const { grid, plain } = laidOut(lines, 90)
      const [reading] = readingsOf(grid, [{ ...held, note: key }])
      expect([reading.note, reading.wide, ...reading.power]).toEqual(readPlainly(plain, key, 0))
      elsewhere += reading.note === key ? 0 : 1
    }
    expect(elsewhere).toBeGreaterThan(40)
  })

  it('say how high a note is where as much speaks for a place over its key as for one under it', () => {
    const held = { atSec: 2 * TONE_FRAME, durSec: 58 * TONE_FRAME }
    let under = 0
    for (let turn = 0; turn < 60; turn += 1) {
      const [key, off] = [40 + oneOf(30), (6 + oneOf(10)) / 64]
      const lines = [0, 12, 24, 36].map((partial) => ({
        from: 0,
        note: Float32Array.from({ length: 90 }, (_, i) => key + partial + (i % 2 ? off : -off)),
        level: new Float32Array(90).fill(-20 * random()),
      }))
      const { grid, plain } = laidOut(lines, 90)
      const [{ note }] = readingsOf(grid, [{ ...held, note: key }])
      expect(note).toBe(readPlainly(plain, key, 0)[0])
      under += note < key ? 1 : 0
    }
    // The last digit of what is said for either says which it is.
    expect(under).toBeGreaterThan(0)
    expect(under).toBeLessThan(60)
  })

  it('say where all notes of a part lie, once there are three of them', () => {
    for (let turn = 0; turn < 20; turn += 1) {
      // Each in 90 frames of its own, all of them too high by about the same.
      const lies = 0.2 * random()
      const keys = [40, 47, 55, 62].map((key) => key + oneOf(5))
      const lines = keys.flatMap((key, i) =>
        beside(key + lies, 90).map((line) => ({ ...line, from: 90 * i + line.from })),
      )
      const { grid, plain } = laidOut(lines, 90 * keys.length)
      const own = keys.map((_, i) => plain.slice(90 * i, 90 * (i + 1)))
      const alone = keys.map((note, i) =>
        besideKeyPlainly(own[i], { from: 5, to: 45, note }, 0, { reach: 0.6, known: false }),
      )
      const place = middlePlainly(alone.filter((off) => !Number.isNaN(off)))
      const given = keys.map((note, i) => ({
        ...{ atSec: (90 * i + 2) * TONE_FRAME, durSec: 58 * TONE_FRAME, note },
      }))
      const read = readingsOf(grid, given).map(({ note, wide }) => [note, wide])
      expect(read).toEqual(keys.map((key, i) => readPlainly(own[i], key, place).slice(0, 2)))
    }
  })
})
