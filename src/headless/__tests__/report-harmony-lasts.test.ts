// Something is told of from so many beats on, and most notes are just as long as
// that: a beat, or three quarters of one. An ear looks forty times a second, so
// it hears such a note in a look more or in one less, by where the note begins.
// Whether it is told of does not go by that.

import { describe, expect, it } from 'vitest'

import { faultsIn } from '../report/harmony-rules'
import { type Fault } from '../report/harmony-rubs'
import { type PartHeard, Scene } from '../report/harmony-scene'
import { TONE_FRAME } from '../report/tones'
import { lineFrom, type MadeTone, partKnown, partWritten, timeOf } from './harmony-support'

describe.each([72, 84, 90, 104, 120, 140])('at %d beats a minute', (bpm) => {
  const time = timeOf('Bm | Bm', { bars: 2, tempo: [bpm, bpm], key: 'A major' })
  const twoLooks = (2 * TONE_FRAME * bpm) / 60
  /** What is told where some notes begin together, for each of many places between two looks. */
  const told = (notes: readonly number[], beats: number): (readonly Fault[])[] =>
    Array.from({ length: 24 }, (_, n) => {
      const parts = notes.map((note, i): PartHeard => {
        const tone: MadeTone = [note, 0.5 + n / 6, beats]
        return partKnown(`part ${i}`, [tone], time)
      })
      return faultsIn(new Scene(parts, time)).faults.filter(({ meant }) => !meant)
    })
  const alike = (count: number, kinds: readonly Fault['kind'][]): Fault['kind'][][] =>
    Array.from({ length: count }, () => [...kinds])

  it.each<[string, readonly number[], number, Fault['kind']]>([
    // A D sharp over a chord of B minor in A major.
    ['one outside for a beat', [75], 1, 'outside'],
    ['two that are 25 cents apart for a beat', [66, 66.25], 1, 'out of tune'],
    // Two octaves and a tritone would go together, and three octaves and a half step do not.
    ['two far apart for three quarters of one', [47, 84], 0.75, 'clash'],
  ])('tells of %s wherever it begins, and of none that is shorter', (_, notes, beats, kind) => {
    const all = told(notes, beats)
    expect(all.map((faults) => faults.map((fault) => fault.kind))).toEqual(alike(24, [kind]))
    expect(told(notes, beats - twoLooks).flat()).toEqual([])
  })

  it('says of one that is a beat long that it is no shorter', () => {
    for (const { beats } of told([75], 1).flat()) expect(beats).toBeGreaterThanOrEqual(1)
  })
})

describe.each([72, 84, 90, 104, 113, 120])(
  'over chords that change, at %d beats a minute',
  (bpm) => {
    /** What is told with no reason of what two parts play in every other bar, from the beat that it is handed. */
    const told = (
      chords: string,
      [low, other]: readonly [
        low: (beat: number) => readonly MadeTone[],
        other: (beat: number) => readonly MadeTone[],
      ],
    ): Fault[] => {
      const time = timeOf(Array.from({ length: 4 }, () => chords).join(' | '), {
        ...{ bars: 8, tempo: [bpm, bpm], key: 'C major' },
      })
      const parts = [low, other].map((its, i) =>
        partWritten(`part ${i}`, [0, 8, 16, 24].flatMap(its), time),
      )
      return faultsIn(new Scene(parts, time)).faults.filter(({ meant }) => !meant)
    }

    it('lets a bass walk on half a beat after one, in whichever bar', () => {
      const keys = (beat: number): MadeTone[] => [48, 52, 55].map((note) => [note, beat, 4])
      // A D flat on the way from C to D, under the C of the keys.
      const after = (beats: number): Fault[] =>
        told('C | F', [
          (beat) => lineFrom(beat, [36, beats], [37, 0.5], [38, 0.5], [40, 3 - beats]),
          keys,
        ])
      expect(after(0.5)).toEqual([])
      expect(after(0.4)).toHaveLength(4)
    })

    it('lets a deep tone of the next one come three quarters of a beat early, in whichever bar', () => {
      const early = (beats: number): Fault[] =>
        told('C | Fm', [(beat) => [[43, beat, 4]], (beat) => [[44, beat + 4 - beats, beats + 2]]])
      expect(early(0.75)).toEqual([])
      expect(early(0.9)).toHaveLength(4)
    })
  },
)
