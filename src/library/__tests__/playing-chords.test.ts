// Several notes at once: which chords they make, when one gives way to another, and their outer voices.

import { describe, expect, it } from 'vitest'
import { readPitch } from '../../headless/music/pitch'
import { type Playing, type PlayingGrid, playingText } from '../playing'
import { heardIn, readBack, type Tone, tones } from './played-set'

const STRING = [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12]

/** Notes held together from one time to another. */
const held = (notes: readonly string[], atSec: number, endSec: number): Tone[] =>
  notes.map((name) => ({ atSec, endSec, note: readPitch(name) ?? NaN, partials: STRING }))

const symbols = ({ chords }: Playing): string[] => chords.map(({ symbol }) => symbol)

describe('a chord that is held', () => {
  it('is two chords when one of its voices moves and that makes another', () => {
    const made = [...held(['C3', 'E3', 'C4'], 0, 4), ...held(['G3'], 0, 2), ...held(['A3'], 2, 4)]
    const playing = heardIn([tones(4.1, made)])
    expect(playing.kind).toBe('chords')
    expect(symbols(playing)).toEqual(['C', 'Am/C'])
    expect(Math.abs(playing.chords[1].atSec - 2)).toBeLessThanOrEqual(0.15)
  })

  it('is heard where its notes are pure and each is as loud as the others', () => {
    // No one note stands out of the rest, as in noise, and nothing but notes is there.
    const pure = (names: readonly string[], atSec: number): Tone[] =>
      held(names, atSec, atSec + 1.95).map((tone) => ({ ...tone, partials: [1] }))
    for (const [symbols, ...chords] of [
      [
        ['Cmaj7', 'Am7'],
        ['C4', 'E4', 'G4', 'B4'],
        ['A3', 'C4', 'E4', 'G4'],
      ],
      [
        ['F', 'Dm'],
        ['F3', 'A3', 'C4'],
        ['D3', 'F3', 'A3'],
      ],
    ]) {
      const playing = heardIn([
        tones(
          4,
          chords.flatMap((names, i) => pure(names, 2 * i)),
        ),
      ])
      expect(playing.kind).toBe('chords')
      expect(playing.chords.map(({ symbol }) => symbol)).toEqual(symbols)
    }
  })

  it('has its lowest note begin with it, though it swells up slowly', () => {
    const grid: PlayingGrid = { bpm: 120, beats: 16, beatsPerBar: 4 }
    const slow = (names: readonly string[], atSec: number): Tone[] =>
      held(names, atSec, atSec + 1.9).map((tone) => ({ ...tone, attackSec: 0.4, fadeSec: 0.1 }))
    const { chords, notes } = heardIn(
      [
        tones(8, [
          ...slow(['A2', 'E3', 'A3', 'C4'], 0),
          ...slow(['F2', 'F3', 'A3', 'C4'], 2),
          ...slow(['C3', 'E3', 'G3', 'C4'], 4),
          ...slow(['G2', 'D3', 'G3', 'B3'], 6),
        ]),
      ],
      grid,
    )
    expect(chords.map(({ atSec }) => atSec)).toEqual([0, 2, 4, 6])
    const lowest = notes.filter(({ voice }) => voice === 'low')
    expect(lowest.map(({ note }) => Math.round(note))).toEqual([45, 41, 48, 43])
    expect(lowest.map(({ atSec }) => atSec)).toEqual([0, 2, 4, 6])
  })

  it('that a loop begins with is not heard a second time at its end', () => {
    const grid: PlayingGrid = { bpm: 90, beats: 8, beatsPerBar: 4 }
    const half = 120 / grid.bpm
    // Each is struck twice and dies away fast: what comes next can be seen before it is there.
    const chords = [
      ['F3', 'A4', 'C5'],
      ['F3', 'A4', 'C5'],
      ['C3', 'E4', 'G4'],
      ['C3', 'E4', 'G4'],
    ]
    const level = (sec: number): number => Math.exp(-sec / 0.3)
    const made = chords
      .flatMap((names, i) => held(names, i * half, (i + 1) * half))
      .map((tone) => ({ ...tone, level, attackSec: 0.003 }))
    const { notes } = heardIn([tones(4 * half, made)], grid)
    const lowest = notes.filter(({ voice }) => voice === 'low')
    expect(lowest.map(({ note }) => Math.round(note))).toEqual([53, 53, 48, 48])
  })

  it('stays one when the notation has no name for what the moving voice makes', () => {
    const made = [
      ...held(['C3', 'G3', 'C4', 'E4'], 0, 2),
      // A semitone over the root, beside its fifth: no chord that anyone writes.
      ...held(['C3', 'G3', 'C#4', 'E4'], 2, 3),
      ...held(['C3', 'G3', 'C4', 'E4'], 3, 4),
    ]
    expect(symbols(heardIn([tones(4.1, made)]))).toEqual(['C'])
  })

  it('is written bar by bar where the beats are known, and is read back', () => {
    const grid: PlayingGrid = { bpm: 120, beats: 16, beatsPerBar: 4 }
    const made = [
      ...held(['A2', 'E3', 'A3', 'C4'], 0, 2),
      ...held(['F2', 'F3', 'A3', 'C4'], 2, 4),
      ...held(['C3', 'E3', 'G3', 'C4'], 4, 6),
      ...held(['B2', 'D3', 'G3', 'D4'], 6, 8),
    ]
    const text = playingText(heardIn([tones(8, made)], grid), grid)
    expect(text).toContain('chords: Am | F | C | G/B')
    expect(readBack(text, grid).chords).toEqual([
      ['Am', 0, 4],
      ['F', 4, 4],
      ['C', 8, 4],
      ['G/B', 12, 4],
    ])
  })
})

describe('a chord that is broken into its notes', () => {
  const GRID: PlayingGrid = { bpm: 100, beats: 16, beatsPerBar: 4 }
  const STEP = 30 / GRID.bpm
  const NAMES = [
    ...['A2', 'E3', 'A3', 'C4', 'E4', 'C4', 'A3', 'E3'],
    ...['F2', 'C3', 'F3', 'A3', 'C4', 'A3', 'F3', 'A3'],
    ...['C3', 'G3', 'C4', 'E4', 'G4', 'E4', 'C4', 'G3'],
    ...['G2', 'D3', 'G3', 'B3', 'D4', 'B3', 'G3', 'D3'],
  ]
  /** Each is struck alone and rings on under the next two, as a picked string does. */
  const made = NAMES.map((name, i): Tone => {
    const level = (sec: number): number => Math.exp(-sec / 0.3)
    const note = readPitch(name) ?? NaN
    return { atSec: i * STEP, endSec: (i + 2.5) * STEP, note, partials: STRING, level }
  })
  const playing = heardIn([tones(NAMES.length * STEP, made)], GRID)

  it('has each of them once, in the order they are struck, and no outer voices', () => {
    expect(playing.kind).toBe('chords')
    expect(playing.chords.map(({ symbol }) => symbol)).toEqual(['Am', 'F', 'C', 'G'])
    expect(playing.notes.map(({ note }) => Math.round(note))).toEqual(made.map(({ note }) => note))
    playing.notes.forEach(({ atSec, voice }, i) => {
      expect(Math.abs(atSec - i * STEP), `note ${i + 1}`).toBeLessThan(0.08)
      expect(voice).toBeUndefined()
    })
  })

  it('is written as one row of them under the chords, which is read back as the same', () => {
    const text = playingText(playing, GRID)
    expect(text).not.toMatch(/^(low|high):/m)
    const { notes, chords, issues } = readBack(text, GRID)
    expect(issues).toEqual([])
    expect(chords.map(([symbol]) => symbol)).toEqual(['Am', 'F', 'C', 'G'])
    expect(notes.map(({ note, beat }) => [note, beat])).toEqual(
      NAMES.map((name, i) => [readPitch(name), i / 2]),
    )
  })
})

describe('a bass under a tune', () => {
  const GRID: PlayingGrid = { bpm: 100, beats: 8, beatsPerBar: 4 }
  const BEAT = 60 / GRID.bpm
  /** Each note with the beat it begins on and how many it is held. */
  const BASS = [
    ['C2', 0, 2],
    ['G2', 2, 2],
    ['A2', 4, 2],
    ['F2', 6, 2],
  ] as const
  const TUNE = [
    ['E5', 0, 1],
    ['G5', 1, 1],
    ['D5', 2, 1],
    ['B4', 3, 1],
    ['C5', 4, 1.5],
    ['E5', 5.5, 0.5],
    ['A4', 6, 2],
  ] as const
  type Part = readonly (readonly [name: string, beat: number, beats: number])[]
  const both = (tune: Part): (Tone & { voice: string })[] =>
    [
      ...BASS.map((its) => ({ its, partials: STRING, voice: 'low' })),
      ...tune.map((its) => ({ its, partials: [1, 0.4, 0.2], voice: 'high' })),
    ].map(({ its: [name, beat, beats], ...is }) => ({
      ...is,
      atSec: beat * BEAT,
      endSec: (beat + 0.95 * beats) * BEAT,
      note: readPitch(name) ?? NaN,
    }))
  const made = both(TUNE)
  const playing = heardIn([tones(8 * BEAT, made)], GRID)

  it('is heard as the two of them', () => {
    expect(playing.kind).toBe('chords')
    for (const voice of ['low', 'high'] as const) {
      const its = made.filter((tone) => tone.voice === voice)
      const heard = playing.notes.filter((note) => note.voice === voice)
      expect(heard.map(({ note }) => Math.round(note))).toEqual(its.map(({ note }) => note))
      heard.forEach(({ atSec }, i) => {
        expect(Math.abs(atSec - its[i].atSec), `${voice} note ${i + 1}`).toBeLessThan(0.08)
      })
    }
  })

  it('is written as a row of each, which reads back as the same notes on the same beats', () => {
    const { low, high } = readBack(playingText(playing, GRID), GRID)
    const written = (notes: typeof low): unknown[] => notes.map(({ note, beat }) => [note, beat])
    const played = (notes: readonly (readonly [string, number, number])[]): unknown[] =>
      notes.map(([name, beat]) => [readPitch(name), beat])
    expect(written(low)).toEqual(played(BASS))
    expect(written(high)).toEqual(played(TUNE))
  })

  it('is not told surely as the highest where a softer note goes over it', () => {
    const chords = [...held(['C3', 'G3', 'C4'], 0, 2.3), ...held(['F3', 'A3', 'C4'], 2.4, 4.7)]
    const over = ['E5', 'G5', 'A5', 'F5'].map((name, i) => ({
      atSec: i * 1.2,
      endSec: (i + 0.95) * 1.2,
      note: readPitch(name) ?? NaN,
      partials: [0.5, 0.2, 0.1],
    }))
    const { notes } = heardIn([tones(4.8, [...chords, ...over])], GRID)
    const wrong = notes.filter(({ note, voice }) => voice === 'high' && note < 72)
    for (const { sure } of wrong) expect(sure).toBeLessThan(0.8)
    // The lowest has nothing under it.
    for (const { note, voice, sure } of notes) {
      if (voice === 'low' && Math.round(note) < 60) expect(sure).toBeGreaterThan(0.8)
    }
  })

  it('is the two of them where the tune rests, and none of the bass is told as the tune', () => {
    const tune = [
      ['E5', 0, 1],
      ['G5', 1, 1],
      ['D5', 2, 2],
      ['C5', 6, 1],
      ['A4', 7, 1],
    ] as const
    const { kind, notes } = heardIn([tones(8 * BEAT, both(tune))], GRID)
    expect(kind).toBe('chords')
    const heard = (voice: string): number[] =>
      notes.filter((note) => note.voice === voice).map(({ note }) => Math.round(note))
    expect(heard('low')).toEqual(BASS.map(([name]) => readPitch(name)))
    expect(heard('high')).toEqual(tune.map(([name]) => readPitch(name)))
  })
})
