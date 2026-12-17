// A recording of a struck string that somebody cut while it was still ringing,
// and the many that end as they should.

import { describe, expect, it } from 'vitest'

import { stopOf } from '../stop'
import { cut, RATE, struck, together } from './strings'

const sec = (seconds: number): number => Math.round(seconds * RATE)
const stopIn = (channels: readonly Float32Array[]) => stopOf(channels, RATE)
const string = struck({ hz: 110, seconds: 5, falls: 7 })

/** The same sound with a gain drawn over it, by the seconds from its start. */
const drawn = (channels: readonly Float32Array[], gainAt: (at: number) => number) =>
  channels.map((channel) => channel.map((value, i) => value * gainAt(i / RATE)))

describe('a recording that stops while it still sounds', () => {
  it('is seen, with where it stops', () => {
    for (const hz of [27.5, 110, 440, 1760]) {
      const stop = stopIn(cut(struck({ hz, seconds: 3, falls: 7 }), 3))
      expect(stop?.held, `${hz}`).toBe(false)
      // Just before its end: a short fade over the last moments is part of the stop.
      expect(stop?.at, `${hz}`).toBeLessThanOrEqual(sec(3))
      expect(stop?.at, `${hz}`).toBeGreaterThan(sec(2.95))
    }
  })

  it('is one whatever silence comes after it', () => {
    const three = cut(string, 3)
    const at = stopIn(three)?.at
    const longer = three.map((channel) =>
      Float32Array.from([...channel, ...new Float32Array(9000)]),
    )
    expect(stopIn(longer)?.at).toBe(at)
  })

  it('is one where the edge was taken off, and it stops before that', () => {
    const softened = drawn(cut(string, 3), (at) => Math.min(1, (3 - at) / 0.015))
    const stop = stopIn(softened)
    expect(stop?.at).toBeLessThanOrEqual(sec(3 - 0.015))
    expect(stop?.at).toBeGreaterThan(sec(2.9))
  })

  it('is one while two strings beat, so that it is as loud at its end as long before', () => {
    // Most of it is gone in half a second. What rings on is two strings that are against each other at 1.3 s.
    const early = struck({ hz: 261.6, seconds: 3, falls: 90 })
    const [one, other] = [0, 2.55].map((cents) =>
      struck({ hz: 261.6, seconds: 3, falls: 1, level: 0.02, cents, duller: 12 }),
    )
    const [near, far] = [1.2, 2.9].map((at) =>
      [one, other].map((string) => string[0].slice(sec(at), sec(at + 0.05))),
    )
    const both = ([a, b]: Float32Array[]) =>
      a.reduce((sum, value, i) => sum + (value + b[i]) ** 2, 0)
    expect(both(far)).toBeGreaterThan(10 * both(near))
    const stop = stopIn(together(early, together(one, other)))
    // It is still said to have died away, and not to have been held.
    expect(stop?.held).toBe(false)
  })

  it('is none where it was faded out', () => {
    for (const over of [0.06, 0.3, 2]) {
      expect(
        stopIn(drawn(cut(string, 3), (at) => Math.min(1, (3 - at) / over))),
        `${over}`,
      ).toBeUndefined()
      const round = (at: number): number => Math.sin((Math.PI / 2) * Math.min(1, (3 - at) / over))
      expect(stopIn(drawn(cut(string, 3), (at) => round(at) ** 2)), `${over}`).toBeUndefined()
    }
  })

  it('is none where it was damped, or rang until nothing was left of it', () => {
    const damped = drawn(string, (at) => (at < 2 ? 1 : 10 ** (-(at - 2) * 15)))
    expect(stopIn(cut(damped, 2.4))).toBeUndefined()
    expect(stopIn(struck({ hz: 110, seconds: 5, falls: 14 }))).toBeUndefined()
  })

  it('is none where it is silent again and again, as what a gate opens and shuts is', () => {
    // Open for three quarters of every quarter second, and shut to nothing or to what a room leaves of it.
    for (const left of [0, 0.01, 0.02]) {
      const gated = drawn(cut(string, 3), (at) => (at % 0.25 < 0.19 ? 1 : left))
      expect(stopIn(cut(gated, 2.94)), `${left}`).toBeUndefined()
    }
    // An echo comes back once. One slip of a program is shorter, and no silence that anybody meant.
    const without = (seconds: number) =>
      drawn(cut(string, 3), (at) => (at > 2 && at < 2 + seconds ? 0.01 : 1))
    expect(stopIn(without(0.12))).toBeUndefined()
    expect(stopIn(without(0.055))).toBeDefined()
    // What was heard before it was struck says nothing of how it ends.
    const knocks = drawn(string, (at) => (at < 0.05 ? 0.02 : at < 0.3 ? 0 : 1))
    expect(stopIn(cut(knocks, 3))).toBeDefined()
    // Two strings that beat come to rest for a moment as well, but not so far.
    const [one, other] = [0, 3].map((cents) =>
      struck({ hz: 1000, seconds: 3, falls: 5, cents, partials: 1, level: 0.1 + 0.02 * cents }),
    )
    expect(stopIn(together(one, other))).toBeDefined()
  })

  it('can have been held where it has hardly got softer, and else not', () => {
    const held = (channels: readonly Float32Array[]) => stopIn(channels)?.held
    expect(held(struck({ hz: 220, seconds: 3, falls: 0 }))).toBe(true)
    // One that is struck, comes to rest 9 dB softer, and is held there.
    const settles = drawn(
      struck({ hz: 220, seconds: 3, falls: 0 }),
      (at) => 0.35 + 0.65 * 0.001 ** at,
    )
    expect(held(settles)).toBe(true)
    // One that swells, and is a little softer at its end.
    const swells = struck({ hz: 220, seconds: 3, falls: 0 })
    const bow = (at: number): number => Math.min(1, 0.2 + at) * (1 - 0.1 * at)
    expect(held(drawn(swells, bow))).toBe(true)
    // A string that has fallen some 9 dB, and the same one after 4.
    expect(held(cut(string, 1.2))).toBe(false)
    expect(held(cut(string, 0.5))).toBe(true)
  })

  it('is none in what is too short to say, or has no sound in it', () => {
    const quick = struck({ hz: 440, seconds: 1, falls: 130, partials: 1 })
    expect(stopIn(cut(quick, 0.25))).toBeDefined()
    expect(stopIn(cut(quick, 0.15))).toBeUndefined()
    expect(stopIn(cut(quick, 0.05))).toBeUndefined()
    expect(stopIn([new Float32Array(sec(3)), new Float32Array(sec(3))])).toBeUndefined()
    expect(stopIn([new Float32Array(0)])).toBeUndefined()
  })
})
