import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { applyFeel, type Feel } from '../music/feel'
import { readNotes } from '../music/notes'
import { type BeatNote } from '../music/types'

/** Notes at some times, each half a beat long. */
const at = (...beats: number[]): BeatNote[] =>
  beats.map((beat) => ({ beat, beats: 0.5, note: 60, velocity: 0.5 }))

const felt = (
  notes: readonly BeatNote[],
  feel: Feel,
  seed = 1,
  place = ['keys', 'A'],
): BeatNote[] => applyFeel(notes, feel, seed, place, ({ note }) => note)

describe('swing', () => {
  it('gives the first half of a pair its share, and bends the ends of notes with it', () => {
    const swung = felt(at(0, 0.5, 1, 1.5), { swing: 2 / 3 })
    const wanted = [
      [0, 2 / 3],
      [2 / 3, 1 / 3],
      [1, 2 / 3],
      [5 / 3, 1 / 3],
    ]
    swung.forEach(({ beat, beats }, i) => {
      expect(beat).toBeCloseTo(wanted[i][0], 12)
      expect(beats).toBeCloseTo(wanted[i][1], 12)
    })
    // A quarter of the way through a pair is a third, and a pickup is bent as well.
    const [third, late, pickup] = felt(at(0.25, 0.75, -0.5), { swing: 2 / 3 })
    expect(third.beat).toBeCloseTo(1 / 3, 12)
    expect(late.beat).toBeCloseTo(5 / 6, 12)
    expect(pickup.beat).toBeCloseTo(-1 / 3, 12)
  })

  it('is of sixteenths where the grid says so, and is none at a half', () => {
    const [first, off, second] = felt(at(0, 0.25, 0.5), { swing: 0.6, grid: 0.25 })
    expect([first.beat, second.beat]).toEqual([0, 0.5])
    expect(off.beat).toBeCloseTo(0.3, 12)
    expect(felt(at(0, 0.25, 0.5, 1.75), { swing: 0.5 })).toEqual(at(0, 0.25, 0.5, 1.75))
    expect(felt(at(0, 0.3), {})).toEqual(at(0, 0.3))
  })

  it('never makes two notes change places, or one end before it begins', () => {
    const random = seededRandom(5, 'swing')
    const times = Array.from({ length: 200 }, () => random() * 8 - 1).sort((a, b) => a - b)
    for (const swing of [0, 0.3, 0.5, 2 / 3, 0.8, 1]) {
      const swung = felt(at(...times), { swing })
      swung.forEach(({ beat, beats }, i) => {
        expect(beats).toBeGreaterThan(0)
        if (i > 0) expect(beat).toBeGreaterThan(swung[i - 1].beat)
      })
    }
  })
})

describe('a hand that is not exact', () => {
  const many = at(...Array.from({ length: 2000 }, (_, i) => i / 4))

  it('strays from its place by so much at most, and most often by little', () => {
    const strays = felt(many, { shift: 0.04 }).map(({ beat }, i) => beat - many[i].beat)
    expect(Math.max(...strays.map(Math.abs))).toBeLessThanOrEqual(0.04)
    expect(Math.max(...strays.map(Math.abs))).toBeGreaterThan(0.03)
    // Even draws would leave half of them in the inner half.
    expect(strays.filter((stray) => Math.abs(stray) < 0.02).length).toBeGreaterThan(1300)
    // As often early as late.
    expect(Math.abs(strays.reduce((sum, stray) => sum + stray, 0) / 2000)).toBeLessThan(0.002)
  })

  it('plays the notes of a chord together and keeps their length', () => {
    const chords = readNotes('[C4 E4 G4]:1/3 C4 E4 [D4 F4]:3', { beatsPerBar: 4, bars: 1 }).value
    const played = felt(chords, { shift: 0.05 })
    expect(new Set(played.slice(0, 3).map(({ beat }) => beat)).size).toBe(1)
    expect(played[5].beat).toBe(played[6].beat)
    expect(new Set(played.map(({ beat }) => beat)).size).toBe(4)
    expect(played.map(({ beats }) => beats)).toEqual(chords.map(({ beats }) => beats))
    // One third after another adds up to a beat, or nearly: it is one time all the same.
    const third = { ...at(0)[0], beat: 1 / 3 + 1 / 3 + 1 / 3 - 1e-12 }
    const [sum, whole] = felt([third, at(1)[0]], { shift: 0.05 })
    expect(sum.beat).toBeCloseTo(whole.beat, 10)
  })

  it('plays each note as hard as it happens to, within so much, and never silent or past full', () => {
    const loud = felt(many, { loud: 0.2 }).map(({ velocity }) => velocity - 0.5)
    expect(Math.max(...loud.map(Math.abs))).toBeLessThanOrEqual(0.2)
    expect(Math.max(...loud.map(Math.abs))).toBeGreaterThan(0.15)
    const chord = readNotes('[C4 E4 G4]:4', { beatsPerBar: 4, bars: 1 }).value
    expect(new Set(felt(chord, { loud: 0.2 }).map(({ velocity }) => velocity)).size).toBe(3)
    for (const velocity of [0.02, 0.99]) {
      const ends = felt(
        many.map((note) => ({ ...note, velocity })),
        { loud: 0.5 },
      )
      expect(Math.min(...ends.map((note) => note.velocity))).toBeGreaterThan(0)
      expect(Math.max(...ends.map((note) => note.velocity))).toBeLessThanOrEqual(1)
    }
  })
})

describe('what a feel is drawn from', () => {
  const feel: Feel = { swing: 0.6, shift: 0.03, loud: 0.2 }
  const bars = (count: number): BeatNote[] =>
    readNotes('[D4 F4]:1 A4:0.5 G4:1.5 E4:1', { beatsPerBar: 4, bars: count }).value

  it('is the same for one seed and place, and another for another', () => {
    expect(felt(bars(8), feel)).toEqual(felt(bars(8), feel))
    expect(felt(bars(8), feel, 2)).not.toEqual(felt(bars(8), feel))
    expect(felt(bars(8), feel, 1, ['bass', 'A'])).not.toEqual(felt(bars(8), feel))
  })

  it('leaves the other notes as they were when one is added, wherever it is', () => {
    const before = felt(bars(8), feel)
    const added: BeatNote = { beat: 29, beats: 1, note: 72, velocity: 0.7 }
    const isAdded = ({ note }: BeatNote): boolean => note === 72
    // In bar 8, in the middle of the list, at a time of its own and at one that is taken.
    for (const beat of [29, 28.75, 28, 0]) {
      const notes = [...bars(8), { ...added, beat }].sort((a, b) => a.beat - b.beat)
      const after = felt(notes, feel)
      expect(after.filter((note) => !isAdded(note))).toEqual(before)
      expect(after.filter(isAdded)).toHaveLength(1)
    }
  })

  it('keeps whatever else a note carries, and changes none that it was handed', () => {
    const hits = [{ voice: 'kick', beat: 0.5, beats: 0.25, velocity: 0.7 }]
    const [hit] = applyFeel(hits, feel, 1, ['drums'], ({ voice }) => voice)
    expect(hit.voice).toBe('kick')
    expect(hit.beat).not.toBe(0.5)
    expect(hits).toEqual([{ voice: 'kick', beat: 0.5, beats: 0.25, velocity: 0.7 }])
  })
})
