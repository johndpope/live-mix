import { describe, expect, it } from 'vitest'

import { newNotes } from '../fit-notes'

const RATE = 48000
const framesOf = (seconds: number): number => Math.round(seconds * RATE)
const wave = (hz: number, t: number): number => Math.sin(2 * Math.PI * hz * t)
/** From 0 to 1 in 4 ms from second 0 on. */
const comes = (t: number): number => Math.max(0, Math.min(1, t / 0.004))

/** A loop is so many seconds long and its one stroke is at its start. */
const LONG = 4
/** So long after that a soft note begins. */
const BEGINS = 0.15

/** A chord under which that note begins, and one of the same pitch, 17 dB louder, that is over `ago` seconds before the loop is. */
function loopWith(ago: number | null): Float32Array[] {
  const over = LONG - (ago ?? 0)
  const x = Float32Array.from({ length: framesOf(LONG) }, (_, i) => {
    const t = i / RATE
    const chord = [196, 247, 311].reduce((sum, hz) => sum + 0.1 * wave(hz, t), 0)
    const soft = 0.04 * comes(t - BEGINS) * Math.exp(-Math.max(0, t - BEGINS) / 0.1)
    const loud = ago === null ? 0 : 0.3 * comes(t - over + 0.2) * comes(over - t)
    return chord + (soft + loud) * wave(440, t)
  })
  return [x]
}

describe('what sounds before the end of a loop', () => {
  // It hides what is no louder than itself 30 dB lower for every second that has gone by since.
  it.each([
    ['is new where there was none', null, true],
    ['is not new half a second after a louder one', 0.35, false],
    ['is new again more than a second and a half after it', 1.5, true],
  ])('is still there as it begins again: a soft note after its start %s', (_, ago, isNew) => {
    const found = newNotes(loopWith(ago), RATE, [0])
    expect(found.some((at) => Math.abs(at / RATE - BEGINS) < 0.01)).toBe(isNew)
  })
})
