// When each note of a chord is struck and how long it is held, where more says
// so than the note itself: the instrument it is struck on, what its part
// strikes next in whichever section that is, the section that a pickup leads
// into, and a foot on the pedal. A beat is a second here.

import { describe, expect, it, vi } from 'vitest'

import {
  handOf,
  performNotes,
  type Performing,
  type PieceAt,
  type PlayerAt,
  type SectionAt,
  type StruckAt,
} from '../music/performing'

const note = (beat: number, pitch: number, beats = 1, over: Partial<StruckAt> = {}): StruckAt => ({
  ...{ atSec: beat, durSec: beats, note: pitch, gain: 0.72, beat },
  ...over,
})

/** Sections of so many beats, one after another. */
const sectionsOf = (...beats: readonly number[]): SectionAt[] =>
  beats.map((each, n) => ({
    ...{ name: `${n}`, round: 0, beat: beats.slice(0, n).reduce((sum, one) => sum + one, 0) },
    ...{ beats: each, beatsPerBar: 4, bpm: [60, 60], steady: false },
  }))

/** Every note struck as hard as it is written, so that nothing but when it is struck is left. */
const level: Performing = { ...handOf('piano'), voice: 0, contour: 0 }

const performed = (
  notes: readonly StruckAt[],
  {
    beats = [16],
    performing = level,
    ...over
  }: Partial<PieceAt & PlayerAt> & { beats?: number[] } = {},
): readonly StruckAt[] =>
  performNotes(notes, {
    ...{ part: 'keys', role: 'chords', instrument: 'felt-piano', drums: false, performing },
    ...{ seed: 1, loop: false, sections: sectionsOf(...beats) },
    ...{ secondsAt: (beat) => beat, beatAt: (sec) => sec },
    ...over,
  })

/** The milliseconds from each note's beat to when it is struck. */
const lateOf = (notes: readonly StruckAt[]): number[] =>
  notes.map(({ atSec, beat }) => 1000 * (atSec - beat))
const endOf = ({ atSec, durSec }: StruckAt): number => atSec + durSec

function expectNear(values: readonly number[], wanted: readonly number[]): void {
  expect(values).toHaveLength(wanted.length)
  values.forEach((value, n) => expect(value, `${n}`).toBeCloseTo(wanted[n], 6))
}

describe('a chord on an instrument that takes only so long for one', () => {
  const CHORD = [48, 51, 55, 58, 62, 65]
  /** The hand of a guitar, which spreads twice as far as a pianist's. The lowest note carries, so that the highest comes last. */
  const strum: Partial<PlayerAt> = { performing: { ...level, hand: 'guitar' }, role: 'bass' }
  const last = (over: Partial<PlayerAt>, chord = CHORD.map((pitch) => note(0, pitch))): number =>
    Math.max(...lateOf(performed(chord, { ...strum, ...over })))

  it('is struck within six tenths of that, whatever share is asked for', () => {
    expect(last({})).toBeCloseTo(2 * 39, 6)
    expect(last({ chordSec: 0.05 })).toBeCloseTo(30, 6)
    const wide: Performing = { ...level, hand: 'guitar', spread: 2, amount: 2 }
    expect(last({ chordSec: 0.05, performing: wide })).toBeCloseTo(30, 6)
    // One that takes longer than the hand does has all of what the hand makes of it.
    expect(last({ chordSec: 0.2 })).toBeCloseTo(2 * 39, 6)
  })

  it('has the lead of its line in that as well', () => {
    const leads = CHORD.map((pitch, n) =>
      note(0, pitch, 1, { gain: (60 + (n === 5 ? 36 : 0)) / 127 }),
    )
    const lateUnder = (chordSec?: number): number[] =>
      lateOf(performed(leads, { performing: level, chordSec }))
    expectNear(lateUnder(), [...Array<number>(5).fill(1.12 * 36 + 1.3), 0])
    expectNear(lateUnder(0.05), [...Array<number>(5).fill(30), 0])
    // One that is struck softer than its chord comes after that, by no more.
    const after = leads.map((each) => ({ ...each, gain: 156 / 127 - each.gain }))
    expect(lateOf(performed(after, { performing: level, chordSec: 0.05 }))[5]).toBeCloseTo(30, 6)
  })

  it('has less of the hand where it is rolled already, and none where that is all of it', () => {
    const rolled = (ms: number): number =>
      last(
        { chordSec: 0.05 },
        CHORD.map((pitch, n) => note(0, pitch, 1, { atSec: (n * ms) / 5000 })),
      )
    expect(rolled(20)).toBeCloseTo(30, 6)
    expect(rolled(40)).toBeCloseTo(40, 6)
  })
})

describe('one key that a part strikes twice at once', () => {
  it('goes down once: with the line, where one of the two carries that', () => {
    const chord = [note(0, 48), note(0, 60), note(0, 66, 2, { gain: 0.5 }), note(0, 66, 4)]
    const played = performed(chord)
    expect(played[3].atSec).toBe(0)
    expect(played[2].atSec).toBe(0)
    expect(played[1].atSec).toBeGreaterThan(0)
    // A line that is struck softer than what lies under it comes after that, and so does its key.
    const [loud, soft] = [{ gain: 0.9 }, { gain: 0.5 }]
    const under = [note(0, 48, 1, loud), note(0, 55, 1, loud), note(0, 66, 2, { gain: 0.4 })]
    const behind = 1.12 * 127 * ((0.9 + 0.9 + 0.4) / 3 - 0.5) - 1.3
    const after = performed([...under, note(0, 66, 4, soft)])
    expectNear(lateOf(after).slice(2), [behind, behind])
  })

  it('goes down with the first of the two where neither does, and each comes up when it did', () => {
    const chord = [note(0, 48), note(0, 55, 2), note(0, 55, 4), note(0, 60), note(0, 72)]
    const played = performed(chord, { performing: { ...level, length: 0 } })
    // Behind the lowest and before the next one up: 39 ms over all five, a quarter of it to each.
    expectNear(lateOf(played), [0, 39 / 4, 39 / 4, (3 * 39) / 4, 0])
    expectNear(played.slice(1, 3).map(endOf), [2, 4])
  })

  it('is struck as hard each time as it was', () => {
    const chord = [note(0, 48), note(0, 66, 2, { gain: 0.5 }), note(0, 66, 4)]
    expect(performed(chord).map(({ gain }) => gain)).toEqual([0.72, 0.5, 0.72])
  })
})

describe('the last chord of a section', () => {
  /** A 50th of a second before the next section begins. The lowest note carries. */
  const LAST = [note(3.98, 48, 0.02), note(3.98, 55, 0.02), note(3.98, 60, 0.02)]
  const widest = (after: readonly StruckAt[], over: Parameters<typeof performed>[1]): number =>
    Math.max(...lateOf(performed([...LAST, ...after], { role: 'bass', ...over }).slice(0, 3)))

  it('is spread over four tenths of the way to what its part strikes next', () => {
    expect(widest([note(4, 48)], { beats: [4, 4] })).toBeCloseTo(0.4 * 20, 6)
    // Nothing is near it where the part has rested by then, whatever the others do.
    expect(widest([], { beats: [4, 4] })).toBeCloseTo(29, 6)
    expect(widest([note(8, 48)], { beats: [4, 4, 4] })).toBeCloseTo(29, 6)
  })

  it('is spread over as much of the way to the first of the next round', () => {
    const first = [note(0, 48)]
    expect(widest(first, { beats: [4], loop: true })).toBeCloseTo(0.4 * 20, 6)
    expect(widest(first, { beats: [4] })).toBeCloseTo(29, 6)
    // A hand that is late there is over the end of the round, where the clock begins anew.
    const late = [note(0, 48, 1, { atSec: 3.998 })]
    expect(widest(late, { beats: [4], loop: true })).toBeCloseTo(0.4 * 18, 6)
  })

  it('is spread over as much of the way to a pickup that is written into its section', () => {
    const pickup = [note(4, 48, 1, { pickup: true }), note(5, 48)]
    expect(widest(pickup, { beats: [5, 4] })).toBeCloseTo(0.4 * 20, 6)
    // What its own section strikes on that beat is nearer where it is struck first.
    const own = note(4, 40, 1, { atSec: 3.99 })
    expect(widest([own, ...pickup], { beats: [5, 4] })).toBeCloseTo(0.4 * 10, 6)
  })

  it('is spread over as much of the way where it is a pickup, to what the section it is written into goes on with', () => {
    const pickup = LAST.map((each) => ({ ...each, pickup: true }))
    for (const loop of [true, false]) {
      // It leads into the first section again, or into the second.
      const over = { role: 'bass', loop, beats: loop ? [4] : [4, 4] }
      const played = performed([...pickup, note(3.99, 40, 0.01), note(0, 48), note(4, 48)], over)
      expect(Math.max(...lateOf(played.slice(0, 3))), `${loop}`).toBeCloseTo(0.4 * 10, 6)
    }
  })
})

describe('a pickup', () => {
  const PICKUP = [note(-1, 55, 0.5), note(-1, 64, 0.5), note(-0.5, 60, 0.5), note(-0.5, 67, 0.5)]
  const TUNE = [note(0, 72), note(1, 71), note(2, 69), note(4, 65, 2)]
  /** All of it from a beat on, its first beat being at a second of the piece. */
  const from = (notes: readonly StruckAt[], beats: number, seconds = beats): StruckAt[] =>
    notes.map((each) => ({
      ...{ ...each, beat: each.beat + beats, atSec: each.atSec + seconds },
      ...(each.beat < 0 && { pickup: true }),
    }))
  const hand: Performing = handOf('piano')
  /** When each is struck after its beat, how long and how hard. */
  const howOf = (notes: readonly StruckAt[], secondsAt = (beat: number): number => beat) =>
    notes.flatMap(({ atSec, beat, durSec, gain }) => [atSec - secondsAt(beat), durSec, gain])

  it('is played with the section it leads into, the first time as when the tune comes back', () => {
    // The piece begins with its pickup, a second before its first bar.
    const secondsAt = (beat: number): number => beat + 1
    const played = performed(
      [...from([...PICKUP, ...TUNE], 0, 1), ...from([...PICKUP, ...TUNE], 8, 9)],
      {
        ...{ beats: [8, 8], performing: hand, shape: 0.5 },
        ...{ secondsAt, beatAt: (sec) => sec - 1 },
      },
    )
    const [first, again] = [played.slice(0, 5), played.slice(8, 13)]
    expectNear(howOf(again, secondsAt), howOf(first, secondsAt))
    // It is led by its highest note, and goes on into the bar it leads to.
    expect(again[0].atSec - secondsAt(7)).toBeGreaterThan(0.001)
    expect(endOf(again[3])).toBeCloseTo(secondsAt(8) + 0.05, 6)
  })

  it('is so where the piece goes round, whose first pickup is played at its end', () => {
    const played = performed(
      [...from(PICKUP, 16), ...TUNE, ...from([...PICKUP, ...TUNE], 8)],
      // Two sections alike, so that the line goes on into each of them from the same.
      { beats: [8, 8], performing: hand, shape: 0.5, loop: true },
    )
    const [first, again] = [played.slice(0, 5), played.slice(8, 13)]
    expectNear(howOf(again), howOf(first))
    expect(first[0].beat).toBe(15)
    expect(first[0].atSec).toBeGreaterThan(15.001)
    expect(endOf(first[3])).toBeCloseTo(16.05, 6)
  })

  it('leaves the section that it is written into as it is without one', () => {
    const [over, next] = [{ beats: [8, 8] }, from(TUNE, 8)]
    const without = performed([...TUNE, note(6, 48, 2), ...next], over)
    const played = performed([...TUNE, note(6, 48, 2), ...from(PICKUP, 8), ...next], over)
    expectNear(howOf(played.slice(0, 5)), howOf(without.slice(0, 5)))
  })
})

describe('the last note of a section', () => {
  const heldFor = (beats: number, over: Partial<PlayerAt> = {}): number =>
    performed([note(0, 60, beats)], { beats: [16, 16], ...over })[0].durSec
  const bow: Performing = { ...level, hand: 'strings' }

  it('is let go no sooner than half a second before its end, for each share of the length', () => {
    expect(heldFor(16)).toBeCloseTo(15.5, 6)
    expect(heldFor(16, { performing: bow })).toBeCloseTo(16 - 1.4 * 0.5, 6)
    expect(heldFor(16, { performing: { ...level, length: 0.5 } })).toBeCloseTo(15.75, 6)
    expect(heldFor(16, { pedals: () => true })).toBeCloseTo(15.5, 6)
    // A short one keeps the share of it that it did.
    expect(heldFor(1)).toBeCloseTo(0.82, 6)
    expect(heldFor(2)).toBeCloseTo(1.64, 6)
    expect(heldFor(1, { pedals: () => true })).toBeCloseTo(0.55, 6)
    expect(heldFor(2, { pedals: () => true })).toBeCloseTo(1.5, 6)
  })
})

describe('a foot on the pedal', () => {
  it('is asked of each note: whether it holds that from when its key goes up until just before its end', () => {
    // It comes up at 5.5, under the second of the two that nothing follows.
    const holds = vi.fn((from: number, until: number) => until < 5.5 || from > 5.6)
    const played = performed([note(0, 60), note(2, 62), note(5, 64), note(9, 65)], {
      ...{ beats: [16, 16], pedals: holds },
    })
    expectNear(
      played.map(({ durSec }) => durSec),
      [0.55, 0.55, 0.82, 0.55],
    )
    const [, second] = holds.mock.calls
    expectNear(second, [2.55, 2.97])
  })

  it('is not asked where the next note is struck as this one ends, which holds it into that', () => {
    const holds = vi.fn(() => true)
    const [first] = performed([note(0, 60), note(1, 62)], { pedals: holds, beats: [16, 16] })
    expect(first.durSec).toBeCloseTo(1.05, 6)
    expect(holds).toHaveBeenCalledTimes(1)
  })
})

describe('a note that is held for less than the time it is given', () => {
  /** Each lasts for a half of the way to the next, which is so many seconds. */
  const halves = (apart: number, over: Parameters<typeof performed>[1] = {}): number[] => {
    const line = [0, 1, 2, 3].map((n) =>
      note(n * apart, 60 + n, apart / 2, { beats: apart, held: apart / 2 }),
    )
    return performed(line, { beats: [4, 4], ...over }).map(({ durSec }) => durSec / (apart / 2))
  }

  it('is let go as any other before a rest, however soon the next one is struck', () => {
    for (const apart of [1, 0.2, 0.1, 0.02]) {
      expectNear(halves(apart), [0.82, 0.82, 0.82, 0.82])
      expectNear(halves(apart, { joins: true }), [0.82, 0.82, 0.82, 0.82])
    }
  })

  it('is let go so too where another is struck just as it ends', () => {
    const under = note(0, 48, 1, { beats: 2, held: 1 })
    const [first] = performed([under, note(1, 72), note(2, 74)], { role: 'bass', beats: [4, 4] })
    expect(first.durSec).toBeCloseTo(0.82, 6)
  })
})

describe('a line on an instrument that joins what is held to the next note', () => {
  const joining = (notes: readonly StruckAt[], over: Parameters<typeof performed>[1] = {}) =>
    performed(notes, { joins: true, ...over })
  /** From when each is let go until the next is struck, in milliseconds. */
  const gapsIn = (notes: readonly StruckAt[]): number[] =>
    notes.slice(1).map((next, n) => 1000 * (next.atSec - endOf(notes[n])))

  it('has each note let go just as the next is struck, with nothing held into that', () => {
    const line = [note(0, 40), note(1, 43), note(2, 45), note(3, 40)]
    for (const gap of gapsIn(performed(line))) expect(gap).toBeCloseTo(-50, 6)
    for (const gap of gapsIn(joining(line))) {
      expect(gap).toBeGreaterThan(0)
      expect(gap).toBeLessThan(2)
    }
  })

  it('goes on where the next is a little late, and is struck where this one is', () => {
    const strays = [note(0, 40), note(1, 43, 1, { atSec: 1.012 }), note(2, 45), note(3, 40)]
    for (const gap of gapsIn(joining(strays))) {
      expect(gap).toBeGreaterThan(0)
      expect(gap).toBeLessThan(2)
    }
  })

  it('joins them where its document holds a note on over the next, however little that is', () => {
    const tied = [note(0, 40, 1.02, { beats: 1, held: 1.02 }), note(1, 43), note(2, 45)]
    const played = joining(tied)
    expect(played[0].durSec).toBe(1.02)
    expect(gapsIn(played)[1]).toBeGreaterThan(0)
    // It says so by how long the note is as well.
    expect(joining([note(0, 40, 1.02), note(1, 43)])[0].durSec).toBe(1.02)
    expect(joining([note(0, 40, 1.02, { beats: 1.02 }), note(1, 43)])[0].durSec).toBe(1.02)
  })

  it('lets go of a chord before the first note of the next one', () => {
    const chords = [0, 1].flatMap((beat) => [note(beat, 48), note(beat, 55), note(beat, 60)])
    const played = joining(chords, { role: 'bass' })
    const next = Math.min(...played.slice(3).map(({ atSec }) => atSec))
    for (const each of played.slice(0, 3)) expect(endOf(each)).toBeLessThan(next)
  })

  it('leaves something of a note however near the next one is', () => {
    const [first] = joining([note(0, 40, 0.0005), note(0.0005, 43)])
    expect(first.durSec).toBeCloseTo(0.001, 9)
  })

  it('ends a section before the next one is struck, though its last note strays into that', () => {
    const notes = [note(3.9, 40, 0.1, { atSec: 3.93 }), note(4, 43, 1, { atSec: 3.98 })]
    const [last] = joining(notes, { performing: { ...level, length: 0.1 }, beats: [4, 4] })
    expect(endOf(last)).toBeLessThan(3.98)
  })

  it('lets go of its last note before a rest as soon as any other instrument does', () => {
    const [first] = joining([note(0, 40), note(2, 43)])
    expect(first.durSec).toBeCloseTo(0.82, 6)
  })
})

describe('what is held under others on an instrument that joins what is held to the next note', () => {
  /** A beat that six thirds of one come to, one after another, which is a hair less than two. */
  const TWO = Array<number>(6)
    .fill(1 / 3)
    .reduce((sum, third) => sum + third, 0)
  /** What is played over it. The third comes a little early. */
  const TUNE = [note(0, 72), note(1, 74), note(TWO, 76, 1, { atSec: 1.996 }), note(3, 77)]
  /** One that lasts until a beat, five milliseconds late, which takes it over that. */
  const late = (beat: number, pitch: number, until: number): StruckAt =>
    note(beat, pitch, until - beat, { atSec: beat + 0.005 })
  /** When these are let go, that are struck under the tune. */
  const endsUnder = (
    under: readonly StruckAt[],
    over: Parameters<typeof performed>[1] = {},
  ): number[] => {
    const ends = performed([...under, ...TUNE], { joins: true, ...over })
      .slice(0, under.length)
      .map(endOf)
    expect(ends).toHaveLength(under.length)
    return ends
  }
  const areJustBefore = (sec: number) => (ends: readonly number[]) =>
    ends.length > 0 && ends.every((end) => end < sec && end > sec - 0.002)

  it('is let go just before what is struck where it is written to end', () => {
    const chord = [48, 52, 55].map((pitch) => late(0, pitch, 2))
    // The strings of a strum, each struck while the ones before it are held.
    const strum = [48, 52, 55].map((pitch, n) => late(0.04 * n, pitch, 2))
    for (const under of [chord, strum]) {
      expect(endsUnder(under)).toSatisfy(areJustBefore(1.996))
      // As well where that is in the next section.
      expect(endsUnder(under, { beats: [2, 2] })).toSatisfy(areJustBefore(1.996))
      // Any other instrument strikes the next one all the same.
      expectNear(endsUnder(under, { joins: false }), [2.005, 2.005, 2.005])
    }
  })

  it('is let go just before the next round where it is written to end with this one', () => {
    const chord = [48, 52, 55].map((pitch) => late(2, pitch, 4))
    expect(endsUnder(chord, { beats: [4], loop: true })).toSatisfy(areJustBefore(4))
    // With nothing after it, it is over when it is.
    expectNear(endsUnder(chord, { beats: [4] }), [4.005, 4.005, 4.005])
  })

  it('goes on over what comes before that, as its document has it', () => {
    const until = [1.5, 2.02, 2.5]
    const under = until.map((beat, n) => late(0, 48 + 4 * n, beat))
    expectNear(
      endsUnder(under),
      until.map((beat) => beat + 0.005),
    )
  })
})

describe('a note that strays over the next one by a little', () => {
  it('is held into that as far as any other, on an instrument that strikes each key', () => {
    const [first] = performed([note(0, 40, 1, { durSec: 1.02 }), note(1, 43)])
    expect(endOf(first)).toBeCloseTo(1.05, 6)
  })
})
