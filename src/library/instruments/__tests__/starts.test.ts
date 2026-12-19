// Whether a stroke is on its note from its beginning. How far each is off it at
// every moment is known from its making.

import { describe, expect, it, vi } from 'vitest'

import { hertz, noise, RATE, tone } from '../../__tests__/fixtures/made-audio'
import { comesToIn, startsOffIn } from '../starts'
import { pluck } from './made-plucks'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

const startOf = (audio: Float32Array, note: number): number | undefined =>
  startsOffIn(audio, RATE, { from: 0, to: audio.length, note })

/** A note that somebody sings or blows, so many cents over its key at each moment. */
function slid(key: number, seconds: number, centsAt: (sec: number) => number): Float32Array {
  const step = (2 * Math.PI * hertz(key)) / RATE
  let phase = 0
  return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
    phase += step * 2 ** (centsAt(i / RATE) / 1200)
    return 0.1 * [1, 2, 3, 4].reduce((sum, n) => sum + Math.sin(n * phase + n) / n, 0)
  })
}

describe('how far a stroke begins off its note', () => {
  it('is how far it is off that in its first tenth of a second', () => {
    for (const key of [40, 57, 74]) {
      for (const glide of [-60, -30, 0, 45]) {
        // It has come so far by the middle of that time, as its making has it. The partials of a stiff string are a few cents higher than its note.
        const known = glide * Math.exp(-0.07 / 0.15)
        const off = startOf(pluck({ key, glide }, 1), key) ?? NaN
        expect(Math.abs(off - known), `${key}, ${glide} cents`).toBeLessThan(8)
      }
    }
  })

  it('is told of one that begins more than a half step beside it as well', () => {
    // A voice that comes up to its note: 180 cents below it at first, and on it after 70 ms.
    for (const key of [45, 61, 74]) {
      const off =
        startOf(
          slid(key, 1, (at) => -180 * Math.max(0, 1 - at / 0.07)),
          key,
        ) ?? NaN
      expect(off, `${key}`).toBeLessThan(-25)
    }
  })

  it('counts from the note that the stroke has, and not from its key', () => {
    const audio = pluck({ key: 57, cents: 30 }, 1)
    expect((startOf(audio, 57) ?? NaN) - (startOf(audio, 57.3) ?? NaN)).toBeCloseTo(30, 0)
  })

  it('is nothing in a bar of metal, whose loud high tones at first are no partials of its note', () => {
    const bar = (key: number, [first, second]: readonly [number, number]): Float32Array => {
      const own = tone(1, hertz(key), [[1, 0.2]])
      const over = tone(1, hertz(key), [
        [first, 1],
        [second, 0.6],
      ])
      const falls = (value: number, i: number, by: number): number =>
        value * 10 ** ((-by * i) / RATE)
      return own.map((value, i) => falls(value, i, 1.5) + falls(over[i], i, 3))
    }
    for (const key of [84, 91, 96, 103]) {
      for (const tones of [
        [2.76, 5.4],
        [3.05, 5.72],
      ] as const) {
        const off = startOf(bar(key, tones), key) ?? 0
        expect(Math.abs(off), `${key}, ${tones.join(' and ')}`).toBeLessThan(5)
      }
    }
  })

  it('is not a whole wave off in a high note, of which many go by in so short a time', () => {
    for (const key of [98, 103, 107]) {
      expect(Math.abs(startOf(pluck({ key, rings: 1 }, 1), key) ?? 0), `${key}`).toBeLessThan(8)
    }
  })

  it('is not told of a noise, or of what is over too soon', () => {
    expect(startOf(noise(1), 57)).toBeUndefined()
    expect(startOf(pluck({ key: 57 }, 0.06), 57)).toBeUndefined()
  })
})

describe('when a note that is held has come to its pitch', () => {
  const comesTo = (audio: Float32Array, note: number): number =>
    comesToIn(audio, RATE, { from: 0, to: audio.length, note })

  it('is where it is within a fifth of a half step of it, and stays there', () => {
    // It slides evenly: with 20 of so many cents left, there are 20 of them for so much of its time.
    for (const [cents, sec] of [
      [-120, 0.08],
      [150, 0.07],
      [-200, 0.09],
    ]) {
      const known = sec * (1 - 20 / Math.abs(cents))
      const audio = slid(64, 1, (at) => cents * Math.max(0, 1 - at / sec))
      expect(Math.abs(comesTo(audio, 64) - known), `${cents} cents`).toBeLessThan(0.02)
    }
  })

  it('is at once for one that begins on it, with a vibrato or a little beside it', () => {
    expect(
      comesTo(
        slid(64, 1, () => 0),
        64,
      ),
    ).toBe(0)
    expect(
      comesTo(
        slid(64, 1, (at) => 20 * Math.sin(2 * Math.PI * 5.5 * at)),
        64,
      ),
    ).toBe(0)
    expect(
      comesTo(
        slid(64, 1, (at) => (at < 0.06 ? 15 : 0)),
        64,
      ),
    ).toBe(0)
    // It is as far off as the first of those, but for so short a time that it does not count as one that slides.
    expect(
      comesTo(
        slid(64, 1, (at) => -120 * Math.max(0, 1 - at / 0.03)),
        64,
      ),
    ).toBe(0)
  })

  it('is not told where that takes longer than a tenth of a second, or where nobody can tell', () => {
    expect(
      comesTo(
        slid(64, 1, (at) => -120 * Math.max(0, 1 - at / 0.2)),
        64,
      ),
    ).toBe(0)
    expect(comesTo(noise(1), 64)).toBe(0)
  })
})
