// How a sound ends where it is cut.

import { describe, expect, it } from 'vitest'

import { rungOut } from '../piece/ends'

const RATE = 48000

describe('a sound that has rung out', () => {
  it('is cut with a short fade behind its last moment, also where that fade ends with the sound', () => {
    // A tenth of a second that sounds, and 50 ms of nothing: just as long as the fade.
    for (const silence of [2400, 2401, 48000]) {
      const channel = new Float32Array(4800 + silence).fill(0.5, 0, 4800)
      const [cut] = rungOut([channel], RATE, 60)
      expect(cut, `${silence}`).toHaveLength(7200)
      expect(cut.subarray(0, 4800), `${silence}`).toEqual(channel.subarray(0, 4800))
    }
  })

  it('goes out slowly where it has not come to rest by its end', () => {
    const [out] = rungOut([new Float32Array(6 * RATE).fill(0.5)], RATE, 60)
    expect(out).toHaveLength(6 * RATE)
    expect(out[3 * RATE - 1]).toBe(0.5)
    expect(out[4.5 * RATE]).toBeCloseTo(0.25, 3)
    expect(out[6 * RATE - 1]).toBeCloseTo(0, 6)
  })
})
