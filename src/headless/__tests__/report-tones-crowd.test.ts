// What rings as a cymbal does has no tone: many uneven lines high up carry it,
// however strong one line under them is. A few lines, lines that are the
// overtones of a note, and a low note under all of them are heard as before.

import { describe, expect, it, vi } from 'vitest'

import { hearTones, type HeardTone, thinnedTo } from '../report/tones'
import { isCrowd, isDrumUnder } from '../report/tones-crowd'
import { type Line } from '../report/tones-lines'
import { cymbalOf } from './cymbal-support'
import { type MadeTone, soundOf } from './harmony-support'

vi.setConfig({ testTimeout: 60_000 })

const FRAMES = 40

/** A line that stands still at a note for all of a sound, or for some of its frames. */
const line = (note: number, db: number, { from = 0, to = FRAMES } = {}): Line => ({
  from,
  note: new Float32Array(to - from).fill(note),
  level: new Float32Array(to - from).fill(db),
})

/** So many lines from F sharp 6 up, three quarters of a half step from each other, which are no multiples of A4. */
const high = (count: number, db = -20): Line[] =>
  Array.from({ length: count }, (_, i) => line(90.2 + 0.75 * i, db))

const A4 = { from: 0, to: FRAMES, note: 69, borneOut: 0 }

describe('a crowd of lines', () => {
  const strong = line(69, -14)

  it('is sixteen lines that last from F sharp 6 up, beside however strong a lower one', () => {
    expect(isCrowd([A4], [strong, ...high(16)], [])).toBe(true)
    expect(isCrowd([A4], [strong, ...high(15)], [])).toBe(false)
    // One more lies a half step under them.
    expect(isCrowd([A4], [strong, line(88.8, -20), ...high(15)], [])).toBe(false)
  })

  it('has none that is over soon, and none much softer than the strongest', () => {
    const [last, ...others] = high(16)
    expect(isCrowd([A4], [strong, ...others, line(last.note[0], -28)], [])).toBe(true)
    expect(isCrowd([A4], [strong, ...others, line(last.note[0], -30)], [])).toBe(false)
    // Of the forty frames 36 are looked at, and 22 of those are three fifths.
    expect(isCrowd([A4], [strong, ...others, line(last.note[0], -20, { to: 26 })], [])).toBe(true)
    expect(isCrowd([A4], [strong, ...others, line(last.note[0], -20, { to: 25 })], [])).toBe(false)
  })

  it('may lose its lines and find them again a little beside where they were', () => {
    const halves = (off: number): Line[] =>
      Array.from({ length: 16 }, (_, i) => 90.2 + 1.5 * i).flatMap((note) => [
        line(note, -20, { to: 22 }),
        line(note + off, -20, { from: 22 }),
      ])
    expect(isCrowd([A4], [strong, ...halves(0.3)], [])).toBe(true)
    expect(isCrowd([A4], [strong, ...halves(0.6)], [])).toBe(false)
  })

  it('is looked for after the click of a stroke, and in the first second and a half', () => {
    const over = (to: number): Line[] => high(16).map(({ note }) => line(note[0], -20, { to }))
    const lasts = (to: number): readonly [typeof A4] => [{ ...A4, to }]
    // Ten frames are not three fifths of a note of sixteen without its first four.
    expect(isCrowd(lasts(16), [strong, ...over(10)], [])).toBe(false)
    expect(isCrowd(lasts(15), [strong, ...over(10)], [])).toBe(true)
    const long = line(69, -14, { to: 400 })
    expect(isCrowd(lasts(400), [long, ...over(60)], [])).toBe(true)
    // Of what is shorter than six frames nothing is known.
    expect(isCrowd(lasts(6), [strong, ...high(16)], [])).toBe(true)
    expect(isCrowd(lasts(5), [strong, ...high(16)], [])).toBe(false)
  })

  it('carries a third of what it is heard with', () => {
    // Sixteen lines at -28 dB have a power of 0.025, and one at -13 dB has 0.05.
    expect(isCrowd([A4], [line(69, -13), ...high(16, -27)], [])).toBe(true)
    expect(isCrowd([A4], [line(69, -13), ...high(16, -27.9)], [])).toBe(false)
  })

  it('is not hidden by a low drum under it, however strong that is', () => {
    expect(isCrowd([A4], [strong, line(44, 0), ...high(16)], [])).toBe(true)
    expect(isCrowd([A4], [strong, line(46, 0), ...high(16)], [])).toBe(false)
  })

  it('lies for a fifth of it in the series of no tone', () => {
    // From the fifth to the sixteenth multiple of an E flat 4, all over F sharp 6, and the fifth of an F4.
    const [low, over] = [63, 65].map((note) => ({ ...A4, note, borneOut: 5 }))
    const multiple = (note: number, n: number): Line => line(note + 12 * Math.log2(n), -20)
    const series = [
      ...Array.from({ length: 12 }, (_, i) => multiple(low.note, i + 5)),
      multiple(over.note, 5),
    ]
    const loose = [91.7, 93.4, 95.5, 97.9].map((note) => line(note, -20))
    const tones = [low, over]
    expect(isCrowd([low], [...series.slice(0, 12), ...loose], tones)).toBe(true)
    expect(isCrowd([low], [...series, ...loose.slice(1)], tones)).toBe(false)
    // Overtones are never quite where they should be, and a tone may begin later than the note.
    const near = series.map(({ note }) => line(note[0] + 0.3, -20))
    expect(isCrowd([low], [...near, ...loose.slice(1)], tones)).toBe(false)
    const late = (from: number): boolean =>
      isCrowd([low], [...series, ...loose.slice(1)], [low, { ...over, from }])
    expect([late(27), late(31)]).toEqual([false, true])
    // Of a tone that no overtone bears out no series is known.
    const bare = tones.map((tone) => ({ ...tone, borneOut: 1 }))
    expect(isCrowd([A4], [...series, ...loose.slice(1)], bare)).toBe(true)
  })

  it('has more than half of the notes that are heard in it', () => {
    const later = { ...A4, from: 100, to: 140 }
    const alone = line(69, -14, { from: 100, to: 140 })
    const [one, two] = [[strong, ...high(16)], [alone]]
    expect(isCrowd([A4, later], [...one, ...two], [])).toBe(false)
    expect(isCrowd([A4, { ...A4, note: 90.2 }, later], [...one, ...two], [])).toBe(true)
    expect(isCrowd([], [...one, ...two], [])).toBe(false)
  })
})

describe('a low note under a crowd', () => {
  const crowd = [line(69, -14), ...high(16)]
  const low = { ...A4, note: 33 }

  it('is that of a drum, where something as low is hardly softer than the strongest line', () => {
    expect(isDrumUnder(low, [...crowd, line(33, 0)])).toBe(true)
    expect(isDrumUnder(low, [...crowd, line(33, -28)])).toBe(true)
    // The pitch of a drum falls, so its line need not lie at the note for all of it.
    expect(isDrumUnder(low, [...crowd, line(38, -28)])).toBe(true)
  })

  it('is none where it is a floor that shakes, or lies too high for a drum', () => {
    expect(isDrumUnder(low, [...crowd, line(33, -30)])).toBe(false)
    expect(isDrumUnder(low, crowd)).toBe(false)
    expect(isDrumUnder(A4, crowd)).toBe(false)
  })
})

describe('what is heard by ear', () => {
  const notesIn = (tones: readonly HeardTone[]): number[] =>
    [...new Set(tones.map(({ note }) => Math.round(note)))].sort((a, b) => a - b)

  it.each([1, 2, 3])('is no tone of cymbal %i, at any level and whoever plays it', (seed) => {
    for (const low of [459, 271]) {
      const sides = thinnedTo(cymbalOf({ seed, low }))
      expect(hearTones({ sides }).tones).toEqual([])
      expect(hearTones({ sides, struck: true }).tones).toEqual([])
      const soft = sides.map((side) => side.map((value) => value / 50))
      const heard = hearTones({ sides: soft })
      expect(heard.tones).toEqual([])
      // It sounds, though it has no note.
      expect(Math.max(...heard.power)).toBeGreaterThan(0)
    }
  })

  it('is every note of a chord whose overtones are as many, and lie at its multiples', () => {
    // From F sharp 6 up the three have more than sixteen overtones, all of them as loud.
    const partials = Array.from({ length: 16 }, (_, n) => n + 1)
    const chord = [50, 57, 61].map((note): MadeTone => [note, 0, 6, { gain: 0.02, partials }])
    const { tones } = hearTones({ sides: soundOf(chord, { beats: 8 }) })
    expect(notesIn(tones)).toEqual([50, 57, 61])
  })

  it.each([0.2, 2])('is a low drum alone under a cymbal that is mixed at %d', (gain) => {
    const drum = soundOf([[33, 0, 2, { gain: 0.5, partials: 1 }]], { beats: 6 })
    const [ride] = thinnedTo(cymbalOf())
    const both = drum.map((side) => side.map((value, n) => value + gain * ride[n]))
    expect(notesIn(hearTones({ sides: both, struck: true }).tones)).toEqual([33])
    expect(notesIn(hearTones({ sides: both }).tones)).toEqual([33])
  })

  it('is a bar that rings alone, however often a low drum is struck under a cymbal after it', () => {
    const made: MadeTone[] = [
      [75, 0, 2, { gain: 0.2, dies: 12, partials: [1, 2.76, 5.4] }],
      ...[2, 5, 8].map((beat): MadeTone => [33, beat, 2, { gain: 0.5, partials: 1 }]),
    ]
    const [sound] = soundOf(made, { beats: 11 })
    const [ride] = thinnedTo(cymbalOf({ seconds: 1.5 }))
    const beat = sound.length / 11
    for (const at of [2, 5, 8]) {
      const from = Math.round(at * beat)
      for (let n = 0; n < ride.length; n += 1) sound[from + n] += ride[n]
    }
    expect(notesIn(hearTones({ sides: [sound], struck: true }).tones)).toEqual([33, 75])
  })

  it('is a bar that has a few uneven lines', () => {
    const bar = soundOf([[75, 0, 4, { gain: 0.2, dies: 12, partials: [1, 2.76, 5.4] }]], {
      beats: 6,
    })
    expect(notesIn(hearTones({ sides: bar, struck: true }).tones)).toEqual([75])
  })
})
