// Notes that are not heard in a recording as a whole, and are in the stroke by
// itself: rods that are struck softly or far up, whose tones lie in no row, and a
// string far down whose lowest tones are hardly there. A knock can have a tone as
// well. It is over at once, and nobody can tell which note it is.

import { describe, expect, it, vi } from 'vitest'

import { hertz, laid, noise, RATE, shaped, tone } from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { strokesIn } from '../strokes'
import { pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 60_000 })

const told = (audio: Float32Array) =>
  strokesIn({ channels: [audio], sampleRate: RATE }, hearSound([audio], RATE)).strokes.map(
    ({ kept, left }) => kept?.key ?? left,
  )

/** A rod: the tones of one that swings freely, each with its gain and the seconds until it is 9 dB down. */
function rod(key: number, gain: number, seconds: number): Float32Array {
  const out = new Float32Array(Math.round(2.4 * RATE))
  const tones = [
    [1, 1, 1],
    [2.756, 0.35, 0.6],
    [5.404, 0.25, 0.3],
    [8.933, 0.1, 0.15],
  ] as const
  for (const [ratio, loud, long] of tones) {
    const sounds = shaped(tone(2.4, ratio * hertz(key), [[1, gain * loud]]), (sec) =>
      Math.exp(-sec / (long * seconds)),
    )
    out.forEach((_, i) => (out[i] += sounds[i]))
  }
  return shaped(out, (sec) => Math.min(1, sec / 0.001))
}

/** Some rods that are struck hard, and one more after them, in a room with a clock that ticks once a second. */
const rods = (last: Float32Array): Float32Array =>
  laid(22, [
    [0, noise(22, 0.0004)],
    ...Array.from({ length: 22 }, (_, i) => [0.3 + i, tick()] as const),
    ...HARD.map((key, i) => [0.6 + 3 * i, rod(key, 0.25, 0.7)] as const),
    [0.6 + 3 * HARD.length, last],
  ])

/** None of them is wholly in tune, as such rods are. */
const HARD = [72.12, 75.82, 79.26, 83.03, 85.71, 79.25]
const KEYS = HARD.map(Math.round)
const tick = (): Float32Array =>
  shaped(noise(0.03, 0.04), (sec) => Math.min(1, sec / 0.001) * Math.exp(-sec / 0.004))

describe('a stroke of which no note is heard among the others', () => {
  it('is the note that is heard in it by itself', () => {
    expect(told(rods(rod(64.21, 0.05, 0.7)))).toEqual([...KEYS, 64])
    expect(told(rods(rod(103.16, 0.05, 0.7)))).toEqual([...KEYS, 103])
  })

  it('is none where that is over as soon as a knock is', () => {
    expect(told(rods(rod(64.21, 0.05, 0.05)))).toEqual([...KEYS, 'unsure'])
  })

  it('is a low string where its tones are told apart over a longer time', () => {
    const low = shaped(
      tone(3.5, hertz(31), [
        [2, 0.002],
        [3, 0.018],
        [4, 0.032],
        [5, 0.02],
        [6, 0.008],
        [8, 0.001],
      ]),
      (sec) => Math.min(1, sec / 0.004) * 0.1 ** (sec / 3),
    )
    const audio = laid(10, [
      [0, noise(10, 0.0003)],
      [0.2, pluck({ key: 60 }, 3)],
      [3.3, pluck({ key: 55 }, 3)],
      [6.4, low],
    ])
    expect(told(audio)).toEqual([60, 55, 31])
  })
})
