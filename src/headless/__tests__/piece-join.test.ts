import { describe, expect, it } from 'vitest'

import { noteFrequency } from '../../dsp/note-frequency'
import { joined, wholeWaves } from '../piece/join'
import { noise, RATE } from './context-support'

const tone = (hz: number, frames: number, turn = 0): Float32Array =>
  Float32Array.from({ length: frames }, (_, i) => Math.sin(2 * Math.PI * ((hz * i) / RATE + turn)))

/** How loud each hundredth of a second is, in dB. */
const levels = (channel: Float32Array, from: number, to: number): number[] => {
  const block = RATE / 100
  return Array.from({ length: Math.floor((to - from) / block) }, (_, n) => {
    const part = channel.subarray(from + n * block, from + (n + 1) * block)
    return 10 * Math.log10(part.reduce((sum, x) => sum + x * x, 0) / block)
  })
}

const FRAMES = RATE
const OVER = RATE / 5

describe('the join of what goes round', () => {
  it('leaves what comes round the same as it is', () => {
    const bar = noise(3, FRAMES)
    const channel = Float32Array.from({ length: FRAMES + OVER }, (_, i) => bar[i % FRAMES])
    const [round] = joined([channel], FRAMES, OVER)
    expect(round).toHaveLength(FRAMES)
    round.forEach((x, i) => expect(x).toBeCloseTo(bar[i], 5))
  })

  it('is as loud as what is around it where the two have nothing in common', () => {
    const hiss = [noise(1, FRAMES + OVER), noise(2, FRAMES + OVER)]
    for (const channel of joined(hiss, FRAMES, OVER)) {
      const [inside, after] = [levels(channel, 0, OVER), levels(channel, OVER, FRAMES)]
      const mean = (of: number[]): number => of.reduce((sum, x) => sum + x, 0) / of.length
      expect(Math.abs(mean(inside) - mean(after))).toBeLessThan(0.3)
      expect(Math.min(...inside)).toBeGreaterThan(mean(after) - 1.5)
    }
  })

  it.each([0.1, 0.25, 0.33])('holds a tone that meets itself %f of a wave on', (turn) => {
    const hz = 400 + turn
    const channel = tone(hz, FRAMES + OVER)
    const [round] = joined([channel], FRAMES, OVER)
    const around = -3.01
    for (const level of levels(round, 0, OVER)) expect(Math.abs(level - around)).toBeLessThan(0.6)
    // From the last frame into the first there is no step.
    const steepest = (2 * Math.PI * hz) / RATE
    expect(Math.abs(round[0] - round[FRAMES - 1])).toBeLessThan(1.1 * steepest)
    expect(Math.abs(round[OVER] - round[OVER - 1])).toBeLessThan(1.1 * steepest)
  })

  it('does not blow up a tone that meets its own opposite', () => {
    const channel = tone(400.5, FRAMES + OVER)
    const [round] = joined([channel], FRAMES, OVER)
    expect(round.reduce((most, x) => Math.max(most, Math.abs(x)), 0)).toBeLessThan(1.5)
  })

  it('joins silence to silence, and a sound to none', () => {
    expect(joined([new Float32Array(12)], 10, 2)).toEqual([new Float32Array(10)])
    const ends = new Float32Array(12).fill(1, 10)
    expect([...joined([ends], 10, 2)[0]].slice(0, 3)).toEqual([0.75, 0.25, 0])
  })

  it('takes no more than there is', () => {
    expect(joined([new Float32Array(12).fill(1)], 4, 100)[0]).toEqual(new Float32Array(4).fill(1))
    expect(joined([new Float32Array(10).fill(1)], 10, 100)[0]).toHaveLength(10)
  })
})

describe('a note that is held for a round', () => {
  it('has a whole number of waves in it, at a pitch nobody can tell from its own', () => {
    for (const [note, seconds] of [
      [69, 7.03],
      [50, 16.2],
      [38, 20.11],
    ]) {
      const moved = wholeWaves(note, seconds)
      expect(Math.abs(moved - note)).toBeLessThanOrEqual(0.03)
      const waves = noteFrequency(moved) * seconds
      expect(Math.abs(waves - Math.round(waves))).toBeLessThan(1e-6)
    }
  })

  it('is left where it would be heard to move', () => {
    // D1 for a second: 36.7 waves.
    expect(wholeWaves(26, 1)).toBe(26)
    expect(wholeWaves(20, 0.01)).toBe(20)
  })
})
