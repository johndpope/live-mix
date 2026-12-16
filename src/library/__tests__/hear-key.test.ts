// The key of a sound with several notes.

import { describe, expect, it, vi } from 'vitest'

import { hearSound } from '../hear'
import {
  dying,
  harmonics,
  hertz,
  laid,
  noise,
  type Partial,
  RATE,
  shaped,
  tick,
  tone,
} from './fixtures/made-audio'

// A cadence in every key is most of a minute of sound to make and to hear.
vi.setConfig({ testTimeout: 30_000 })

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

const keyOf = (sound: Float32Array) => hearSound([sound], RATE).key

/** Chords one after another, half a second each. */
const chords = (each: readonly (readonly number[])[], cents = 0): Float32Array =>
  laid(
    0.5 * each.length,
    each.flatMap((notes, i) =>
      notes.map(
        (note) => [0.5 * i, tone(0.5, hertz(note + cents / 100), harmonics(1, 6)), 0.25] as const,
      ),
    ),
  )

/** Home, the chord on the fourth, the one on the fifth, and home again. */
function cadence(root: number, mode: 'major' | 'minor'): number[][] {
  const third = mode === 'major' ? 4 : 3
  const home = 48 + root
  return [
    [home, home + 12, home + 12 + third, home + 19],
    [home + 5, home + 12, home + 17, home + 17 + third],
    [home + 7, home + 11, home + 14, home + 19],
    [home, home + 12, home + 12 + third, home + 19],
  ]
}

describe('the key of a sound', () => {
  it('is where a cadence comes home, in all twenty-four', () => {
    const wrong = (['major', 'minor'] as const).flatMap((mode) =>
      NAMES.flatMap((name, root) => {
        const heard = keyOf(chords(cadence(root, mode)))?.value
        return heard?.root === root && heard.mode === mode
          ? []
          : [
              `${name} ${mode} was heard as ${heard ? `${NAMES[heard.root]} ${heard.mode}` : 'none'}`,
            ]
      }),
    )
    expect(wrong).toEqual([])
  })

  it('is the same for an instrument tuned a little high', () => {
    expect(keyOf(chords(cadence(3, 'major'), 30))?.value).toEqual({ root: 3, mode: 'major' })
  })

  it('is that of a chord held alone', () => {
    expect(keyOf(chords([[50, 57, 62, 65]]))?.value).toEqual({ root: 2, mode: 'minor' })
    expect(keyOf(chords([[55, 59, 62, 67]]))?.value).toEqual({ root: 7, mode: 'major' })
  })

  it('is that of a chord over its root, where most of what sounds is the harmonics of the root', () => {
    expect(keyOf(chords([[45, 60, 64, 69]]))?.value).toEqual({ root: 9, mode: 'minor' })
    expect(keyOf(chords([[40, 56, 59, 64]]))?.value).toEqual({ root: 4, mode: 'major' })
  })

  it('is heard in a line of single notes', () => {
    const line = [57, 60, 64, 69, 64, 60, 59, 56, 57].map(
      (note, i) =>
        [0.3 * i, shaped(tone(0.3, hertz(note), harmonics(1, 5)), dying(0.8)), 0.6] as const,
    )
    expect(keyOf(laid(2.7, line))?.value).toEqual({ root: 9, mode: 'minor' })
  })

  it('is not said of one note, of noise, or of drums', () => {
    expect(keyOf(tone(1, hertz(57), harmonics(1, 8)))).toBeNull()
    expect(keyOf(noise(1))).toBeNull()
    expect(
      keyOf(
        laid(
          2,
          [0, 0.5, 1, 1.5].map((at, i) => [at, tick(0.2, 0.5, i)]),
        ),
      ),
    ).toBeNull()
  })

  it('is not said of a hat that rings, whose loudest partials lie over every note', () => {
    const metal: Partial[] = [
      [830, 0.04],
      [1210, 0.05],
      [1740, 0.06],
      [3420, 0.2],
      [4100, 0.25],
      [5870, 0.3],
      [7900, 0.2],
    ]
    expect(keyOf(shaped(tone(0.6, 1, metal), dying(0.8)))).toBeNull()
  })

  it('is not said of a tone that slides, which is on no note for long', () => {
    let phase = 0
    const slide = new Float32Array(2 * RATE).map((_, i) => {
      phase += (2 * Math.PI * hertz(57 + (6 * i) / RATE)) / RATE
      return 0.4 * Math.sin(phase) + 0.2 * Math.sin(2 * phase)
    })
    expect(keyOf(slide)).toBeNull()
  })

  it('is surer for chords that come home than for two notes, which are in many keys', () => {
    const fifth = keyOf(chords([[48, 55, 60]]))
    expect(fifth?.value.root).toBe(0)
    expect(fifth?.sure).toBeLessThan(0.5)
    expect(keyOf(chords(cadence(7, 'minor')))?.sure).toBeGreaterThan(0.7)
  })
})
