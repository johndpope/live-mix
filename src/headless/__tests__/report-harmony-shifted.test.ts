// A bar whose notes lie a half step beside the chord that is written there: it
// is told of as wrong in all of its tones, and one wrong note makes no such bar.

import { describe, expect, it } from 'vitest'

import { faultsOf, type MadeTone, partKnown, partsTold, timeOf } from './harmony-support'

describe('a bar that lies a half step off', () => {
  // D, A and F sharp a half step up, and right again from the next bar on.
  const bass: readonly MadeTone[] = [
    [39, 0, 1],
    [46, 1, 1],
    [39, 2, 1],
    [43, 3, 1],
    [42, 4, 4],
  ]
  const keys: readonly MadeTone[] = [54, 57, 62].map((note) => [note, 0, 7.9])
  const inD = timeOf('D')
  const told = (tones: readonly MadeTone[]): string[] =>
    faultsOf([partKnown('keys', keys, inD), partKnown('bass', tones, inD)], inD)

  it('is wrong in all of its tones, also in one that would lead on by itself', () => {
    expect(told(bass)).toContain('clash 54.0 43.0 at 3')
    // The same tone in a line with nothing wrong in it.
    const right: readonly MadeTone[] = [[38, 0, 1], [45, 1, 1], [38, 2, 1], ...bass.slice(3)]
    expect(told(right)).toEqual([])
  })

  it('is none where one note of a chord is wrong and the others are right', () => {
    // The ninth of D minor lies a half step under its third, as a wrong note does.
    const inF = timeOf('Dm | Dm', { bars: 2, key: 'F major' })
    const told = (...bars: readonly (readonly number[])[]): string[] =>
      partsTold(
        [
          partKnown('tune', [[77, 0, 7.9]], inF),
          partKnown('bass', [[38, 0, 7.9]], inF),
          partKnown(
            'pad',
            bars.flatMap((notes, bar) => struck(4 * bar, notes)),
            inF,
          ),
        ],
        inF,
      ).filter((each) => each.includes('64.0'))
    const ninth = (beat: number): string => `meant 77.0 64.0 at ${beat} colour`
    const right = [57, 62, 64]
    expect(told([57, 61, 64], right)).toEqual([ninth(0), ninth(4)])
    expect(told([56, 61, 64], right)).toEqual(['clash 77.0 64.0 at 0', ninth(4)])
    // One wrong note with nothing right beside it says nothing of the ninth either, nor do two that lie a bar apart.
    expect(told([61, 64], right)).toEqual([ninth(0), ninth(4)])
    expect(told([57, 61], [61, 64])).toEqual([ninth(4)])
  })
})

/** Notes that are struck together on a beat, and held for a bar. */
const struck = (beat: number, notes: readonly number[]): MadeTone[] =>
  notes.map((note) => [note, beat, 3.9])
