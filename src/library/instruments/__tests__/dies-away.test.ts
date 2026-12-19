// Whether the notes of a take die away by themselves. The strings and the bows are
// made here, with quiet between them and one louder than the next.

import { describe, expect, it } from 'vitest'

import { harmonics, hertz, laid, RATE, shaped, tone } from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { dieAway } from '../dies-away'
import { pluck } from './made-plucks'

const KEYS = [57, 62, 64, 60, 69]
const LOUD = [1, 0.4, 0.6, 0.3, 0.5]
const EVERY = 2.5

/** A take of five notes, each with its own strength, and all that was heard of it. */
function take(noteOf: (key: number) => Float32Array): readonly [Float32Array, number] {
  const notes = KEYS.map((key, i) => shaped(noteOf(key), () => LOUD[i]))
  return [
    laid(
      EVERY * KEYS.length,
      notes.map((note, i) => [0.2 + EVERY * i, note]),
    ),
    RATE,
  ]
}

function areGone([samples, sampleRate]: ReturnType<typeof take>): boolean {
  const heard = hearSound([samples], sampleRate)
  expect(heard.onsetsSec.length).toBeGreaterThan(2)
  // Of the whole of it the loudest moment stands far out in each of them.
  expect((heard.loudestDb ?? 0) - (heard.lufs ?? 0)).toBeGreaterThan(5)
  return dieAway(heard, { channels: [samples], sampleRate })
}

describe('whether the notes of a take die away by themselves', () => {
  it('is so for strings that are plucked, short ones and long ones', () => {
    for (const rings of [1, 3, 5]) {
      expect(areGone(take((key) => pluck({ key, rings }, 2))), `60 dB in ${rings} s`).toBe(true)
    }
  })

  it('is so where some of them ring on for long and most do not', () => {
    // The two lowest get softer by no more than 6 dB a second.
    const rings = (key: number): number => (key < 61 ? 10 : 2)
    expect(areGone(take((key) => pluck({ key, rings: rings(key) }, 2)))).toBe(true)
  })

  it('is not so for what a bow keeps going, however soon it is there and however it swells', () => {
    const held = (key: number): Float32Array => tone(1.8, hertz(key), harmonics(1, 5))
    expect(areGone(take(held))).toBe(false)
    // Softer by 5 dB in its second second.
    expect(areGone(take((key) => shaped(held(key), (at) => 10 ** (-0.14 * at))))).toBe(false)
  })
})
