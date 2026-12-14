// Which notes go on from others on one bow, by `slursOf` alone. The notes are
// written by hand: in one phrase, in 4/4 and a second a beat where a test does
// not say otherwise. How they are played then is in the tests of what is played.

import { describe, expect, it } from 'vitest'
import { type Arc, type BeatNote } from '../music'
import { slursOf } from '../piece/slurs'

const at = (beat: number, beats: number, note: number): BeatNote => ({
  ...{ beat, beats, note },
  velocity: 0.72,
})

/** One note after the other, each of so many beats and held for `hold` times as long. */
function line(
  hold: number,
  notes: readonly (readonly [note: number, beats: number])[],
  from = 0,
): BeatNote[] {
  let beat = from
  return notes.map(([note, beats]) => {
    beat += beats
    return { ...at(beat - beats, hold * beats, note), ...(hold !== 1 && { given: beats }) }
  })
}

/** Two notes by turns, each of so many beats. */
const turns = (count: number, beats: number): [note: number, beats: number][] =>
  Array.from({ length: count }, (_, i) => [60 + 2 * (i % 2), beats])

interface How {
  readonly arcs?: readonly Arc[]
  readonly beatsPerBar?: number
  readonly secondsAt?: (beat: number) => number
}
const ONE_PHRASE = [{ from: 0, to: 1000, peak: 600 }]

/** Each note of the lines that goes on from others: its beat, what it is, and what those are. */
function slursIn(
  lines: readonly (readonly BeatNote[])[],
  { arcs = ONE_PHRASE, beatsPerBar = 4, secondsAt = (beat) => beat }: How = {},
): [beat: number, note: number, from: number[]][] {
  return [...slursOf(lines, arcs, beatsPerBar, secondsAt)]
    .map(([{ beat, note }, from]): [number, number, number[]] => [
      ...([beat, note] as const),
      from.map((each) => each.note),
    ])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
}
const slurs = (notes: readonly BeatNote[], how?: How) => slursIn([notes], how)

/** The beats a bow is set down on. */
function strokes(notes: readonly BeatNote[], how?: How): number[] {
  const goneOnTo = new Set(slurs(notes, how).map(([beat]) => beat))
  return [...new Set(notes.map(({ beat }) => beat))].filter((beat) => !goneOnTo.has(beat))
}

describe('a line on one bow', () => {
  const UP = [
    [60, 1],
    [62, 1],
    [64, 2],
    [65, 1],
  ] as const

  it('is one stroke for its first note where each is held a little into the next', () => {
    expect(slurs(line(1.04, UP))).toEqual([
      [1, 62, [60]],
      [2, 64, [62]],
      [4, 65, [64]],
    ])
    // Half as long again is the most a note is held for, and one that is longer goes on under the next.
    expect(slurs(line(1.5, UP))).toEqual(slurs(line(1.04, UP)))
    expect(slurs([at(0, 1.6, 60), at(1, 1, 62)])).toEqual([])
  })

  it('is a stroke for each note where they end in time, or before it', () => {
    expect(slurs(line(1, UP))).toEqual([])
    expect(slurs(line(0.9, UP))).toEqual([])
  })

  it('is the same where what a note lasts came from a sum, and is a hair longer', () => {
    expect(slurs([at(0, 1 + 1e-9, 60), at(1, 1, 62)])).toEqual([])
    expect(slurs([at(0, 1.5 + 1e-9, 60), at(1, 1, 62)])).toEqual([[1, 62, [60]]])
  })

  it('begins anew with a phrase, and where the same note comes again', () => {
    const arcs = [
      { from: 0, to: 2, peak: 1 },
      { from: 2, to: 5, peak: 4 },
    ]
    expect(strokes(line(1.04, UP), { arcs })).toEqual([0, 2])
    // A phrase that another line of the part begins between two of its notes.
    expect(strokes(line(1.04, UP), { arcs: [arcs[0], { ...arcs[1], from: 1.5 }] })).toEqual([0, 2])
    const again = [60, 62, 62, 60].map((note) => [note, 1] as const)
    expect(strokes(line(1.04, again))).toEqual([0, 2])
  })

  it('lasts for six seconds, and then until a note stands on a beat', () => {
    const slow = { secondsAt: (beat: number) => 1.1 * beat }
    expect(strokes(line(1.04, turns(28, 0.5)), slow)).toEqual([0, 6, 12])
    // All of them between the beats, until the last.
    const off = line(1.04, [[65, 0.5], ...turns(8, 1), [65, 0.5], [67, 1]])
    expect(strokes(off, slow)).toEqual([0, 9])
  })

  it('is over at the sixth second and not a beat later, wherever in the piece that is', () => {
    for (const start of [0, 1 / 3, 20 / 3, 73.1, 400 / 7]) {
      const secondsAt = (beat: number): number => start + beat / 2
      expect(strokes(line(1.04, turns(14, 1)), { secondsAt }), `from ${start}`).toEqual([0, 12])
    }
  })

  it('counts the beats from the start of each bar', () => {
    // In 7/8 the second bar begins on 3.5, and 4 is between two of its beats.
    const eighths = line(1.04, turns(14, 0.5))
    const how = { beatsPerBar: 3.5, secondsAt: (beat: number) => 1.9 * beat }
    expect(strokes(eighths, how)).toEqual([0, 3.5])
    // A pickup is the end of a bar that is not there.
    const pickup = line(1.04, turns(12, 0.5), -1.5)
    const early = {
      arcs: [{ from: -1.5, to: 10, peak: 3 }],
      secondsAt: (beat: number) => 2.4 * beat,
    }
    expect(strokes(pickup, early)).toEqual([-1.5, 1, 4])
  })
})

describe('several notes on one bow', () => {
  it('are none of them tied to one that goes on over them', () => {
    const quick = { secondsAt: (beat: number) => beat / 2 }
    const tune = line(1.04, turns(8, 1))
    const alone = slurs(tune, quick)
    expect(alone).toHaveLength(7)
    expect(slurs([at(0, 8, 36), ...tune], quick)).toEqual(alone)
    // One that is struck again while it still sounds is none the less a new one.
    const drone = [at(0, 4.16, 48), at(4, 4, 48)]
    expect(slurs([...drone, ...tune], quick)).toEqual(alone)
  })

  it('go from chord to chord as one, but for a note that both of them have', () => {
    const chords = [
      ...[48, 52, 55].map((note) => at(0, 2.08, note)),
      ...[48, 53, 57].map((note) => at(2, 2.08, note)),
    ]
    expect(slurs(chords)).toEqual([
      [2, 53, [48, 52, 55]],
      [2, 57, [48, 52, 55]],
    ])
  })

  it('go on from each other as chords also where their strings come one after another', () => {
    for (const hold of [1.04, 1.5]) {
      const strums = [
        [0, 48, 52, 55],
        [2, 48, 53, 57],
      ].flatMap(([stroke, ...notes]) =>
        notes.map((note, k) => ({ ...at(stroke + k / 8, 2 * hold - k / 8, note), stroke })),
      )
      expect(slurs(strums), `${hold}`).toEqual([
        [2.125, 53, [48, 52, 55]],
        [2.25, 57, [48, 52, 55]],
      ])
    }
  })

  it('that begin together are one stroke, also where their beats come from another sum', () => {
    // Six sixths of a beat add up to a hair less than one.
    const sixths = Array.from({ length: 6 }, () => 1 / 6).reduce((sum, each) => sum + each, 0)
    expect(sixths).not.toBe(1)
    const notes = [at(0, 1.04, 60), at(0, 1.04, 64), at(sixths, 1.04, 62), at(1, 1.04, 65)]
    expect(slurs(notes)).toEqual([
      [sixths, 62, [60, 64]],
      [1, 65, [60, 64]],
    ])
  })
})

describe('several lines of one part', () => {
  const TUNE = line(1.04, [
    [67, 1],
    [69, 1],
    [71, 1],
    [72, 1],
    [74, 1],
  ])
  const alone = slurs(TUNE)
  const chord = (beat: number, beats: number, ...notes: number[]): BeatNote[] =>
    notes.map((note) => ({ ...at(beat, 1.04 * beats, note), given: beats }))

  it('are each on a bow of their own', () => {
    expect(alone).toHaveLength(4)
    // One that is let go between its notes stays that way beside one that is not.
    const short = line(0.5, turns(5, 1), 0).map((each) => ({ ...each, note: each.note - 12 }))
    expect(slursIn([TUNE, short])).toEqual(alone)
    // Notes between those of the other.
    const behind = line(1.04, [
      [50, 1],
      [52, 1],
      [53, 1],
    ]).map((each) => ({ ...each, beat: each.beat + 0.5 }))
    expect(slursIn([TUNE, behind])).toEqual(
      [...alone, [1.5, 52, [50]], [2.5, 53, [52]]].sort((a, b) => Number(a[0]) - Number(b[0])),
    )
  })

  it('have their chords go on from each other under a tune', () => {
    const chords = [...chord(0, 4, 48, 52), ...chord(4, 4, 50, 53)]
    expect(slursIn([TUNE, chords])).toEqual([
      ...alone.slice(0, 3),
      [4, 50, [48, 52]],
      [4, 53, [48, 52]],
      ...alone.slice(3),
    ])
  })

  it('go on from each other where one ends and another begins', () => {
    const [first, then] = [TUNE.slice(0, 2), TUNE.slice(2)]
    expect(slursIn([first, then])).toEqual(alone)
    expect(slursIn([then, first, chord(0, 5, 36)])).toEqual(alone)
    // It has not ended where the other begins.
    const long = line(1.04, [
      [67, 1],
      [69, 1.5],
    ])
    expect(slursIn([long, then])).toEqual([alone[0], ...alone.slice(2)])
  })
})
