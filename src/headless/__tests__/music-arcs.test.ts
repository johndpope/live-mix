import { describe, expect, it } from 'vitest'
import { arcsOf, liftAt, weightOf } from '../music/arcs'
import { readNotes } from '../music'
import { type BeatNote } from '../music/types'

/** The notes of a text in bars of four beats, or of as many as it is told. */
const line = (text: string, bars: number, beatsPerBar = 4, pickup = 0): readonly BeatNote[] => {
  const { value, issues } = readNotes(text, { bars, beatsPerBar, pickup })
  expect(issues.filter(({ kind }) => kind === 'wrong')).toEqual([])
  return value
}
const arcs = (text: string, bars: number, beatsPerBar = 4): number[][] =>
  arcsOf(line(text, bars, beatsPerBar), beatsPerBar).map(({ from, to, peak }) => [from, to, peak])

describe('the phrases of a line', () => {
  it('end where it rests for a beat, and go to their highest note', () => {
    expect(arcs('C4:1 D4:1 G4:1 r:1 | r:1 E4:1 A4:1 C4:1', 2)).toEqual([
      [0, 3, 2],
      [5, 8, 6],
    ])
  })

  it('end at a beat of rest after half a bar, and at half of one after two bars', () => {
    const begins = (text: string, bars: number): number[] => arcs(text, bars).map(([from]) => from)
    expect(begins('C4:1 r:1 D4:2 | C4:4', 2)).toEqual([0, 2])
    expect(begins('C4:1/2 r:1 D4:5/2 | C4:4', 2)).toEqual([0])
    expect(begins('C4:2 r:7/8 D4:9/8 | C4:4', 2)).toEqual([0])
    expect(begins('C4:4 | C4:4 | r:1/2 C4:7/2', 3)).toEqual([0, 8.5])
    expect(begins('C4:4 | C4:4 | r:3/8 C4:29/8', 3)).toEqual([0])
    // One and three thirds of a beat add up to a hair less than two.
    expect(1 + 1 / 3 + 1 / 3 + 1 / 3).toBeLessThan(2)
    expect(arcs('C4:1 r:1/3 r:1/3 r:1/3 D4:2 | C4:4', 2)[1]?.[0]).toBeCloseTo(2)
  })

  it('go on over the short rests of a pattern for two bars', () => {
    const bar = 'C4:.5 r:.5 C4:.5 r:.5 C4:.5 r:.5 C4:.5 r:.5'
    expect(arcs([bar, bar, bar, bar].join(' | '), 4).map(([from]) => from)).toEqual([0, 8])
  })

  it('are four bars long where it does not rest, and one bar that is left over stays with them', () => {
    const bars = (count: number): string => Array.from({ length: count }, () => 'C4:4').join(' | ')
    const ends = (count: number): number[][] =>
      arcs(bars(count), count).map(([from, to]) => [from, to])
    expect(ends(4)).toEqual([[0, 16]])
    expect(ends(5)).toEqual([[0, 20]])
    expect(ends(8)).toEqual([
      [0, 16],
      [16, 32],
    ])
    // The last note goes on for longer than the bar that is left over.
    expect(arcs(`${bars(4)} | C4:8`, 6).map(([from, to]) => [from, to])).toEqual([
      [0, 16],
      [16, 24],
    ])
  })

  it('are counted from the bar they begin in, and from the one after a pickup', () => {
    const late = 'r:1 C4:3 | C4:4 | C4:4 | C4:4 | C4:4 | C4:4 | C4:4 | C4:4'
    expect(arcs(late, 8).map(([from]) => from)).toEqual([1, 16])
    const early = 'r:3 C4:1 | C4:4 | C4:4 | C4:4 | C4:4 | C4:4 | C4:4 | C4:4'
    expect(arcs(early, 8).map(([from]) => from)).toEqual([3, 20])
  })

  it('go to the one of two notes as high that is nearer to their usual place, and to none where they hardly move', () => {
    expect(arcs('G4:1 C4:1 D4:1 G4:1 | C4:4', 2)).toEqual([[0, 8, 3]])
    expect(arcs('C4:1 D4:1 C4:1 G4:1 | C4:1 D4:1 C4:1 G4:1', 2)).toEqual([[0, 8, 3]])
    expect(arcs('C4:4 | D4:4', 2)).toEqual([[0, 8, 4.8]])
    expect(arcs('C4:4 | Eb4:4', 2)).toEqual([[0, 8, 4]])
  })

  it('go by the highest note of each chord, whichever of its notes is written first', () => {
    expect(arcs('[C3 C4]:1 [A4 C3]:1 [C3 D4]:2', 1)).toEqual([[0, 4, 1]])
  })

  it('are told where they are one note or one chord by itself', () => {
    const phrases = arcsOf(line('[C4 E4]:1 r:3 | C4:1 D4:1 r:2 | G4:1 r:3', 3), 4)
    expect(phrases.map(({ from, alone }) => [from, alone])).toEqual([
      [0, true],
      [4, undefined],
      [8, true],
    ])
  })

  it('take the strings of a strum as one chord, on the beat that it is struck for', () => {
    const strum = (stroke: number, beats: number, notes: readonly number[]): BeatNote[] =>
      notes.map((note, k) => ({
        ...{ beat: stroke + k / 25, beats: beats - k / 25 },
        ...{ note, velocity: 0.72, stroke },
      }))
    expect(arcsOf(strum(0, 4, [48, 52, 55]), 4)).toEqual([
      { from: 0, to: 4, peak: 2.4, alone: true },
    ])
    const two = [...strum(0, 2, [48, 52, 55]), ...strum(2, 2, [52, 55, 60])]
    expect(arcsOf(two, 4)).toEqual([{ from: 0, to: 4, peak: 2 }])
  })

  it('are the same however much of its time each note is held for', () => {
    const notes = line('C4:1 D4:1 G4:1 r:1 | E4:2 C4:2 | E4:1 G4:1 A4:1.5 r:.5 | D4:2 C4:2', 4)
    const phrases = arcsOf(notes, 4)
    // After a beat of rest, and after half of one where it has gone on for two bars.
    expect(phrases.map(({ from }) => from)).toEqual([0, 4, 12])
    for (const hold of [0.05, 0.5, 1.04, 1.5]) {
      const held = notes.map((note) => ({ ...note, beats: hold * note.beats, given: note.beats }))
      expect(arcsOf(held, 4), `held for ${hold}`).toEqual(phrases)
    }
  })

  it('are those of everything that is played at once', () => {
    const tune = line('r:4 | r:2 G4:1 E4:1', 2)
    const bass = line('C2:4 | G2:4', 2)
    expect(arcsOf([...bass, ...tune], 4)).toEqual([{ from: 0, to: 8, peak: 6 }])
    expect(arcsOf([], 4)).toEqual([])
    // A rest of one of them is none while another goes on.
    const [rests, goesOn] = [line('C4:1 r:3 | G4:4', 2), line('C2:8', 2)]
    const one = [{ from: 0, to: 8, peak: 4 }]
    expect(arcsOf([...goesOn, ...rests], 4)).toEqual(one)
    expect(arcsOf([...rests, ...goesOn], 4)).toEqual(one)
  })

  it('end where the next begins, also where a note is held over into that', () => {
    const tune = line(Array.from({ length: 8 }, () => 'C4:4').join(' | '), 8)
    const over = line('r:12 | C2:8 | r:12', 8)
    expect(arcsOf([...tune, ...over], 4).map(({ from, to }) => [from, to])).toEqual([
      [0, 16],
      [16, 32],
    ])
  })

  it('come home where their last note is held for as long as it is told, however long that goes on', () => {
    const held = (bars: number): readonly BeatNote[] =>
      line(`C4:1 D4:1 C4:1 D4:1 | C4:${4 * bars}`, 1 + bars)
    expect(arcsOf(held(3), 4)).toEqual([{ from: 0, to: 16, peak: 0.6 * 16 }])
    expect(arcsOf(held(3), 4, 4)).toEqual([{ from: 0, to: 16, peak: 0.6 * 8, home: 8 }])
    expect(arcsOf(held(1), 4, 4)).toEqual([{ from: 0, to: 8, peak: 0.6 * 8 }])
    // One that the next phrase begins under is over there.
    const next = line('C4:4 | D4:4 | r:.5 C4:3.5', 3)
    expect(arcsOf(next, 4, 3).map(({ to, home }) => [to, home])).toEqual([
      [8, 7],
      [12, 11.5],
    ])
  })
})

describe('how full a phrase is', () => {
  const phrase = [{ from: 2, to: 10, peak: 7 }]

  it('rises to its peak and falls to its end', () => {
    const over = [2, 4, 6, 7, 8, 9, 9.999].map((beat) => liftAt(phrase, beat))
    expect(over[0]).toBeCloseTo(-0.6)
    expect(over[3]).toBeCloseTo(1)
    expect(over[6]).toBeCloseTo(-1)
    expect(over.slice(0, 4)).toEqual([...over.slice(0, 4)].sort((a, b) => a - b))
    expect(over.slice(3)).toEqual([...over.slice(3)].sort((a, b) => b - a))
    // It is gentle at both its ends: a fourth of the way is less than a sixth of the rise, or of the fall.
    const gentle = (1 - Math.cos(Math.PI / 4)) / 2
    expect(liftAt(phrase, 2 + 5 / 4)).toBeCloseTo(-0.6 + 1.6 * gentle)
    expect(liftAt(phrase, 7 + 3 / 4)).toBeCloseTo(1 - 2 * gentle)
  })

  it('has fallen away once it has come home, and stays so while its last note goes on', () => {
    const long = [{ from: 0, to: 20, peak: 4, home: 8 }]
    expect(liftAt(long, 6)).toBeCloseTo(0)
    expect([8, 12, 19].map((beat) => liftAt(long, beat))).toEqual([-1, -1, -1])
    expect(liftAt(long, 20)).toBe(0)
  })

  it('falls from its start where that is its highest note, and is nothing beside it', () => {
    const falling = [{ from: 1 / 3, to: 4, peak: 1 / 3 }]
    expect(liftAt(falling, 1 / 3)).toBeCloseTo(1)
    // A beat that was a second in between comes back a hair before itself.
    expect(liftAt(falling, 1 / 3 - 1e-12, 1 / 3)).toBeCloseTo(1)
    expect(liftAt(phrase, 1)).toBe(0)
    expect(liftAt(phrase, 10)).toBe(0)
  })
})

describe('how full the phrase of a note is', () => {
  it('stays what it was at its end while the note goes on, whatever begins there', () => {
    const arcs = [
      { from: 0, to: 4, peak: 2 },
      { from: 4, to: 8, peak: 6 },
    ]
    expect(liftAt(arcs, 5, 3)).toBeCloseTo(-1, 6)
    expect(liftAt(arcs, 5)).toBeGreaterThan(0)
    expect(liftAt(arcs, 9, 5)).toBeCloseTo(-1, 6)
    expect(liftAt(arcs, 5, 9)).toBe(0)
  })
})

describe('how much a beat weighs', () => {
  it('is most for the first of its bar, and least between beats', () => {
    expect([0, 1, 2, 3, 4, 1.5, 1.25].map((beat) => weightOf(beat, 4))).toEqual([
      1, 0, 0.5, 0, 1, -0.5, -0.8,
    ])
    expect([0, 1, 2, 3].map((beat) => weightOf(beat, 3))).toEqual([1, 0, 0, 1])
    // A pickup is the end of a bar, and a beat that came from a sum is still the one it is a hair beside.
    expect(weightOf(-1, 4)).toBe(0)
    expect([4, 1, 1.5].map((beat) => weightOf(beat - 1e-9, 4))).toEqual([1, 0, -0.5])
  })
})
