// How well a key goes with the notes that sound, and how sure that makes it.

import { describe, expect, it } from 'vitest'

import { bestKey, modeAt, sureOfKey, sureOfMode } from '../key-fit'
import { SCALES } from '../keys'
import { type SoundKey } from '../types'

/** The shares of twelve notes from a weight for each step over a root. */
function row(root: number, steps: Readonly<Record<number, number>>): number[] {
  const all = Object.values(steps).reduce((sum, weight) => sum + weight, 0)
  const notes = new Array<number>(12).fill(0)
  for (const [step, weight] of Object.entries(steps))
    notes[(root + Number(step)) % 12] = weight / all
  return notes
}

const only = (note: number): number[] => row(note, { 0: 1 })
const even = (root: number, steps: readonly number[]): number[] =>
  row(root, Object.fromEntries(steps.map((step) => [step, 1])))

describe('the key that goes best with what sounds', () => {
  it('is the one whose root lies lowest, of two that have the same notes', () => {
    const white = even(0, SCALES.major)
    expect(bestKey(white, only(0)).value).toEqual({ root: 0, mode: 'major' })
    expect(bestKey(white, only(9)).value).toEqual({ root: 9, mode: 'minor' })
  })

  it('is not that of the fifth, however much a line leans on that, where the root lies under it', () => {
    // E minor on its fifth, with no note that B minor has not. A lowest note that counts a fifth of
    // how like the notes are to what listeners said leaves it in B minor.
    const leaning = row(4, { 0: 2, 2: 2, 3: 1, 5: 2, 7: 5, 10: 2 })
    expect(bestKey(leaning, only(11)).value).toEqual({ root: 11, mode: 'minor' })
    expect(bestKey(leaning, only(4)).value).toEqual({ root: 4, mode: 'minor' })
  })

  it('is the same key as many semitones up as the notes are, and as sure', () => {
    const steps = { 0: 5, 2: 2, 3: 4, 5: 2, 7: 4, 8: 1, 10: 2 }
    const first = bestKey(row(0, steps), only(0))
    for (let up = 0; up < 12; up += 1) {
      const { value, sure } = bestKey(row(up, steps), only(up))
      expect(value).toEqual({ root: up, mode: 'minor' })
      expect(sure).toBeCloseTo(first.sure, 9)
    }
  })
})

// What was counted over some two thousand real loops whose root and mode were written: ten equal steps
// of how far the best was ahead, each by its middle, and how many of a hundred were right in it.
const COUNTED_KEYS = [
  [0.026, 42],
  [0.078, 36],
  [0.129, 37],
  [0.181, 44],
  [0.236, 50],
  [0.299, 51],
  [0.373, 65],
  [0.46, 62],
  [0.585, 77],
  [0.931, 81],
] as const
const COUNTED_MODES = [
  [0.059, 52],
  [0.179, 55],
  [0.296, 71],
  [0.416, 72],
  [0.544, 83],
  [0.682, 91],
  [0.838, 94],
  [1.003, 92],
  [1.218, 94],
  [1.823, 90],
] as const

describe('how sure a key is', () => {
  it('is how often one that was as far ahead had the right seven notes', () => {
    for (const [ahead, right] of COUNTED_KEYS) {
      expect(Math.abs(100 * sureOfKey(ahead) - right), `${ahead} ahead`).toBeLessThan(8)
    }
  })

  it('goes by how far it is ahead of one with other notes, however near its relative comes', () => {
    const steps = { 0: 4, 2: 2, 4: 3, 5: 2, 7: 3, 9: 3, 11: 2 }
    const both = bestKey(row(0, steps), row(0, { 0: 11, 9: 9 }))
    expect(both.value).toEqual({ root: 0, mode: 'major' })
    expect(both.sure).toBeGreaterThan(0.6)
  })

  it('is how often the mode was right at a root that is known', () => {
    for (const [apart, right] of COUNTED_MODES) {
      expect(Math.abs(100 * sureOfMode(apart) - right), `${apart} apart`).toBeLessThan(8)
    }
  })
})

describe('major or minor at a root that is known', () => {
  const modes = (root: number, notes: readonly number[]): SoundKey['mode'] | undefined =>
    modeAt(root, notes)?.value

  it('goes by the third, and by the sixth and the seventh where there is none', () => {
    expect(modes(9, row(9, { 0: 3, 3: 2, 7: 2 }))).toBe('minor')
    expect(modes(9, row(9, { 0: 3, 4: 2, 7: 2 }))).toBe('major')
    expect(modes(2, row(2, { 0: 3, 5: 1, 7: 2, 8: 1, 10: 2 }))).toBe('minor')
    expect(modes(2, row(2, { 0: 3, 5: 1, 7: 2, 9: 1, 11: 2 }))).toBe('major')
  })

  it('is heard at any root, whatever key goes best with the whole', () => {
    // The notes of C major are those of A minor and of no A major.
    const white = even(0, SCALES.major)
    expect(bestKey(white, only(0)).value).toEqual({ root: 0, mode: 'major' })
    expect(modes(9, white)).toBe('minor')
    expect(modes(4, white)).toBe('minor')
    expect(modes(7, white)).toBe('major')
  })

  it('is not guessed where both go as well with what sounds', () => {
    // Roots and fifths alone, one note alone, and every note as much as every other.
    expect(modeAt(2, row(2, { 0: 2, 7: 1 }))).toBeNull()
    expect(modeAt(5, only(5))).toBeNull()
    expect(modeAt(0, even(0, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]))).toBeNull()
  })

  it('is not guessed either where one third sounds hardly more than the other', () => {
    // Of a hundred that sound the root and the fifth have thirty each, and the two thirds the rest.
    const thirds = (minor: number): number[] => row(7, { 0: 30, 3: minor, 4: 40 - minor, 7: 30 })
    expect([16, 17, 20, 23, 24].map((minor) => modes(7, thirds(minor)))).toEqual([
      ...['major', undefined, undefined, undefined, 'minor'],
    ])
  })
})
