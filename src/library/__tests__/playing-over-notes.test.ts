// What is struck over notes, and what only looks as if it were: a low note, a
// pluck and a held bass have something of a drum each.

import { describe, expect, it, vi } from 'vitest'
import { type Playing, type PlayingGrid } from '../playing'
import { burst, heardIn, kicksAndHats, SAMPLE_RATE, type Tone, tones } from './played-set'

// Others may use the machine as well, and then a test of many sounds takes a while.
vi.setConfig({ testTimeout: 30_000 })

const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]
const GRID: PlayingGrid = { bpm: 120, beats: 16, beatsPerBar: 4 }
const EIGHTHS = Array.from({ length: 32 }, (_, i) => i / 4)

const drumsIn = ({ strokes }: Playing): string[] =>
  strokes.map(({ drums }) => [...drums].sort().join(' '))
const notesIn = ({ notes }: Playing): number[] => notes.map(({ note }) => Math.round(note))
const both = (one: Float32Array, other: Float32Array): Float32Array =>
  one.map((value, i) => value + other[i])

describe('what is struck over chords', () => {
  /** A minor, F, C and G, a bar of each, over their roots. */
  const held = [
    [45, 60, 64, 69],
    [41, 60, 65, 69],
    [48, 60, 64, 67],
    [43, 59, 62, 67],
  ]
  const over = (chords: readonly (readonly number[])[], level: number): Float32Array =>
    tones(
      8,
      chords.flatMap((chord, bar) =>
        chord.map((note): Tone => ({
          atSec: 2 * bar,
          endSec: 2 * bar + 1.97,
          note,
          partials: [1, 0.5, 0.25, 0.12],
          level: (sec) => level * Math.exp(-sec / 3),
        })),
      ),
    )
  const chords = over(held, 0.6)

  it('is a shaker, though its highs are hardly over the rest of it', () => {
    // A noise with nothing low in it, and less and less over 5 kHz.
    let shaker: Float32Array = new Float32Array(chords.length)
    EIGHTHS.forEach((atSec, i) => burst(shaker, atSec, 0.2, 0.04, i))
    const beside = (by: number) => (value: number, i: number, all: Float32Array) =>
      value + by * (all[i - 1] ?? 0)
    for (let i = 0; i < 2; i += 1) shaker = shaker.map(beside(-1))
    for (let i = 0; i < 16; i += 1) shaker = shaker.map(beside(1)).map((value) => value / 2)
    const { strokes } = heardIn([both(chords, shaker)], GRID)
    expect(strokes.map(({ drums }) => drums.includes('hat'))).toEqual(EIGHTHS.map(() => true))
  })

  it('is the hat of a toy, which is no more than a few high tones', () => {
    const hats = EIGHTHS.flatMap((atSec) =>
      [6300, 8000, 10100].map((hz): Tone => ({
        ...{ atSec, endSec: atSec + 0.24, note: 69 + 12 * Math.log2(hz / 440), attackSec: 0.001 },
        level: (sec) => 0.2 * Math.exp(-sec / 0.04),
      })),
    )
    expect(drumsIn(heardIn([both(chords, tones(8, hats))], GRID))).toEqual(EIGHTHS.map(() => 'hat'))
  })

  it('is no kick where it is a bass that stays on one note', () => {
    for (const note of [33, 36]) {
      const bass = tones(
        8,
        EIGHTHS.filter((atSec) => atSec % 0.5 === 0).map((atSec): Tone => ({
          ...{ atSec, endSec: atSec + 0.45, note, partials: [1, 0.5, 0.3], attackSec: 0.003 },
          level: (sec) => 1.5 * Math.exp(-sec / 0.3),
        })),
      )
      const upper = over(
        held.map(([, ...rest]) => rest),
        0.4,
      )
      expect(drumsIn(heardIn([both(upper, bass)], GRID)), `on ${note}`).toEqual([])
    }
  })
})

describe('a tune with nothing struck over it', () => {
  it('has no kicks where a low note goes on under all of it', () => {
    const steps = [0, 2, 3, 5, 7, 5, 3, 2]
    const plucked = [...steps, ...steps].map((step, i): Tone => ({
      ...{ atSec: i / 4, endSec: i / 4 + 0.24, note: 64 + step, partials: STRING },
      ...{ attackSec: 0.002, level: (sec) => 3 * Math.exp(-sec / 0.03) },
    }))
    for (const note of [28, 33]) {
      const drone: Tone = { atSec: 0, endSec: 4, note }
      const playing = heardIn([tones(4, [drone, ...plucked])], { ...GRID, beats: 8 })
      expect(drumsIn(playing), `over ${note}`).toEqual([])
    }
  })

  it('has no strokes where each note is cut off just before its echo comes', () => {
    const steps = [0, 3, 7, 5, 3, 0, -2, 0, 4, 9, 2, -3]
    for (const low of [38, 45, 50]) {
      const plucked = steps.map((step, i): Tone => ({
        ...{ atSec: i / 2, endSec: i / 2 + 0.2, note: low + step, partials: STRING },
        attackSec: 0.01,
      }))
      const sound = tones(7, plucked)
      const late = SAMPLE_RATE / 4
      for (let i = late; i < sound.length; i += 1) sound[i] += 0.25 * sound[i - late]
      expect(drumsIn(heardIn([sound])), `from ${low}`).toEqual([])
    }
  })

  it('has no kick for two low notes before it', () => {
    for (const note of [29, 31]) {
      const lows = [0, 0.5].map((atSec): Tone => ({
        ...{ atSec, endSec: atSec + 0.24, note, partials: [1, 0.3], attackSec: 0.002 },
        level: (sec) => 3 * Math.exp(-sec / 0.06),
      }))
      const tune = [0, 2, 3, 5, 7, 5, 3, 2].map((step, i): Tone => ({
        ...{ atSec: 1 + i / 4, endSec: 1.22 + i / 4, note: 60 + step, partials: STRING },
        attackSec: 0.005,
      }))
      const playing = heardIn([tones(3, [...lows, ...tune])])
      expect(drumsIn(playing), `on ${note}`).toEqual([])
      expect(notesIn(playing).slice(-8), `on ${note}`).toEqual(tune.map(({ note }) => note))
    }
  })
})

describe('drums that stand on one row of semitones', () => {
  it('are no line where each is struck with a stick as bright as a snare', () => {
    const at = [0, 3, 4, 6, 8, 10, 11, 12, 14, 16, 19, 20, 22, 24, 26, 28, 30].map((i) => i / 8)
    const sound = tones(
      4,
      at.map((atSec, i): Tone => ({
        ...{ atSec, endSec: atSec + 0.3, note: [33, 38, 45][i % 3], partials: [1, 0.25] },
        ...{ attackSec: 0.001, level: (sec) => 3 * Math.exp(-sec / 0.05) },
      })),
    )
    at.forEach((atSec, i) => burst(sound, atSec, 0.4, 0.01, i))
    const { kind, strokes } = heardIn([sound], { ...GRID, beats: 8 })
    expect({ kind, strokes: strokes.length }).toEqual({ kind: 'strokes', strokes: at.length })
  })
})

describe('a hat in a loud hall', () => {
  it('is no cymbal, though the hall goes on for long after it', () => {
    const at = [0, 1, 2, 3]
    const hats = (level: number, dies: number): Float32Array =>
      kicksAndHats(
        4,
        [],
        at.map((atSec) => ({ atSec, level, dies })),
      )
    const sound = both(kicksAndHats(4, [0, 2], []), both(hats(0.1, 0.05), hats(0.015, 3)))
    expect(drumsIn(heardIn([sound], { ...GRID, beats: 8 })).join(' ')).not.toContain('cymbal')
  })
})
