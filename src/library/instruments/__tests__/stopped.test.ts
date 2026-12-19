// Where a hand stopped a note of a take, soon after it was struck or right before
// the next one. Each is made so that it is known when, and so is what dies away
// by itself.

import { describe, expect, it } from 'vitest'

import { hertz, laid, RATE, shaped, thump, tone } from '../../__tests__/fixtures/made-audio'
import { levelsOf } from '../../hear/level'
import { stoppedIn } from '../stopped'
import { pluck } from './made-plucks'

const stoppedAt = (audio: Float32Array, key: number): number | undefined =>
  stoppedIn(levelsOf([audio], audio.length, RATE), hertz(key))

/** A string of a key with a finger on it from some second on, which makes it 60 dB softer in so many seconds. */
const stopped = (key: number, from: number, seconds: number, long: number): Float32Array =>
  shaped(pluck({ key, rings: 9 }, long), (at) =>
    at < from ? 1 : 10 ** ((-3 * (at - from)) / seconds),
  )

describe('where a hand stopped a note', () => {
  it('is found however soon that was after it was struck, and however soon the next one comes', () => {
    for (const key of [40, 57, 76]) {
      for (const from of [0.15, 0.3, 0.8]) {
        for (const seconds of [0.05, 0.25]) {
          const off = (stoppedAt(stopped(key, from, seconds, from + 0.2), key) ?? NaN) - from
          expect(Math.abs(off), `${key}, ${from} s, ${seconds} s`).toBeLessThan(0.03)
        }
      }
    }
  })

  it('is nowhere in what dies away by itself, however fast', () => {
    // In the last of them it is 10 dB softer every 50 ms, all the way down.
    for (const rings of [9, 3, 1, 0.6, 0.3]) {
      for (const key of [40, 76]) {
        expect(stoppedAt(pluck({ key, rings }, 1.5), key), `${key}, ${rings} s`).toBeUndefined()
      }
    }
    expect(stoppedAt(laid(1, [[0, thump(160, 52, 0.6)]]), 32)).toBeUndefined()
  })

  it('is nowhere where the note comes up again by itself', () => {
    // Two strings that are a third of a half step apart come to rest once in every beat.
    const beating = laid(2, [
      [0, pluck({ key: 57, rings: 9 }, 2)],
      [0, pluck({ key: 57, cents: 33, rings: 9, seed: 3 }, 2)],
    ])
    expect(stoppedAt(beating, 57)).toBeUndefined()
    // Two bare tones that are as loud as each other are gone in the middle of each beat.
    for (const apart of [2, 3.5, 5]) {
      const gone = laid(2, [
        [0, tone(2, 220)],
        [0, tone(2, 220 + apart)],
      ])
      expect(stoppedAt(gone, 57), `${apart} Hz`).toBeUndefined()
    }
  })

  it('is nowhere in one that has rung out by then', () => {
    expect(
      stoppedAt(
        shaped(pluck({ key: 57, rings: 0.8 }, 1), (at) => (at < 0.6 ? 1 : 0)),
        57,
      ),
    ).toBe(undefined)
  })
})
