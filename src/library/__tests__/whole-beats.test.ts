import { describe, expect, it } from 'vitest'

import { wholeBeats } from '../whole-beats'

describe('a length held against a tempo', () => {
  it('holds the beats that go into it whole', () => {
    expect(wholeBeats(2, 120)).toBe(4)
    expect(wholeBeats(60 / 97, 97)).toBe(1)
  })

  it('holds them where the tempo is written without its fraction, which counts for more in a long sound', () => {
    // 64 beats at 96.3 to the minute, called 96: a fifth of a beat is missing at the end.
    expect(wholeBeats((64 * 60) / 96.3, 96)).toBe(64)
    // More than a quarter of a beat off is no whole number, however long it is.
    expect(wholeBeats((64.3 * 60) / 96, 96)).toBeNull()
    expect(wholeBeats((2.1 * 60) / 96, 96)).toBeNull()
  })

  it('holds none where not even one goes into it', () => {
    expect(wholeBeats(0.1, 120)).toBeNull()
    expect(wholeBeats(0, 120)).toBeNull()
  })
})
