// What is said of a playing beside its rows: how it is counted, how it is
// spelled, which strokes are hard, and what of it is said to be not clear.

import { describe, expect, it } from 'vitest'
import {
  type ChordHeard,
  type DrumHeard,
  type NoteHeard,
  type Playing,
  PLAYING_VERSION,
  type PlayingGrid,
  playingText,
  type StrokeHeard,
} from '../playing'
import { readBack } from './played-set'

const GRID: PlayingGrid = { bpm: 96, beats: 8, beatsPerBar: 4 }

const made = (is: Partial<Playing>): Playing => ({
  version: PLAYING_VERSION,
  kind: 'line',
  sure: 0.9,
  key: null,
  notes: [],
  chords: [],
  strokes: [],
  phrases: [{ fromSec: 0, toSec: 5 }],
  ...is,
})

type Written = readonly [note: number, beat: number, beats: number]

const played = (
  written: readonly Written[],
  { bpm }: PlayingGrid,
  is: Partial<NoteHeard> & { late?: (beat: number) => number } = {},
): NoteHeard[] => {
  const { late = () => 0, ...rest } = is
  return written.map(([note, beat, beats]) => ({
    atSec: (beat * 60) / bpm + late(beat),
    endSec: ((beat + beats) * 60) / bpm + late(beat + beats),
    note,
    levelDb: 0,
    sure: 0.9,
    ...rest,
  }))
}

const chord = (symbol: string, beat: number, beats: number, { bpm } = GRID): ChordHeard => ({
  atSec: (beat * 60) / bpm,
  endSec: ((beat + beats) * 60) / bpm,
  symbol,
  sure: 0.9,
})

/** Strokes of one drum, by the beat each falls on and how far it is under the loudest. */
const strokes = (
  drum: DrumHeard,
  its: readonly (readonly [beat: number, levelDb: number])[],
  { bpm }: PlayingGrid,
  sure = 0.95,
): StrokeHeard[] =>
  its.map(([beat, level]) => ({
    atSec: (beat * 60) / bpm,
    endSec: (beat * 60) / bpm + 0.1,
    drums: [drum],
    levelDb: level,
    drumsDb: [level],
    sure,
  }))

/** A row of a text by its name. */
const rowOf = (text: string, name: string): string | undefined =>
  text
    .split('\n')
    .find((line) => line.startsWith(`${name}: `))
    ?.slice(name.length + 2)

/** The notes a text has, each with its beat. */
const asWritten = (text: string): unknown[] =>
  readBack(text, GRID).notes.map(({ note, beat }) => [note, beat])

const PHRASE: readonly Written[] = [
  [52, 0, 2],
  [55, 2, 1],
  [54, 3, 1],
  [57, 4, 3],
]

describe('a note that is let go early', () => {
  // Four sixteenths after it have all of it count in sixteenths.
  const after = [62, 64, 65, 67].map((note, i): Written => [note, 2 + i / 4, 0.25])
  const rowWith = (held: number): string | undefined => {
    const notes = played([[60, 0, held], ...after, [69, 3, 1]], GRID)
    return rowOf(playingText(made({ notes }), GRID), 'notes')
  }

  it('is written up to the next one, and with a rest after it where it is let go long before', () => {
    expect(rowWith(1.75)).toMatch(/^C4:2 D4:0\.25 /)
    expect(rowWith(1.5)).toMatch(/^C4:1\.5 r:0\.5 D4:0\.25 /)
  })
})

describe('bars of any kind', () => {
  it('have as many beats as they have, also where that is no whole number', () => {
    for (const beatsPerBar of [3.5, 1.75, 4.5, 3, 5]) {
      const grid = { bpm: 120, beats: 4 * beatsPerBar, beatsPerBar }
      const notes = [0, 1, 2, 3].flatMap((bar): Written[] => [
        [60 + bar, bar * beatsPerBar, 1],
        [67, bar * beatsPerBar + 1, beatsPerBar - 1],
      ])
      const line = playingText(made({ notes: played(notes, grid) }), grid)
      const chords = ['C', 'F', 'G', 'Am'].map((symbol, bar) =>
        chord(symbol, bar * beatsPerBar, beatsPerBar, grid),
      )
      const held = playingText(made({ kind: 'chords', chords }), grid)
      const { notes: back, issues } = readBack(line, grid)
      expect(issues, line).toEqual([])
      expect(back.map(({ note, beat, beats }) => [note, beat, beats])).toEqual(notes)
      expect(rowOf(held, 'chords')).toBe('C | F | G | Am')
      expect(readBack(held, grid).issues).toEqual([])
    }
  })

  it('are counted in a step that they have a whole number of, also for notes that need none so fine', () => {
    const grid = { bpm: 120, beats: 14, beatsPerBar: 3.5 }
    const text = playingText(
      made({
        notes: played(
          [
            [60, 0, 7],
            [62, 7, 7],
          ],
          grid,
        ),
      }),
      grid,
    )
    expect(rowOf(text, 'notes')).toBe('C4:3.5~ | C4:3.5 | D4:3.5~ | D4:3.5')
  })

  it('are filled up with a rest where the beats end inside the last of them, and that is said', () => {
    const grid = { bpm: 96, beats: 6, beatsPerBar: 4 }
    const notes = played([...PHRASE.slice(0, 3), [57, 4, 2]], grid)
    const text = playingText(made({ notes }), grid)
    expect(text).toContain('in 6 beats at 96 BPM, filled up with a rest to 2 bars of 4')
    expect(rowOf(text, 'notes')).toBe('E3:2 G3:1 F#3:1 | A3:2 r:2')
  })
})

describe('how it is counted', () => {
  it('is in thirds of a beat that are written as what they are', () => {
    const threes = [60, 62, 64, 65, 64, 62].map((note, i): Written => [note, i / 3, 1 / 3])
    const text = playingText(made({ notes: played([...threes, [60, 2, 2]], GRID) }), GRID)
    expect(rowOf(text, 'notes')).toMatch(/^C4:1\/3 D4:1\/3 E4:1\/3 F4:1\/3 E4:1\/3 D4:1\/3 C4:2 /)
  })

  it('says how far from its places it is played, either way', () => {
    const each = [60, 62, 64, 65].map((note, i): Written => [note, i, 1])
    const loose = played(each, GRID, { late: (beat) => (beat % 2 === 0 ? 0.012 : -0.012) })
    expect(playingText(made({ notes: loose }), GRID)).toContain('quarters, give or take 12 ms.')
    expect(playingText(made({ notes: played(PHRASE, GRID) }), GRID)).toContain('quarters.')
  })

  it('says how much of it falls between the steps, where it is written on the nearest', () => {
    // At half its own tempo the sixteenths of a loop are half as long as any step there is.
    const quick = [0, 0.25, 0.375, 0.5, 1, 1.125, 1.25, 2, 2.625, 3, 3.5].map((beat) => [beat, 0])
    const its = strokes('hat', quick as [number, number][], GRID)
    const said = 'Between these steps, and so written on the nearest: 3 of 11.'
    const text = playingText(made({ kind: 'strokes', strokes: its }), GRID)
    expect(text).toContain('counts in sixteenths')
    expect(text).toContain(said)
    const notes = played(
      quick.map(([beat], i): Written => [60 + i, beat, 0.125]),
      GRID,
    )
    expect(playingText(made({ notes }), GRID)).toContain(said)
    expect(playingText(made({ notes: played(PHRASE, GRID) }), GRID)).not.toContain('Between')
  })

  it('is in a finer step for one note that is sure, and not for one that may be none', () => {
    const notes = played(
      [0, 1, 2, 3, 4, 5, 6, 7].map((beat): Written => [60 + beat, beat, 1]),
      GRID,
    )
    const [one] = played([[72, 2.25, 0.25]], GRID)
    const withOne = (sure: number): string =>
      playingText(made({ notes: [...notes, { ...one, sure }] }), GRID)
    expect(withOne(0.95)).toContain('counts in sixteenths')
    expect(withOne(0.5)).toContain('counts in quarters')
  })

  it('is not swung where the notes between the beats are late and lead nowhere', () => {
    const late = (beat: number): number => (beat % 1 === 0 ? 0 : 0.05)
    const cross = [0, 1.5, 3, 4.5, 6].map((beat, i): Written => [60 + i, beat, 1])
    expect(playingText(made({ notes: played(cross, GRID, { late }) }), GRID)).not.toContain('swung')
    const through = Array.from({ length: 16 }, (_, i): Written => [60 + (i % 5), i / 2, 0.5])
    const swung = played(through, GRID, { late })
    expect(playingText(made({ notes: swung }), GRID)).toContain('swung, 58 percent')
    // One that comes a little before its beat is on that beat all the same.
    const early = swung.map((note, i) => (i === 6 ? { ...note, atSec: note.atSec - 0.03 } : note))
    expect(asWritten(playingText(made({ notes: early }), GRID))).toEqual(
      through.map(([note, beat]) => [note, beat]),
    )
  })

  it('is not swung where every second one is a hundredth of a second late', () => {
    const late = (beat: number): number => (beat % 1 === 0 ? 0 : 0.012)
    const through = Array.from({ length: 16 }, (_, i): Written => [60 + (i % 5), i / 2, 0.5])
    expect(playingText(made({ notes: played(through, GRID, { late }) }), GRID)).not.toContain(
      'swung',
    )
  })

  it('is not swung where all of it is further behind than is looked for', () => {
    const slow = { bpm: 74, beats: 8, beatsPerBar: 4 }
    const run = Array.from({ length: 32 }, (_, i): Written => [60 + (i % 5), i / 4, 0.25])
    const text = playingText(made({ notes: played(run, slow, { late: () => 0.09 }) }), slow)
    expect(text).toContain('counts in sixteenths, late by 90 ms on average')
  })

  it('is a little early, and not nearly a step late, where its steps are quick', () => {
    const quick = { bpm: 184, beats: 8, beatsPerBar: 4 }
    const run = Array.from({ length: 24 }, (_, i): Written => [60 + (i % 5), 1 + i / 4, 0.25])
    const text = playingText(made({ notes: played(run, quick, { late: () => -0.011 }) }), quick)
    expect(text).toContain('counts in sixteenths, early by 11 ms on average')
  })

  it('is in thirds, and no swung beats, where of three to two beats the first and the third are struck', () => {
    const its = [0, 4 / 3, 2, 10 / 3, 4, 16 / 3, 6, 22 / 3].map((beat) => [beat, 0] as const)
    const text = playingText(made({ kind: 'strokes', strokes: strokes('hat', its, GRID) }), GRID)
    expect(text).toContain('counts in triplets of eighths')
  })

  it('is swung where the one stroke between its beats is the last of a loop, which leads to its first', () => {
    const its = [0, 1, 2, 3, 4, 5, 6, 7, 7.67].map((beat) => [beat, 0] as const)
    const text = playingText(made({ kind: 'strokes', strokes: strokes('hat', its, GRID) }), GRID)
    expect(text).toContain('counts in eighths, swung, 67 percent')
  })

  it('is not swung in thirds, of which two are no part of a beat', () => {
    const its = Array.from({ length: 24 }, (_, i) => [i / 3 + (i % 2) * 0.07, 0] as const)
    const text = playingText(made({ kind: 'strokes', strokes: strokes('hat', its, GRID) }), GRID)
    expect(text).not.toContain('swung')
  })

  it('is not swung further than a shuffle is', () => {
    const slow = { bpm: 66, beats: 8, beatsPerBar: 4 }
    const inEach = (places: readonly number[]): string => {
      const its = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((beat) =>
        places.map((place): [number, number] => [beat + place, 0]),
      )
      return playingText(made({ kind: 'strokes', strokes: strokes('hat', its, slow) }), slow)
    }
    expect(inEach([0, 0.67])).toContain('counts in eighths, swung, 67 percent')
    // It is played just so, and so it is neither late nor loose.
    expect(inEach([0, 0.37, 0.5, 0.87])).toContain(
      'counts in sixteenths, swung, 74 percent; each sign',
    )
    // A thirty-second that is swung, and no sixteenth at four fifths of its pair.
    const text = inEach([0, 0.395, 0.5, 0.895])
    expect(text).not.toContain('swung')
    expect(text).toContain('Between these steps, and so written on the nearest: 16 of 32.')
  })

  it('takes what is heard just before the end of a loop for the first thing in it', () => {
    const its = strokes(
      'kick',
      [
        [2, 0],
        [4, 0],
        [6, 0],
        [7.98, 0],
      ],
      GRID,
    )
    const text = playingText(made({ kind: 'strokes', strokes: its }), GRID)
    expect(rowOf(text, 'kick')).toBe('x.x. | x.x.')
  })

  it('is off by less than half a step, since from there on it stands on the next', () => {
    const quick = { bpm: 174, beats: 8, beatsPerBar: 4 }
    // Sixteenths of 86 ms, but for the last of each bar, all of them early.
    const its = Array.from({ length: 32 }, (_, i) => i / 4)
      .filter((beat) => beat % 4 < 3.75)
      .map((beat): [number, number] => [beat - (0.0213 * 174) / 60, 0])
    const text = playingText(made({ kind: 'strokes', strokes: strokes('hat', its, quick) }), quick)
    expect(rowOf(text, 'hat')).toBe('xxxx xxxx xxxx xxx. | xxxx xxxx xxxx xxx.')
    expect(text).toContain('early by 21 ms on average')
  })

  it('is as late as what stands on its places, whatever one note beside them does', () => {
    const notes = played([...PHRASE, [60, 7, 1]], GRID, {
      late: (beat) => (beat === 7 ? 0.09 : 0.02),
    })
    expect(playingText(made({ notes }), GRID)).toContain('late by 20 ms on average')
  })

  it('is told to the hundredth of a second or better, and not at all where nothing is near its place', () => {
    const notes = played(PHRASE, GRID, { late: () => 0.023 })
    expect(playingText(made({ notes }), GRID)).toContain('late by 23 ms on average')
    const slow = { bpm: 66, beats: 8, beatsPerBar: 4 }
    const its = strokes('hat', [[2.125, 0]], slow)
    const text = playingText(made({ kind: 'strokes', strokes: its }), slow)
    expect(text).toContain('written on the nearest: 1 of 1.')
    expect(text).not.toMatch(/late|early/)
  })
})

describe('the keys that notes fit', () => {
  const black = played(
    [
      [58, 0, 2],
      [66, 2, 2],
    ],
    GRID,
  )
  const inKey = (root: number, mode: 'major' | 'minor'): string =>
    playingText(made({ notes: black, key: { root, mode } }), GRID)

  it('are the one and its relative, and they say how its notes are spelled', () => {
    expect(inKey(5, 'major')).toContain('Its notes fit F major and D minor best.')
    expect(inKey(0, 'minor')).toContain('Its notes fit C minor and Eb major best.')
    expect(inKey(0, 'minor')).toContain('notes: Bb3:2 Gb4:2')
    // Six sharps are as many as six flats.
    expect(inKey(3, 'minor')).toContain('Its notes fit Eb minor and Gb major best.')
    expect(inKey(6, 'major')).toContain('Its notes fit F# major and D# minor best.')
  })
})

describe('how hard a drum is struck', () => {
  const grid = { bpm: 120, beats: 16, beatsPerBar: 4 }
  const signs = (drum: DrumHeard, levels: readonly number[]): string => {
    const its = strokes(
      drum,
      levels.map((level, i) => [i / 2, level]),
      grid,
    )
    const text = playingText(made({ kind: 'strokes', strokes: its }), grid)
    return (rowOf(text, drum) ?? '').replace(/[ |.]/g, '')
  }

  it('is the same for strokes that lie evenly between the hardest and the softest', () => {
    expect(
      signs(
        'kick',
        Array.from({ length: 16 }, (_, i) => -0.6 * ((7 * i) % 16)),
      ),
    ).toBe('x'.repeat(16))
  })

  it('is the same for a few that wobble, and for any that are less than half a dB apart', () => {
    expect(signs('kick', [0, -0.6, -1.2, -1.8])).toBe('xxxx')
    const near = Array.from({ length: 32 }, (_, i) => (i % 2 === 0 ? 0 : -0.4))
    expect(signs('hat', near)).toBe('x'.repeat(32))
  })

  it('has accents of hats where a few stand out, and soft ones where half of them do', () => {
    const few = Array.from({ length: 16 }, (_, i) => (i === 4 || i === 12 ? 0 : -7))
    expect(signs('hat', few)).toBe('xxxxXxxxxxxxXxxx')
    const half = Array.from({ length: 16 }, (_, i) => (i % 2 === 0 ? 0 : -7))
    expect(signs('hat', half)).toBe('xoxoxoxoxoxoxoxo')
  })

  it('has three signs where a drum is struck in three ways', () => {
    const bar = [0, -4, -12, -4]
    expect(signs('kick', [...bar, ...bar, ...bar])).toBe('XxoxXxoxXxox')
    const hats = Array.from({ length: 16 }, (_, i) => (i % 8 === 0 ? 0 : i % 2 === 0 ? -5 : -12))
    expect(signs('hat', hats)).toBe('XoxoxoxoXoxoxoxo')
  })

  it('is that of the hardest, where one is struck twice on one step', () => {
    const its = [1, 3, 5, 7].flatMap((beat): [number, number][] => [
      [beat, 0],
      [beat + 0.04, -9],
    ])
    const rest = [0, 2, 4, 6].map((beat): [number, number] => [beat, -9])
    const all = [...its, ...rest].sort(([a], [b]) => a - b)
    const text = playingText(made({ kind: 'strokes', strokes: strokes('snare', all, GRID) }), GRID)
    expect(rowOf(text, 'snare')?.replace(/[ .]/g, '')).toBe('oXoX|oXoX')
  })
})

describe('what is not clear', () => {
  const notClear = (text: string): string =>
    text
      .split('\n')
      .filter((line) => line.startsWith('Not clear'))
      .join()

  it('is said of strokes by the beat they are on', () => {
    const its = [
      ...strokes('kick', [[0, 0]], GRID, 0.4),
      ...strokes('snare', [[5, 0]], GRID, 0.5),
      ...strokes('kick', [[6, 0]], GRID),
    ]
    expect(notClear(playingText(made({ kind: 'strokes', sure: 0.6, strokes: its }), GRID))).toBe(
      'Not clear: kick on beat 1 of bar 1; snare on beat 2 of bar 2.',
    )
  })

  it('is what it is at all, where that is less sure than its notes, chords or strokes are', () => {
    const beats = [0, 1, 2, 3].map((beat): [number, number] => [beat, 0])
    for (const [is, said] of [
      [
        { kind: 'line', notes: played(PHRASE, GRID) },
        'this is one line, or chords that are broken into their notes',
      ],
      [
        { kind: 'chords', chords: [chord('C', 0, 8)] },
        'these are chords, or one line whose notes ring on',
      ],
      [
        { kind: 'strokes', strokes: strokes('hat', beats, GRID) },
        'there are notes under them as well',
      ],
    ] as const) {
      for (const grid of [GRID, undefined]) {
        const at = (sure: number): string => notClear(playingText(made({ ...is, sure }), grid))
        expect(at(0.6)).toContain(`Not clear: whether ${said}`)
        expect(at(0.9)).not.toContain('whether')
      }
    }
  })

  it('is a voice that is heard for less than half of the time, and it has no row', () => {
    const notes = [
      ...played([[40, 0, 8]], GRID, { voice: 'low' }),
      ...played([[76, 2, 2]], GRID, { voice: 'high' }),
    ]
    const chords = [chord('Em7', 0, 8)]
    const text = playingText(made({ kind: 'chords', chords, notes }), GRID)
    expect(rowOf(text, 'low')).toBe('E2:4~ | E2:4')
    expect(rowOf(text, 'high')).toBeUndefined()
    expect(notClear(text)).toBe('Not clear: the highest voice.')
  })

  it('names each of seven places, since one more takes no more room than its count', () => {
    const notes = played(
      Array.from({ length: 8 }, (_, i): Written => [60 + i, i, 1]),
      GRID,
    ).map((note, i) => ({ ...note, sure: i === 0 ? 0.9 : 0.5 }))
    const said = notClear(playingText(made({ notes }), GRID))
    expect(said.split(' on beat ')).toHaveLength(8)
    expect(said).not.toContain('more')
  })

  it('says nothing of drums where there are none', () => {
    const notes = played(PHRASE, GRID, { sure: 0.5 })
    for (const grid of [GRID, undefined]) {
      expect(playingText(made({ sure: 0.4, notes }), grid)).not.toMatch(/drum|stroke/i)
    }
  })
})

describe('chords of which no note is told', () => {
  it('are several notes at once, and not broken into their notes', () => {
    const text = playingText(made({ kind: 'chords', chords: [chord('C', 0, 8)] }), GRID)
    expect(text).toMatch(/^Several notes at once: 1 chord/)
  })
})

describe('phrases', () => {
  const eighths = (count: number): NoteHeard[] =>
    Array.from({ length: count }, (_, i) => ({
      ...{ atSec: i / 2, endSec: (i + 1) / 2, note: 60 + (i % 5), levelDb: 0, sure: 0.9 },
    }))

  it('that are long are told in rows, each from where its first note begins', () => {
    const notes = eighths(60)
    const text = playingText(made({ notes, phrases: [{ fromSec: 0, toSec: 30.2 }] }))
    const spans = text.split('\n').flatMap((line) => /^([\d.]+s-[\d.]+s): /.exec(line)?.[1] ?? [])
    expect(spans).toEqual(['0.0s-12.0s', '12.0s-24.0s', '24.0s-30.2s'])
    // All of it is there, so there is no word on what is left out.
    expect(text).not.toContain('Written here')
  })

  it('may have one that is both the longest and the loudest', () => {
    const phrases = [
      { fromSec: 0, toSec: 2 },
      { fromSec: 4, toSec: 5 },
    ]
    const notes = [...eighths(4), { atSec: 4, endSec: 5, note: 60, levelDb: -6, sure: 0.9 }]
    expect(playingText(made({ notes, phrases }))).toContain(
      'The phrase from 0.0 s is the longest and the loudest.',
    )
  })
})

describe('a text with little room', () => {
  it('is its first sentence, whole, where there is room for no more', () => {
    const playing = made({ notes: played(PHRASE, GRID) })
    const [head] = playingText(playing, GRID).split('\n')
    expect(playingText(playing, GRID, { most: head.length })).toBe(head)
  })

  it('names four of many places at which something sounds that has no notes', () => {
    const phrases = Array.from({ length: 7 }, (_, i) => ({ fromSec: 2 * i, toSec: 2 * i + 1 }))
    expect(playingText(made({ kind: 'nothing', phrases }))).toMatch(
      /It sounds from 0\.0 s to 1\.0 s, .* 6\.0 s to 7\.0 s and 3 stretches more\.$/,
    )
  })
})
