// The note of a string far down, whose partials lie closer together than a short
// look at them parts, and whose lowest one is hardly there. It is made by
// arithmetic, so its note is known. A thud lies as far down and has no such row.

import { describe, expect, it } from 'vitest'

import { hertz, laid, noise, RATE, shaped, tone } from '../../__tests__/fixtures/made-audio'
import { lowNoteIn } from '../low-note'
import { strokeIn } from '../stroke'

/** A low string: its second and third partials are 24 dB louder than its lowest. */
const string = (key: number): Float32Array =>
  laid(3, [
    [0, noise(3, 0.0003)],
    [
      0,
      shaped(
        tone(3, hertz(key), [
          [1, 0.012],
          [2, 0.2],
          [3, 0.2],
          [4, 0.07],
          [5, 0.004],
          [6, 0.01],
          [7, 0.006],
          [8, 0.003],
        ]),
        (sec) => Math.min(1, sec / 0.01) * 0.1 ** (sec / 4),
      ),
    ],
  ])

describe('the note of a string far down', () => {
  it('is told by its partials, over a longer time than another needs', () => {
    for (const key of [21, 21.3, 24]) {
      const { note } = strokeIn([string(key)], RATE)
      expect(note?.value, `${key}`).toBeCloseTo(key, 1)
      expect(note?.sure, `${key}`).toBeGreaterThan(0.6)
    }
  })

  it('is none where a tone far down has no partials over it, as that of a thud', () => {
    const thud = shaped(
      tone(2, 45, [[1, 0.5]]),
      (sec) => Math.min(1, sec / 0.01) * 0.1 ** (sec / 1),
    )
    expect(lowNoteIn(thud, RATE, [0, 2])).toBeNull()
  })
})
