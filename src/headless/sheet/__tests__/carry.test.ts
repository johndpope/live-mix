import { describe, expect, test } from 'vitest'

import { type NoteHeard, type Playing } from '../../../library/playing'
import { carried, type Carry } from '../carry'

const note = (
  atSec: number,
  endSec: number,
  pitch: number,
  more: Partial<NoteHeard> = {},
): NoteHeard => ({
  ...{ atSec, endSec, note: pitch, levelDb: 0, sure: 0.9 },
  ...more,
})

const playing = (more: Partial<Playing>): Playing => ({
  ...{ version: 1, kind: 'line', sure: 0.9, key: null },
  ...{ notes: [], chords: [], strokes: [], phrases: [] },
  ...more,
})

/** A file of four seconds with a note in each: C4, D4, E4 and F4, each 0.8 s long. */
const FOUR = playing({
  notes: [note(0, 0.8, 60), note(1, 1.8, 62), note(2, 2.8, 64), note(3, 3.8, 65)],
})

const as = (carry: Partial<Carry>): Carry => ({
  ...{ atSec: 0, durSec: 4, fromSec: 0, slower: 1, semitones: 0, gain: 1 },
  ...carry,
})

const told = (carry: Partial<Carry>, of: Playing = FOUR): number[][] =>
  carried(of, as(carry)).notes.map(({ atSec, durSec, note: pitch }) =>
    [atSec, durSec, pitch].map((value) => Math.round(value * 1000) / 1000),
  )

describe('a recording that is played as it is', () => {
  test('has its notes where they are in the file, from where it is played', () => {
    expect(told({ atSec: 10 })).toEqual([
      [10, 0.8, 60],
      [11, 0.8, 62],
      [12, 0.8, 64],
      [13, 0.8, 65],
    ])
  })

  test('says where in the file each of them is, and how sure it is', () => {
    const [, second] = carried(FOUR, as({ atSec: 10 })).notes
    expect(second.fileSec).toBe(1)
    expect(second.sure).toBe(0.9)
  })

  test('ends where it is let go', () => {
    expect(told({ durSec: 1.5 })).toEqual([
      [0, 0.8, 60],
      [1, 0.5, 62],
    ])
  })
})

describe('a recording that is moved and stretched', () => {
  test('an octave up as a tape is, it is twice as fast', () => {
    expect(told({ durSec: 2, slower: 0.5, semitones: 12 })).toEqual([
      [0, 0.4, 72],
      [0.5, 0.4, 74],
      [1, 0.4, 76],
      [1.5, 0.4, 77],
    ])
  })

  test('has a short note that rings to its end at every pitch', () => {
    const tick = playing({ notes: [note(0.01, 0.05, 81)] })
    for (let semitones = -12; semitones <= 12; semitones += 1) {
      const slower = 2 ** (-semitones / 12)
      expect(told({ durSec: 0.05 * slower, slower, semitones }, tick)).toHaveLength(1)
    }
  })

  test('stretched, it takes longer and keeps its pitch', () => {
    expect(told({ durSec: 5, slower: 1.25 })).toEqual([
      [0, 1, 60],
      [1.25, 1, 62],
      [2.5, 1, 64],
      [3.75, 1, 65],
    ])
  })

  test('keeps the cents it was played with, and those it is moved by', () => {
    const high = playing({ notes: [note(0, 1, 60.14)] })
    expect(told({ semitones: -0.35 }, high)).toEqual([[0, 1, 59.79]])
  })
})

describe('a piece of a recording', () => {
  test('begins with the note that is cut there', () => {
    expect(told({ atSec: 20, fromSec: 2, durSec: 2 })).toEqual([
      [20, 0.8, 64],
      [21, 0.8, 65],
    ])
  })

  test('has of a note that was struck before it what is left of that', () => {
    expect(told({ atSec: 20, fromSec: 1.5, durSec: 1 })).toEqual([
      [20, 0.3, 62],
      [20.5, 0.5, 64],
    ])
  })

  test('has nothing of a note that is over a moment after it begins', () => {
    expect(told({ fromSec: 1.77, durSec: 1 })).toEqual([[0.23, 0.77, 64]])
  })

  test('begins as early as the stroke that it is cut by, where that is hardly before it', () => {
    // 20 ms of the file before the cut, which are 40 ms where it is half as fast.
    expect(told({ atSec: 20, fromSec: 2.02, durSec: 1, slower: 2 })).toEqual([[19.96, 1.04, 64]])
  })

  test('has not the stroke of the next piece, where that comes a little early', () => {
    expect(told({ fromSec: 1, durSec: 1.02 })).toEqual([[0, 0.8, 62]])
  })

  test('at the very start of a sound begins there', () => {
    expect(told({ atSec: 0, fromSec: 2.02, durSec: 1 })).toEqual([[0, 0.78, 64]])
  })
})

describe('a recording that is played backwards', () => {
  test('has its last note first, and each ends with its stroke', () => {
    expect(told({ atSec: 10, fromSec: 4, durSec: 4, back: true })).toEqual([
      [10.2, 0.8, 65],
      [11.2, 0.8, 64],
      [12.2, 0.8, 62],
      [13.2, 0.8, 60],
    ])
  })

  test('from the middle of a note has what comes before that', () => {
    expect(told({ fromSec: 2.5, durSec: 1, back: true })).toEqual([
      [0, 0.5, 64],
      [0.7, 0.3, 62],
    ])
  })
})

describe('a recording that goes round', () => {
  test('comes back with every round', () => {
    expect(told({ durSec: 8, roundSec: 4 })).toEqual([
      [0, 0.8, 60],
      [1, 0.8, 62],
      [2, 0.8, 64],
      [3, 0.8, 65],
      [4, 0.8, 60],
      [5, 0.8, 62],
      [6, 0.8, 64],
      [7, 0.8, 65],
    ])
  })

  test('goes over its end where a piece of it does, each note with its place in the file', () => {
    const { notes } = carried(FOUR, as({ atSec: 100, fromSec: 3, durSec: 2, roundSec: 4 }))
    expect(notes.map(({ atSec, note: pitch, fileSec }) => [atSec, pitch, fileSec])).toEqual([
      [100, 65, 3],
      [101, 60, 0],
    ])
  })

  test('has nothing of what the file holds after the seconds that go round', () => {
    expect(told({ durSec: 6, roundSec: 2.5 })).toEqual([
      [0, 0.8, 60],
      [1, 0.8, 62],
      [2, 0.5, 64],
      [2.5, 0.8, 60],
      [3.5, 0.8, 62],
      [4.5, 0.5, 64],
      [5, 0.8, 60],
    ])
  })

  test('goes round backwards as well', () => {
    expect(told({ fromSec: 1, durSec: 2, roundSec: 4, back: true })).toEqual([
      [0.2, 0.8, 60],
      [1.2, 0.8, 65],
    ])
  })

  test('begins a piece in the round before with the stroke that is hardly before its end', () => {
    expect(told({ atSec: 50, fromSec: 3.99, durSec: 1, roundSec: 4 })).toEqual([[50.01, 0.8, 60]])
  })
})

describe('how loud it is', () => {
  test('goes with how hard its piece is played, and falls by 40 dB for a tenth', () => {
    const two = playing({ notes: [note(0, 1, 60), note(1, 2, 62, { levelDb: -40 })] })
    const strengths = carried(two, as({ gain: 0.5 })).notes.map(({ strength }) => strength)
    expect(strengths[0]).toBeCloseTo(0.5, 9)
    expect(strengths[1]).toBeCloseTo(0.05, 9)
  })
})

describe('chords and strokes', () => {
  const both = playing({
    kind: 'chords',
    chords: [
      { atSec: 0, endSec: 2, symbol: 'Em7', sure: 0.8 },
      { atSec: 2, endSec: 4, symbol: 'C/G', sure: 0.7 },
    ],
    strokes: [
      { atSec: 1, endSec: 1.4, drums: ['kick', 'hat'], levelDb: -6, drumsDb: [0, -20], sure: 0.6 },
    ],
  })

  test('are carried as the notes are', () => {
    const { chords, strokes } = carried(both, as({ atSec: 8, fromSec: 1, durSec: 2 }))
    expect(chords.map(({ atSec, durSec, symbol }) => [atSec, durSec, symbol])).toEqual([
      [8, 1, 'Em7'],
      [9, 1, 'C/G'],
    ])
    expect(
      strokes.map(({ atSec, durSec, drum }) => [atSec, Math.round(durSec * 10), drum]),
    ).toEqual([
      [8, 4, 'kick'],
      [8, 4, 'hat'],
    ])
  })

  test('a drum is as loud as it is beside the others of its kind', () => {
    const [kick, hat] = carried(both, as({})).strokes
    expect(kick.strength).toBeCloseTo(1, 9)
    // 20 dB less are 10 to the power of -20/40.
    expect(hat.strength).toBeCloseTo(0.3162, 4)
  })

  test('a drum that was struck before a piece is not struck in it again', () => {
    expect(carried(both, as({ fromSec: 1.2, durSec: 1 })).strokes).toEqual([])
  })
})
