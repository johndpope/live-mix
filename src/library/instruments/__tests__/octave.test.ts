// A string whose tones with an uneven number are hardly there: what repeats
// itself is an octave lower than what is heard. How loud each of its tones is is
// known from its making.

import { describe, expect, it, vi } from 'vitest'

import {
  hertz,
  laid,
  noise,
  type Partial,
  RATE,
  shaped,
  tone,
} from '../../__tests__/fixtures/made-audio'
import { hearSound } from '../../hear'
import { strokesIn } from '../strokes'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

const DOWN = 0.8

/** The keys of three notes, each struck by itself, whose four uneven tones are as loud as this, beside a second one that is 1. */
function keysOf(notes: readonly number[], uneven: number): readonly (number | undefined)[] {
  const partials: readonly Partial[] = [
    ...[1, 3, 5, 7].map((n) => [n, 0.2 * uneven] as const),
    ...[
      [2, 1],
      [4, 0.5],
      [6, 0.3],
      [8, 0.1],
    ].map(([n, gain]) => [n, 0.2 * gain] as const),
  ]
  const struck = (note: number): Float32Array =>
    shaped(
      tone(1.7, hertz(note), partials),
      (at) => Math.min(1, at / 0.004, (1.7 - at) / 0.05) * 10 ** (-DOWN * at),
    )
  const audio = laid(6, [
    [0, noise(6, 0.0003)],
    ...notes.map((note, i) => [0.4 + 1.8 * i, struck(note)] as const),
  ])
  const heard = hearSound([audio], RATE)
  return strokesIn({ channels: [audio], sampleRate: RATE }, heard).strokes.map(
    ({ kept }) => kept?.key,
  )
}

describe('a note whose uneven tones are hardly there', () => {
  it('is the octave over what repeats itself, where all of them are 17 dB under the others', () => {
    // Four times 0.08², beside 1 + 0.5² + 0.3² + 0.1².
    expect(10 * Math.log10((4 * 0.08 ** 2) / 1.35)).toBeCloseTo(-17.2, 1)
    expect(keysOf([55, 59, 62], 0.08)).toEqual([67, 71, 74])
  })

  it('is the note that repeats itself, where they are 12 dB under the others', () => {
    expect(keysOf([55, 59, 62], 0.14)).toEqual([55, 59, 62])
  })
})
