import { describe, expect, test } from 'vitest'

import { type PlanarAudio } from '../../../core/render/encode'
import { hiss, take } from '../../__tests__/piece-support'
import { strokesIn } from '../strokes'

const hzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** Notes that are plucked at these seconds, each ringing on under the next. */
const plucks = (
  seconds: number,
  ...all: readonly (readonly [atSec: number, note: number, gain?: number])[]
): PlanarAudio =>
  take(seconds, (sec) =>
    all.reduce((sum, [atSec, note, gain = 1]) => {
      const inside = sec - atSec
      if (inside < 0) return sum
      const wave = [1, 2, 3, 4, 5, 6].reduce(
        (partials, n) => partials + Math.sin(2 * Math.PI * n * hzOf(note) * inside) / n,
        0,
      )
      return sum + 0.12 * gain * wave * Math.min(1, inside / 0.003) * Math.exp(-3 * inside)
    }, 0),
  )

describe('how often a sound is struck', () => {
  test('is once for a note that is plucked and rings', () => {
    expect(strokesIn(plucks(2, [0, 60]))).toBe(1)
  })

  test('is as often as other notes come in over those that ring', () => {
    expect(strokesIn(plucks(2, [0, 60], [0.25, 64], [0.5, 67], [0.75, 72], [1, 76]))).toBe(5)
  })

  test('is as often as the same note comes again', () => {
    expect(strokesIn(plucks(2, [0, 60], [0.4, 60], [0.8, 60]))).toBe(3)
  })

  test('is once where the notes of a chord come together', () => {
    expect(strokesIn(plucks(2, [0, 60], [0.004, 64], [0.008, 67]))).toBe(1)
  })

  test('is once for a sound that swells', () => {
    const swell = (sec: number): number =>
      0.3 * Math.min(1, sec / 0.8) * Math.sin(2 * Math.PI * 220 * sec)
    expect(strokesIn(take(3, swell))).toBe(1)
  })

  test('is once for one that comes in softly and at once gets loud', () => {
    // A bow that catches after 80 ms.
    const bow = (sec: number): number =>
      (sec < 0.08 ? 0.03 : 0.3) * Math.sin(2 * Math.PI * 220 * sec)
    expect(strokesIn(take(2, bow))).toBe(1)
  })

  test('is once for a tone that goes away and comes back slowly, as strings do that beat', () => {
    // Three times a second it is all but gone, and it takes a sixth of a second to be back.
    const string = (sec: number): number =>
      0.2 *
      Math.min(1, sec / 0.1) *
      [1, 2, 3, 4, 5, 6].reduce((sum, n) => sum + Math.sin(2 * Math.PI * n * 220 * sec) / n, 0) *
      Math.hypot(0.05, Math.cos(Math.PI * 3 * sec))
    expect(strokesIn(take(1.6, string))).toBe(1)
  })

  test('is once where silence comes before it', () => {
    expect(strokesIn(plucks(2, [0.5, 60]))).toBe(1)
  })

  test('is once more where a drum has a click after it', () => {
    const drum = (sec: number): number =>
      0.6 * Math.sin(2 * Math.PI * 55 * sec) * Math.exp(-8 * sec)
    const click = (sec: number): number => (sec >= 0.3 && sec < 0.3002 ? 0.9 : 0)
    expect(strokesIn(take(0.8, drum))).toBe(1)
    expect(strokesIn(take(0.8, (sec) => drum(sec) + click(sec)))).toBe(2)
  })

  test('is once for noise that lies there, and never for silence', () => {
    expect(strokesIn(take(2, hiss(0.2)))).toBe(1)
    expect(strokesIn(take(2, () => 0))).toBe(0)
  })

  test('is told of a sound whose sides are each other turned over', () => {
    const { channels, sampleRate } = plucks(2, [0, 60], [0.4, 67])
    const turned = { channels: [channels[0], channels[0].map((value) => -value)], sampleRate }
    expect(strokesIn(turned)).toBe(2)
  })
})
