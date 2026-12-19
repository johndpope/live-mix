// Notes that somebody holds, whole: a beginning that is too soft to be read, one
// that was read in pieces, a bow that turns, a note that turns over into its
// octave. They are made by arithmetic, so it is known where each begins. What was
// read of them is given as a hand would write it down.

import { describe, expect, it } from 'vitest'

import { hertz, laid, noise, RATE } from '../../__tests__/fixtures/made-audio'
import { type NoteHeard } from '../../playing'
import { type Moment } from '../begins'
import { heldIn } from '../held-notes'

/** A note that goes on evenly, with a gain drawn over it by the second. */
function bowed(key: number, seconds: number, gainAt: (sec: number) => number = () => 1) {
  const step = (2 * Math.PI * hertz(key)) / RATE
  return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
    const at = i / RATE
    const ends = Math.min(1, at / 0.03, (seconds - at) / 0.05)
    const wave = [1, 2, 3, 4].reduce((sum, n) => sum + Math.sin(n * step * i + n) / n, 0)
    return 0.1 * ends * gainAt(at) * wave
  })
}

/** What comes on for so many seconds, as slowly at first as a bow or a breath does. */
const comesOn =
  (seconds: number) =>
  (at: number): number =>
    Math.sin((Math.PI / 2) * Math.min(1, at / seconds)) ** 2

/** So many dB softer from one second to another, over 20 ms on either side of them. */
const dip =
  (db: number, from: number, to: number) =>
  (at: number): number =>
    10 ** ((-db * Math.max(0, Math.min(1, (at - from) / 0.02, (to - at) / 0.02))) / 20)

const note = (key: number, atSec: number, endSec: number): NoteHeard => ({
  ...{ note: key, atSec, endSec, sure: 0.9, levelDb: 0 },
})
const struck = (atSec: number, ...keys: readonly number[]): Moment => ({
  ...{ atSec, isStruck: true, notes: keys.map((key) => ({ note: key, sure: 0.9 })) },
})

/** The strokes that are found, each as its second and its keys. */
function found(
  sounds: Parameters<typeof laid>[1],
  notes: readonly NoteHeard[],
  moments: readonly Moment[] = notes.map((one) => struck(one.atSec, one.note)),
) {
  const mix = laid(8, [[0, noise(8, 0.0003)], ...sounds])
  return heldIn(notes, moments, { mix, sampleRate: RATE })
}
const secondsOf = (strokes: readonly { readonly atSec: number }[]): number[] =>
  strokes.map(({ atSec }) => atSec)

describe('where a held note begins', () => {
  it('is where its tones come up, and not where it is loud enough to be read', () => {
    // It is 40 dB under its level after 6.4 % of the time that it comes on for: sin² of a hundredth.
    const strokes = found(
      [
        [0.5, bowed(69, 1.5)],
        [4, bowed(64, 3, comesOn(1.4))],
      ],
      [note(69, 0.5, 2), note(64, 4.5, 7)],
    )
    expect(strokes).toHaveLength(2)
    expect(strokes[0].atSec).toBe(0.5)
    expect(strokes[1].atSec).toBeGreaterThan(4)
    expect(strokes[1].atSec).toBeLessThan(4.13)
  })

  it('is not before the note that it comes out of is over', () => {
    const [, second] = found(
      [
        [0.5, bowed(69, 2.5)],
        [2.9, bowed(76, 3, comesOn(1))],
      ],
      [note(69, 0.5, 3.1), note(76, 3.4, 5.9)],
    )
    expect(second.atSec).toBeGreaterThan(2.95)
    expect(second.atSec).toBeLessThan(3.05)
  })

  it('is not before that either where nobody read any note for a moment', () => {
    // The first goes on until 3 s under the second, which begins at 2.9 s.
    for (const read of [2.7, 2.8]) {
      const [, second] = found(
        [
          [0.5, bowed(69, 2.5)],
          [2.9, bowed(76, 3, comesOn(0.1))],
        ],
        [note(69, 0.5, read), note(76, 3.15, 5.9)],
      )
      expect(Math.abs(second.atSec - 3), `read until ${read} s`).toBeLessThan(0.03)
    }
  })

  it('is no more than a tenth of a second late where the one before it rings on in the room', () => {
    // That one is let go at 3 s and gets 20 dB softer in a second, and the next one is there at once.
    const rings = (at: number): number => 10 ** -Math.max(0, at - 2.5)
    for (const read of [3.05, 3.4]) {
      const [, second] = found(
        [
          [0.5, bowed(69, 4.5, rings)],
          [3, bowed(76, 3)],
        ],
        [note(69, 0.5, 3), note(76, read, 5.9)],
      )
      expect(second.atSec, `read at ${read} s`).toBeGreaterThan(2.97)
      expect(second.atSec, `read at ${read} s`).toBeLessThan(3.12)
    }
  })

  it('is not in the quiet that it was read in', () => {
    const [only, ...others] = found([[3, bowed(60, 4)]], [note(60, 1, 7)])
    expect(others).toEqual([])
    expect(only.atSec).toBeGreaterThan(2.9)
    expect(only.atSec).toBeLessThan(3.02)
  })

  it('is where the first of its pieces begins, where that is soft and over soon', () => {
    // 14 dB under the note for 0.3 s, a dip, and then the note.
    const soft = (at: number): number =>
      (at < 0.35 ? 10 ** (-14 / 20) : 1) * dip(12, 0.26, 0.35)(at)
    const pieces = [struck(2.05, 62), struck(2.27, 62), struck(2.36, 62)]
    const strokes = found([[2, bowed(62, 4, soft)]], [note(62, 2.05, 6)], pieces)
    expect(strokes).toHaveLength(1)
    expect(strokes[0].atSec).toBeGreaterThan(1.95)
    expect(strokes[0].atSec).toBeLessThan(2.06)
  })
})

describe('a bow that turns', () => {
  const turning = (db: number) => [[1, bowed(66, 5, dip(db, 2, 2.1))]] as const

  it('begins another stroke of the same note, whether anybody read one there or not', () => {
    for (const moments of [[struck(1, 66), struck(3.12, 66)], [struck(1, 66)]]) {
      const strokes = found(turning(12), [note(66, 1, 6)], moments)
      expect(strokes).toHaveLength(2)
      expect(Math.abs(strokes[1].atSec - 3.1)).toBeLessThan(0.05)
      expect(strokes.map(({ fromMiddle = false }) => fromMiddle)).toEqual([false, true])
    }
  })

  it('is none where the note only swells, with no stroke heard there', () => {
    // It sinks by 9 dB and comes back, each over a fifth of a second.
    const swells = (at: number): number =>
      10 ** ((-9 * Math.max(0, 1 - Math.abs(at - 2.2) / 0.2)) / 20)
    expect(secondsOf(found([[1, bowed(66, 5, swells)]], [note(66, 1, 6)]))).toEqual([1])
    const heard = [struck(1, 66), struck(3.2, 66)]
    expect(found([[1, bowed(66, 5, swells)]], [note(66, 1, 6)], heard)).toHaveLength(2)
  })

  it('is none where the note sinks far and comes back over more than two seconds', () => {
    // 17 dB in 1.2 s, and as long back up, with the least of a vibrato over it.
    const valley = (at: number): number =>
      10 ** ((-14 * Math.max(0, 1.2 - Math.abs(at - 2.2)) + Math.sin(2 * Math.PI * 5.5 * at)) / 20)
    expect(secondsOf(found([[1, bowed(66, 5, valley)]], [note(66, 1, 6)]))).toEqual([1])
  })

  it('is none that a vibrato makes, nor a stroke that was heard where nothing gets softer', () => {
    const swings = (at: number): number => 10 ** ((3 * Math.sin(2 * Math.PI * 5.5 * at)) / 20)
    const moments = [struck(1, 66), struck(3.1, 66)]
    expect(secondsOf(found([[1, bowed(66, 5, swings)]], [note(66, 1, 6)], moments))).toEqual([1])
    expect(secondsOf(found(turning(0), [note(66, 1, 6)], moments))).toEqual([1])
  })

  it('is none where it is hardly louder after that than there', () => {
    // 8 dB softer for a tenth of a second, back for two of them, and then 6 dB softer for good.
    const sinks = (at: number): number => dip(8, 2, 2.1)(at) * (at < 2.3 ? 1 : 10 ** (-6 / 20))
    const moments = [struck(1, 66), struck(3.1, 66)]
    expect(secondsOf(found([[1, bowed(66, 5, sinks)]], [note(66, 1, 6)], moments))).toEqual([1])
    expect(found(turning(8), [note(66, 1, 6)], moments)).toHaveLength(2)
  })
})

describe('a note that is struck again and again', () => {
  it('is as many strokes, however fast they come', () => {
    // Each comes up in 8 ms and is 16 dB down when the next one is struck, a fifth of a second later.
    const again = (at: number): number => {
      const into = (at + 1e-9) % 0.2
      return Math.min(1, into / 0.008) * 10 ** ((-80 * into) / 20)
    }
    const strokes = found([[1, bowed(66, 3, again)]], [note(66, 1, 4)], [struck(1, 66)])
    expect(strokes).toHaveLength(15)
    strokes.forEach(({ atSec }, i) => {
      expect(Math.abs(atSec - (1 + 0.2 * i)), `stroke ${i}`).toBeLessThan(0.025)
    })
  })

  it('is told from one note with a vibrato that is nearly as deep', () => {
    const swings = (at: number): number => 10 ** ((7 * Math.sin(2 * Math.PI * 5.5 * at)) / 20)
    expect(secondsOf(found([[1, bowed(66, 5, swings)]], [note(66, 1, 6)]))).toEqual([1])
  })
})

describe('a note that turns over into its octave and comes back', () => {
  /** A breath over a long pipe: the first tone and the third so many dB under the second and the fourth, which stay as they are. */
  const blown = (seconds: number, underAt: (sec: number) => number): Float32Array => {
    const step = (2 * Math.PI * hertz(60)) / RATE
    return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
      const at = i / RATE
      const uneven = Math.sin(step * i) + 0.1 * Math.sin(3 * step * i + 1)
      const even = Math.sin(2 * step * i + 2) + 0.2 * Math.sin(4 * step * i + 3)
      const ends = Math.min(1, at / 0.03, (seconds - at) / 0.05)
      return 0.1 * ends * (10 ** (-underAt(at) / 20) * uneven + even)
    })
  }

  it('is over where the tones of the note itself sink far under those of its octave, though they are there still', () => {
    // With a vibrato or without one.
    for (const by of [0, 4]) {
      const under = (at: number): number =>
        at > 1.5 && at < 2.1 ? 14 + by * Math.sin(2 * Math.PI * 5.5 * at) : 4
      const [first, second, ...others] = found([[1, blown(5, under)]], [note(60, 1, 6)])
      expect(others).toEqual([])
      expect(first.atSec).toBe(1)
      expect(Math.abs((first.endSec ?? 0) - 2.5)).toBeLessThan(0.08)
      expect(Math.abs((second?.atSec ?? 0) - 3.1)).toBeLessThan(0.08)
    }
  })

  it('is one note as long as they only swing, sink for a moment, or lie so far under those all the time', () => {
    const swings = (at: number): number => 8 + 9 * Math.sin(2 * Math.PI * 5.5 * at)
    // One that begins with more of its own tone than it goes on with has not turned over either.
    const settles = (at: number): number => (at < 0.5 ? 4 : 14)
    const flickers = (at: number): number => (at > 1.5 && at < 1.65 ? 14 : 4)
    for (const under of [swings, () => 14, settles, flickers]) {
      const strokes = found([[1, blown(5, under)]], [note(60, 1, 6)])
      expect(strokes.map(({ atSec, endSec }) => [atSec, endSec])).toEqual([[1, undefined]])
    }
  })

  it('is two strokes, and the first is over where it turns', () => {
    const [first, second, ...others] = found(
      [
        [1, bowed(60, 1)],
        [1.97, bowed(72, 0.6)],
        [2.54, bowed(60, 4)],
      ],
      [note(60, 1, 6.5)],
    )
    expect(others).toEqual([])
    expect(first.atSec).toBe(1)
    expect(Math.abs((first.endSec ?? 0) - 2)).toBeLessThan(0.06)
    expect(Math.abs(second.atSec - 2.55)).toBeLessThan(0.06)
    expect(second.endSec).toBeUndefined()
  })
})

describe('what else was struck in the recording', () => {
  it('stays where it lies beside the notes, and is part of one where it lies in it', () => {
    const knocks = [struck(0.4), struck(3), struck(7)]
    const moments = [...knocks, struck(1, 69)]
    const strokes = found([[1, bowed(69, 4)]], [note(69, 1, 5)], moments)
    expect(secondsOf(strokes)).toEqual([0.4, 1, 7])
    expect(strokes.map(({ notes }) => notes.length)).toEqual([0, 1, 0])
  })
})
