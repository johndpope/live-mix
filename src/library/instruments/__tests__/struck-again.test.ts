// Notes that begin once more a moment after they began. What is struck, when and
// how loud is known from the making of each take.

import { describe, expect, it, vi } from 'vitest'

import { laid, noise, RATE, shaped, tick, tone } from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { type Moment, type Recorded } from '../begins'
import { type FoundStroke, strokesIn } from '../strokes'
import { strikesIn } from '../struck-again'
import { bar, type Bar } from './made-bars'
import { pluck, type Pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 120_000 })

const found = (audio: Float32Array): readonly FoundStroke[] =>
  strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE)).strokes

/** From when to when a stroke is cut, in seconds. */
const cutOf = (strokes: readonly FoundStroke[], key: number): readonly [number, number][] =>
  strokes.flatMap(({ kept }) =>
    kept?.key === key ? [[kept.stroke.from / RATE, kept.stroke.to / RATE]] : [],
  )

/** A string that is stopped after so many seconds. */
const stopped = (one: Pluck, seconds: number): Float32Array =>
  shaped(pluck(one, seconds), (sec) => Math.min(1, (seconds - sec) / 0.02))

describe('a note that is plucked over a string that still rings', () => {
  // The finger of the left hand lands a tenth of a second before the pluck. It pushes the string
  // that rings, and the note it lands on sounds a little, 24 dB under what is plucked then.
  const [RANG, LANDS, PLUCKED] = [2.4, 3.5, 3.6]
  const audio = laid(9.2, [
    [0.4, stopped({ key: 62, seed: 1 }, 2)],
    [
      RANG,
      stopped(
        {
          ...{ key: 66, db: -3, rings: 6, seed: 2 },
          pushed: (sec) => 300 * Math.max(0, sec - (LANDS - RANG)),
        },
        PLUCKED + 0.02 - RANG,
      ),
    ],
    [LANDS, stopped({ key: 69, db: -23, seed: 5 }, PLUCKED + 0.005 - LANDS)],
    [PLUCKED, stopped({ key: 69, db: 1, seed: 3 }, 2.8)],
    [6.5, stopped({ key: 67, seed: 4 }, 2.6)],
  ])
  const strokes = found(audio)

  it('begins with its own pluck and is on its note from there', () => {
    const [[from] = [0]] = cutOf(strokes, 69)
    expect(Math.abs(from - PLUCKED)).toBeLessThan(0.012)
    const own = strokes.find(({ kept }) => kept?.key === 69)
    expect(Math.abs(own?.kept?.startsOff ?? 99)).toBeLessThan(5)
    expect(strokes.map(({ left }) => left)).not.toContain('slides')
  })

  it('leaves the one before it as it was, up to where the finger lands', () => {
    const [[from, to] = [0, 0]] = cutOf(strokes, 66)
    expect(Math.abs(from - RANG)).toBeLessThan(0.012)
    expect(to).toBeLessThan(LANDS)
    expect(to).toBeGreaterThan(LANDS - 0.05)
  })

  it('has nothing in it of a string that was stopped before, though its own was plucked in between', () => {
    const row = laid(2.4, [
      [0.3, stopped({ key: 41, db: -2 }, 0.29)],
      [0.6, stopped({ key: 40 }, 0.29)],
      [0.9, pluck({ key: 40, db: -2, seed: 5 }, 1.4)],
    ])
    const last = found(row).at(-1)
    expect(last?.atSec).toBeCloseTo(0.9, 1)
    expect(last?.kept?.key).toBe(40)
    expect(last?.kept?.rest.before).toBeLessThan(-40)
  })

  it('is counted once', () => {
    expect(strokes).toHaveLength(4)
  })
})

/** Bars that are struck one after another, each stopped as the next is struck unless it is told to ring on. */
const struck = (bars: readonly (Bar & { readonly at: number })[], seconds: number): Float32Array =>
  laid(
    seconds,
    bars.map(({ at, stopped: until, ...one }, i) => {
      const next = until ?? (bars[i + 1]?.at ?? seconds) - at + 0.02
      return [at, bar({ ...one, seed: i + 1, stopped: next }, Math.min(3, next + 0.03))] as const
    }),
  )

describe('a bar that is struck twice', () => {
  const TWICE = 2.75
  /** One is struck while another rings on far under it, and once more in quiet, where a second stroke follows. */
  const played = (after: number, db: number): Float32Array =>
    struck(
      [
        { key: 76, db: -4, at: 0.3, stopped: 0.95 },
        { key: 78, at: 0.9 },
        { key: 73, at: 1.5 },
        { key: 69, at: 2.1 },
        { key: 78, at: TWICE, stopped: 0.67 },
        { key: 78, db, at: TWICE + after },
        { key: 71, at: 3.4 },
        { key: 74, at: 4 },
      ],
      5.6,
    )

  it.each([
    [0.15, -4],
    [0.16, 0],
    [0.18, -3],
    [0.2, -5],
  ])('ends where it is struck again, %s s later and at %s dB', (after, db) => {
    const strokes = found(played(after, db))
    for (const [from, to] of cutOf(strokes, 78)) {
      const isOver = to < TWICE + after || from > TWICE + after - 0.012
      expect(isOver, `${from} to ${to}`).toBe(true)
    }
    // The longer one that has nothing else in it is the one that is played.
    const [[from, to] = [0, 0]] = cutOf(strokes, 78)
    expect(from).toBeCloseTo(0.9, 1)
    expect(to - from).toBeGreaterThan(0.55)
  })

  /** Six bars, each struck once, and after so many seconds a little harder. */
  const eachTwice = (after: number): readonly FoundStroke[] => {
    const twice = [72, 75, 80, 83, 76, 78].flatMap((key, i) => [
      { key, db: -4, rings: 3, at: 0.3 + 1.1 * i, stopped: 1.08 },
      { key, rings: 3, at: 0.3 + 1.1 * i + after, stopped: 1.08 - after },
    ])
    return found(struck(twice, 7.4))
  }

  // The tones of a bar are no partials of its note, so those of the first stroke look like another note.
  it('has nothing of another note in it where it is struck once more, though its own tones still sound', () => {
    const [first] = eachTwice(0.1).flatMap(({ kept }) => (kept?.key === 72 ? [kept] : []))
    expect(first?.stroke.from).toBeGreaterThan(0.38 * RATE)
    expect(first?.rung).toBe(false)
    expect(first?.rest.all).toBeLessThan(-30)
  })

  it('has nothing of another note in it either where each of its two strokes was read as a note', () => {
    const kept = eachTwice(0.2).flatMap((one) => (one.kept ? [one.kept] : []))
    expect(kept.map(({ key }) => key)).toEqual([72, 75, 80, 83, 76, 78])
    expect(kept.filter(({ rung, rest }) => rung || rest.all > -30)).toEqual([])
  })

  it('is struck both times where the second stroke is a little louder: that is no pluck after a finger', () => {
    const twice = laid(2, [
      [0.3, bar({ key: 78, db: -4 }, 1.5)],
      [0.45, bar({ key: 78, db: -2, seed: 3 }, 1.3)],
    ])
    const strikes = strikesIn([struckAt(78)], recorded(twice))
    expect(strikes.map(({ isStruck }) => isStruck)).toEqual([true, true])
  })

  it('is taken as a whole where each of its strokes is struck again, and that is known', () => {
    // Three rolls: each stroke comes a tenth of a second after the one before.
    const rolls = [79, 74, 77].flatMap((key, i) =>
      Array.from({ length: 15 }, (_, n) => ({
        ...{ key, rings: 0.8, stopped: 1.52 - 0.1 * n },
        at: 0.3 + 1.5 * i + 0.1 * n,
      })),
    )
    const strokes = found(struck(rolls, 4.9))
    for (const [i, key] of [79, 74, 77].entries()) {
      const [[from, to] = [0, 0]] = cutOf(strokes, key)
      expect(from, `${key}`).toBeGreaterThan(0.25 + 1.5 * i)
      expect(to - from, `${key}`).toBeGreaterThan(1)
      expect(strokes.find(({ kept }) => kept?.key === key)?.kept?.isRolled, `${key}`).toBe(true)
    }
  })
})

describe('a note that is struck again and again over another that rings on', () => {
  it('has that one in it from the first stroke to the last, and none of its own strokes hides it', () => {
    const audio = laid(7, [
      [0.4, pluck({ key: 44, rings: 7 }, 6)],
      ...Array.from({ length: 7 }, (_, i) => {
        const one = pluck({ key: 69, rings: 2, db: -3, seed: i + 1 }, 2)
        return [1.2 + 0.125 * i, one] as const
      }),
      [2.275, pluck({ key: 53, rings: 4, db: -6 }, 4)],
    ])
    const last = found(audio).find(({ atSec }) => Math.abs(atSec - 1.95) < 0.03)
    expect(last?.kept?.key).toBe(69)
    expect(last?.kept?.rung).toBe(false)
  })
})

const recorded = (mix: Float32Array): Recorded => ({
  ...{ channels: [mix], bare: [mix] },
  ...{ mix, sampleRate: RATE },
})

/** A moment three tenths of a second into a take, at which one note is struck. */
const struckAt = (note: number): Moment => ({
  ...{ atSec: 0.3, isStruck: true },
  notes: [{ note, sure: 0.9 }],
})

describe('a note that begins only once', () => {
  /** A note between two others, with whatever is laid over it, and where it is cut. */
  const cutWith = (
    over: readonly (readonly [number, Float32Array, number?])[],
  ): readonly [number, number][] =>
    cutOf(
      found(
        laid(7, [
          [0.2, stopped({ key: 48, seed: 1 }, 1)],
          [1.3, stopped({ key: 62, seed: 2 }, 3.2)],
          ...over,
          [4.5, stopped({ key: 55, seed: 3 }, 2.2)],
        ]),
      ),
      62,
    )

  it.each([
    ['another string beats with it', [[1.3, stopped({ key: 62, cents: 5, seed: 4 }, 3.2)]]],
    ['it swells', [[1.5, shaped(stopped({ key: 62, seed: 5 }, 3), (sec) => Math.min(1, sec))]]],
    ['a finger moves on the string', [[1.6, shaped(noise(0.05, 0.05), (s) => 1 - s / 0.05)]]],
    ['a hat is struck', [[1.55, tick(0.08, 0.1)]]],
    ['an echo of it comes back', [[1.65, stopped({ key: 62, db: -9, seed: 2 }, 2.8)]]],
  ] as const)('is one stroke, though %s', (_what, over) => {
    const cut = cutWith(over)
    expect(cut).toHaveLength(1)
    const [[from, to]] = cut
    expect(from).toBeCloseTo(1.3, 1)
    expect(to - from).toBeGreaterThan(3)
  })

  it('is one stroke where the rumble of a room swells, whose waves are as steep as a soft stroke', () => {
    const mix = tone(3, 31, [
      [1, 0.1],
      [1.08, 0.1],
      [1.15, 0.07],
    ])
    const moment = { atSec: 0, isStruck: true, notes: [{ note: 22, sure: 0.8 }] }
    expect(strikesIn([moment], recorded(mix))).toEqual([moment])
  })

  it.each([69, 74, 81])(
    'is one stroke where another string is struck that shares partials, key %s',
    (key) => {
      const over = laid(2, [
        [0.3, stopped({ key: 62, seed: 2 }, 1.6)],
        [0.8, stopped({ key, seed: 4 }, 1)],
      ])
      expect(strikesIn([struckAt(62)], recorded(over))).toEqual([struckAt(62)])
    },
  )

  it('is one stroke where a shaker is struck with it and once more, which is like what began', () => {
    // Of a shaker hardly more is heard than the highs.
    const highs = noise(0.09, 0.3).map((value, i, all) => value - (all[i - 1] ?? 0))
    const shaker = shaped(highs, (sec) => 1 - sec / 0.09)
    const string = stopped({ key: 62, seed: 2 }, 1.6)
    const moment = struckAt(62)
    const beside = laid(2, [
      [0.3, string],
      [0.3, shaker],
      [0.8, shaker],
    ])
    expect(strikesIn([moment], recorded(beside))).toEqual([moment])
    // Where the string is struck with it, it is struck once more.
    const both = laid(2.5, [
      [0, beside],
      [0.8, string],
    ])
    expect(strikesIn([moment], recorded(both))).toHaveLength(2)
  })
})
