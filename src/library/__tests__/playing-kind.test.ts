// What a recording is for the most part, where that is hard to tell: drums that
// are tuned, low notes that are cut short, voices and chords under drums.

import { describe, expect, it, vi } from 'vitest'
import { type Playing, type PlayingGrid, playingText } from '../playing'
import { burst, drum, heardIn, kicksAndHats, skin, type Tone, tones } from './played-set'

// Others may use the machine as well, and then a test of many sounds takes a while.
vi.setConfig({ testTimeout: 30_000 })

const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]
const GRID: PlayingGrid = { bpm: 120, beats: 16, beatsPerBar: 4 }

describe('a drum that is tuned', () => {
  it('is a stroke where it is struck once, though its skin is far louder than its rattle', () => {
    const snare = skin(0, 200, 2, 0.06)
    // Its tone goes on falling, by eight semitones in all.
    const tom: Tone = {
      ...{ atSec: 0, endSec: 0.6, note: (sec) => 45 + 8 * Math.exp(-sec / 0.1) },
      ...{ partials: [1, 0.25], level: (sec) => 2 * Math.exp(-sec / 0.15), attackSec: 0.001 },
    }
    for (const [name, its, level, dies] of [
      ['snare', snare, 0.3, 0.08],
      ['tom', tom, 0.15, 0.04],
    ] as const) {
      const sound = tones(0.7, [its])
      burst(sound, 0, level, dies, 3)
      const { kind, strokes } = heardIn([sound])
      expect(kind, name).toBe('strokes')
      expect(strokes.map(({ drums }) => drums)).toEqual([[name]])
    }
  })

  it('is strokes where one is struck all through, and no line on one note', () => {
    const at = [0, 3, 4, 6, 8, 10, 11, 12, 14, 16, 19, 20, 22, 24, 26, 28, 30].map((i) => i / 8)
    const sound = tones(
      4,
      at.map((atSec) => skin(atSec, 120, 3, 0.12)),
    )
    at.forEach((atSec, i) => burst(sound, atSec, 0.3, 0.03, i))
    const { kind, notes, strokes } = heardIn([sound], { ...GRID, beats: 8 })
    expect({ kind, notes }).toEqual({ kind: 'strokes', notes: [] })
    expect(strokes).toHaveLength(at.length)
  })
})

describe('what is struck low and is soon over', () => {
  /** Two bars at 120 in quarters of a second, each of which has died away before the next. */
  const quick = (steps: readonly number[], of: Pick<Tone, 'partials'>, low: number, dies: number) =>
    [...steps, ...steps].map((step, i): Tone => ({
      ...{ atSec: i / 4, endSec: i / 4 + 0.23, note: low + step, attackSec: 0.002, ...of },
      level: (sec) => 2 * Math.exp(-sec / dies),
    }))
  const told = (sound: Float32Array, beats = 8) => {
    const { kind, strokes, notes } = heardIn([sound], { ...GRID, beats })
    return { kind, strokes, notes: notes.map(({ note }) => Math.round(note)) }
  }
  const HOLLOW = [1, 0, 1 / 3, 0, 1 / 5, 0, 1 / 7]

  it('is the notes of a line, whose tones stand on one row of semitones, and no kicks', () => {
    for (const [low, partials, dies] of [
      [40, [1], 0.03],
      [26, [1, 0.3, 0.1], 0.08],
      [31, HOLLOW, 0.08],
      [26, HOLLOW, 0.2],
    ] as const) {
      const line = quick([0, 2, 3, 5, 7, 5, 3, 2], { partials }, low, dies)
      const notes = line.map(({ note }) => note)
      expect(told(tones(4, line)), `from ${low}`).toEqual({ kind: 'line', strokes: [], notes })
    }
  })

  it('is no kick where the line comes back to its lowest note again and again', () => {
    for (const [low, partials, dies] of [
      [38, [1], 0.12],
      [40, [1, 0.3, 0.1], 0.05],
      [41, [1, 0.3, 0.1], 0.08],
    ] as const) {
      const line = quick([0, 12, 0, 10, 0, 12, 7, 5], { partials }, low, dies)
      const notes = line.map(({ note }) => note)
      expect(told(tones(4, line)), `from ${low}`).toEqual({ kind: 'line', strokes: [], notes })
    }
  })

  it('is no kick where only a few of the notes are as low as one', () => {
    const steps = [0, 2, 4, 5, 4, 2, 4, 5, 0, 2, 4, 5, 7, 5, 4, 2]
    for (const low of [40, 41]) {
      const line = quick(steps, { partials: [1, 0.3, 0.1] }, low, 0.08)
      const notes = line.map(({ note }) => note)
      expect(told(tones(8, line), 16), `from ${low}`).toEqual({ kind: 'line', strokes: [], notes })
    }
  })

  it('is drums where its tones lie anywhere', () => {
    const at = Array.from({ length: 16 }, (_, i) => i / 4)
    const hz = [50, 50, 50, 61, 50, 50, 78, 50]
    const skins = tones(
      4,
      at.map((atSec, i) => skin(atSec, hz[i % 8], 3, 0.08)),
    )
    at.forEach((atSec, i) => burst(skins, atSec, 0.05, 0.006, i))
    const { kind, strokes, notes } = told(skins)
    expect({ kind, strokes: strokes.length, notes }).toEqual({
      ...{ kind: 'strokes', strokes: at.length, notes: [] },
    })
  })
})

describe('a line', () => {
  it('is one where it goes over the notes of chords, each let go as the next begins', () => {
    const roots = [57, 53, 60, 55]
    const steps = [0, 12, 7, 12, 0, 12, 7, 12]
    const each = 1 / 3
    const made = roots.flatMap((root, bar) =>
      steps.map((step, i): Tone => {
        const atSec = (8 * bar + i) * each
        return {
          atSec,
          endSec: Math.min(atSec + each + 0.05, 32 * each - 0.04),
          note: root + step,
          partials: STRING,
          level: (sec) => Math.exp(-sec),
        }
      }),
    )
    const { kind, notes } = heardIn([tones(32 * each, made)], { ...GRID, bpm: 90 })
    expect(kind).toBe('line')
    expect(notes.map(({ note }) => Math.round(note))).toEqual(made.map(({ note }) => note))
  })

  it('is as surely one where nobody plays for three bars after it', () => {
    const keys = [60, 64, 67, 72, 69, 65, 62, 67]
    for (const ring of [0, 0.3]) {
      const made = keys.map((note, i): Tone => {
        const left = (sec: number): number => Math.exp(-8 * Math.max(0, sec - 0.24) - 2 * sec)
        return { atSec: i / 4, endSec: i / 4 + 0.24 + ring, note, partials: STRING, level: left }
      })
      const sureIn = (beats: number): number => {
        const { kind, sure } = heardIn([tones(beats / 2, made)], { ...GRID, beats })
        expect(kind).toBe('line')
        return sure
      }
      expect(sureIn(16), `${ring}`).toBeGreaterThan(sureIn(4) - 0.06)
    }
  })
})

describe('bells that ring on over one another', () => {
  // A bar of metal has two partials far over its note, a twelfth and a half and more up.
  const PARTIALS = [
    [0, 1],
    [17.6, 0.7],
    [29.2, 0.5],
  ]
  const steps = [0, -1, 0, 1, 2, 1, 0, 1, 2, 3, 4, 5, 6, 7, 8, 7, 6, 7, 8]
  const bells = (lowest: number, levels: readonly number[]): Playing => {
    const made = steps.flatMap((step, i) =>
      PARTIALS.map(([up, long], partial): Tone => ({
        ...{ atSec: 0.29 * i, endSec: 0.29 * i + 1.2, note: lowest + step + up, partials: [1] },
        ...{ attackSec: 0.001, level: (sec) => levels[partial] * Math.exp(-sec / (0.4 * long)) },
      })),
    )
    return heardIn([tones(6, made)])
  }

  it('are notes and no drums, since the highs of a drum are the same each time', () => {
    const { kind, notes, strokes } = bells(88, [1, 1, 1])
    expect({ kind, strokes }).toEqual({ kind: 'line', strokes: [] })
    expect(notes.map(({ note }) => Math.round(note))).toEqual(steps.map((step) => 88 + step))
  })

  it('are no drums either where the partials are far louder than the note', () => {
    for (const lowest of [82, 88]) {
      const { kind, strokes } = bells(lowest, [0.3, 1, 0.8])
      expect({ kind, strokes }, `from ${lowest}`).toEqual({ kind: 'line', strokes: [] })
    }
  })
})

describe('chords that are broken into their notes', () => {
  /** A chord to a bar, its notes in eighths, each of which dies away in so long. */
  const broken = (bars: readonly (readonly number[])[], ring: number): Playing => {
    const each = 1 / 3
    const notes = bars.flat()
    const long = notes.length * each
    const made = notes.map((note, i): Tone => ({
      ...{ atSec: i * each, endSec: Math.min(long - 0.03, (i + 1 + 5 * ring) * each), note },
      ...{ partials: STRING, level: (sec) => Math.exp(-sec / ring) },
    }))
    return heardIn([tones(long, made)], { ...GRID, bpm: 90 })
  }

  it('are one chord to a bar, though no beat of it has all of its notes', () => {
    const { kind, chords } = broken(
      [
        [48, 52, 55, 59, 60, 59, 55, 52],
        [45, 52, 55, 60, 64, 60, 55, 52],
        [41, 48, 52, 57, 60, 57, 52, 48],
        [43, 50, 53, 59, 62, 59, 53, 50],
      ],
      0.6,
    )
    expect(kind).toBe('chords')
    expect(chords.map(({ symbol }) => symbol)).toEqual(['Cmaj7', 'Am7', 'Fmaj7', 'G7'])
  })

  it('are not told surely where each note is soon over, since they may be a line', () => {
    const playing = broken(
      [
        [48, 48, 55, 59, 64, 59, 64, 67],
        [45, 45, 55, 60, 64, 60, 64, 67],
        [41, 41, 52, 57, 60, 57, 60, 64],
        [43, 43, 53, 59, 62, 59, 62, 65],
      ],
      0.3,
    )
    expect(playing.sure).toBeLessThan(0.8)
    expect(playingText(playing, { ...GRID, bpm: 90 })).toMatch(
      /Not clear: whether (these are chords, or one line|this is one line, or chords)/,
    )
  })

  it('are a line where each note is gone before the next: its notes are sure, and it is not', () => {
    const { kind, sure, notes } = broken(
      [
        [45, 57, 60, 64, 60, 57, 60, 64],
        [41, 57, 60, 65, 60, 57, 60, 65],
        [48, 55, 60, 64, 60, 55, 60, 64],
        [43, 55, 59, 62, 59, 55, 59, 62],
      ],
      0.1,
    )
    expect(kind).toBe('line')
    expect(Math.min(...notes.map((note) => note.sure))).toBeGreaterThan(0.9)
    expect(sure).toBeLessThan(0.8)
  })
})

describe('a chord that is held under a tune', () => {
  it('is one chord, whatever note of the tune is over it, also where no beat is known', () => {
    const chord = [48, 55, 60, 64].map((note): Tone => {
      return { atSec: 0, endSec: 4, note, partials: STRING }
    })
    const tune = [64, 65, 67, 69, 67, 65, 64, 62].map((note, i): Tone => {
      return { atSec: i / 2, endSec: (i + 1) / 2, note, partials: STRING, level: () => 0.5 }
    })
    const { chords } = heardIn([tones(4.1, [...chord, ...tune])])
    expect(chords.map(({ symbol }) => symbol)).toEqual(['C'])
  })
})

describe('drums', () => {
  it('that are struck a second or more apart are one phrase', () => {
    const kicks = [0, 1, 2, 3, 4, 5].map((i) => drum(0.1 + 1.2 * i, 0.08))
    expect(heardIn([tones(7.2, kicks)]).phrases).toHaveLength(1)
  })

  it('are less sure where something can hardly be heard under them', () => {
    const chords = [57, 53, 60, 55].flatMap((root, bar) =>
      [-12, 0, 3, 7].map((step): Tone => {
        return { atSec: 2 * bar, endSec: 2 * bar + 1.9, note: root + step, partials: STRING }
      }),
    )
    const eighths = Array.from({ length: 32 }, (_, i) => ({ atSec: i / 4, level: 0.2 }))
    const beat = kicksAndHats(8, [0, 1, 2, 3, 4, 5, 6, 7], eighths)
    const faint = tones(8, chords).map((value, i) => 0.05 * value + beat[i])
    expect(heardIn([faint], GRID).sure).toBeLessThan(heardIn([beat], GRID).sure - 0.05)
  })
})
