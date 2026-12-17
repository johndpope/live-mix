// Several notes at once: which chords they make, when one gives way to another, and their outer voices.

import { describe, expect, it, vi } from 'vitest'
import { readPitch } from '../../headless/music/pitch'
import { type Playing, type PlayingGrid, playingText } from '../playing'
import { burst, heardIn, readBack, SAMPLE_RATE, type Tone, tones } from './played-set'

// Others may use the machine as well, and then a test of many sounds takes a while.
vi.setConfig({ testTimeout: 30_000 })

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

describe('the outer voices of chords', () => {
  /** What each of four chords a second long has at its bottom and at its top, by how loud the partials of its notes are. */
  const outer = (
    partials: readonly number[],
    chords: readonly (readonly number[])[],
    through = (sound: Float32Array): Float32Array => sound,
  ) => {
    const made = chords.flatMap((notes, i) =>
      notes.map((note): Tone => ({ atSec: i, endSec: i + 0.98, note, partials, attackSec: 0.01 })),
    )
    const { notes } = heardIn([through(tones(4, made))])
    const of = (voice: string): number[] =>
      notes.filter((note) => note.voice === voice).map(({ note }) => Math.round(note))
    return { low: of('low'), high: of('high') }
  }
  const OPEN = [
    [48, 55, 64],
    [45, 52, 60],
    [41, 48, 57],
    [43, 50, 59],
  ]

  it('have nothing under them where their tones are pure, and lie as the partials of one note do', () => {
    for (const partials of [[1], [1, 0.2, 0.05], [1, 0.15, 0.02, 0.1]]) {
      expect(outer(partials, OPEN).low, `${partials.join(' ')}`).toEqual([48, 45, 41, 43])
    }
    const sevenths = [60, 65, 58, 63].map((root) => [root, root + 4, root + 7, root + 11])
    expect(outer([1], sevenths).low).toEqual([60, 65, 58, 63])
  })

  it('are the lowest note where a low cut has left little of its pitch', () => {
    /** Everything under 300 Hz is softer, the more so the lower it is: twice over, 12 dB for each octave. */
    const cut = (sound: Float32Array): Float32Array => {
      const stays = Math.exp((-2 * Math.PI * 300) / SAMPLE_RATE)
      let last = 0
      let out = 0
      return sound.map((value) => {
        out = stays * (out + value - last)
        last = value
        return out
      })
    }
    const wide = [
      [36, 52, 55, 60],
      [33, 52, 57, 60],
      [29, 53, 57, 60],
      [31, 50, 55, 59],
    ]
    expect(outer(STRING, wide, (sound) => cut(cut(sound))).low).toEqual([36, 33, 29, 31])
  })

  it('are the lowest note where it is doubled at the octave, and none beside it', () => {
    const doubled = [
      [36, 48, 60, 64],
      [33, 45, 57, 60],
      [29, 41, 53, 57],
      [31, 43, 55, 59],
    ]
    const bright = [1, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]
    expect(outer(bright, doubled).low).toEqual([36, 33, 29, 31])
  })

  it('are the highest note, and no partial that is louder than it', () => {
    expect(outer([1, 0.5, 1.2, 0.3, 0.3, 0.2], OPEN).high).toEqual([64, 60, 57, 59])
  })
})

describe('each kind of chord that the pieces have a name for', () => {
  it('is told by that name', () => {
    const chords = [
      ...['Caug: C3 G#3 C4 E4', 'Gm6: G2 D3 Bb3 E4', 'F#m7b5: F#2 C3 E3 A3', 'Bdim: B2 F3 B3 D4'],
      ...['C6: C3 G3 A3 E4', 'Dsus2: D3 A3 D4 E4', 'G9: G2 B3 F4 A4 D4', 'Fmaj9: F2 A3 C4 E4 G4'],
      ...['Cadd9: C3 G3 D4 E4', 'Dm9: D3 F3 C4 E4 A4', 'Asus4: A2 E3 A3 D4', 'E5: E2 B2 E3 B3'],
      ...['G7: G2 B3 D4 F4', 'Fmaj7: F2 A3 C4 E4', 'Dm7: D3 A3 C4 F4', 'Am: A2 E3 A3 C4'],
      'C: C3 G3 C4 E4',
    ].map((each) => each.split(': '))
    const made = chords.flatMap(([, notes], bar) => held(notes.split(' '), bar, bar + 0.98))
    const grid: PlayingGrid = { bpm: 240, beats: 4 * chords.length, beatsPerBar: 4 }
    expect(symbols(heardIn([tones(chords.length, made)], grid))).toEqual(chords.map(([is]) => is))
  })
})

describe('how sure a chord is', () => {
  const grid: PlayingGrid = { bpm: 120, beats: 16, beatsPerBar: 4 }
  /** Four bars of a chord each, the first notes of which are so loud beside the others. */
  const sureOf = (chords: readonly (readonly string[])[], ...lowest: number[]): number[] => {
    const made = chords.flatMap((names, bar) =>
      held(names, 2 * bar, 2 * bar + 1.9).map((tone, i) => ({
        ...tone,
        level: () => lowest[i] ?? 1,
      })),
    )
    const { kind, chords: heard } = heardIn([tones(8, made)], grid)
    expect(kind).toBe('chords')
    return heard.map(({ sure }) => sure)
  }

  it('is less where a softer note lies under the one it is said to stand on', () => {
    const chords = [
      ['E3', 'F3', 'A3', 'C4'],
      ['A3', 'A#3', 'D4', 'F4'],
      ['F#3', 'G3', 'B3', 'D4'],
      ['B2', 'C3', 'E3', 'G3'],
    ]
    expect(Math.max(...sureOf(chords, 0.7))).toBeLessThan(0.8)
    // Where the one it stands on is as soft, there is as much under it.
    expect(Math.max(...sureOf(chords, 0.5, 0.5))).toBeLessThan(0.75)
    // Without that note it stands on its root.
    const without = chords.map(([, ...names]) => names)
    expect(Math.min(...sureOf(without))).toBeGreaterThan(0.9)
  })

  it('is little where notes sound together that make none', () => {
    const chords = [
      ['C3', 'C#3', 'G3', 'A#3', 'D4'],
      ['D3', 'D#3', 'A3', 'C#4', 'E4'],
      ['B2', 'E3', 'F3', 'A#3', 'D#4'],
      ['A2', 'D#3', 'E3', 'A3', 'D4'],
    ]
    for (const lowest of [1, 0.7]) expect(Math.max(...sureOf(chords, lowest))).toBeLessThan(0.7)
  })
})

describe('chords in bars of seven eighths', () => {
  it('change at their bar lines, every second of which lies between two beats', () => {
    const grid: PlayingGrid = { bpm: 120, beats: 14, beatsPerBar: 3.5 }
    const bar = 1.75
    const made = [
      ['G2', 'D3', 'G3', 'Bb3'],
      ['Eb3', 'G3', 'Bb3', 'Eb4'],
      ['Bb2', 'F3', 'Bb3', 'D4'],
      ['F2', 'C3', 'F3', 'A3'],
    ].flatMap((names, i) => held(names, i * bar, (i + 1) * bar))
    const text = playingText(heardIn([tones(4 * bar, made)], grid), grid)
    expect(text).toContain('chords: Gm | Eb | Bb | F')
  })
})

describe('chords with rests between them', () => {
  it('are told where they are struck, and none where nobody plays', () => {
    const struck = [
      ['Am', 0, ['A2', 'E3', 'A3', 'C4']],
      ['Am', 4, ['A2', 'E3', 'A3', 'C4']],
      ['F', 8, ['F2', 'F3', 'A3', 'C4']],
      ['G', 16, ['G2', 'G3', 'B3', 'D4']],
    ] as const
    for (const [bpm, beats] of [
      [90, 1],
      [120, 1.9],
      [150, 1],
    ]) {
      const beat = 60 / bpm
      const made = struck.flatMap(([, at, names]) => held(names, at * beat, (at + beats) * beat))
      const grid: PlayingGrid = { bpm, beats: 20, beatsPerBar: 4 }
      const { chords } = heardIn([tones(20 * beat, made)], grid)
      const said = chords.map(({ symbol, atSec }) => [symbol, Math.round(atSec / beat)])
      const name = `${beats} beats each at ${bpm}`
      expect(said, name).toEqual(struck.map(([symbol, at]) => [symbol, at]))
      chords.forEach(({ atSec, endSec }, i) => {
        const last = struck[i][1] + beats
        expect(endSec / beat, `${name}, from ${atSec} s`).toBeLessThan(last + 1.1)
      })
    }
  })

  it('have a lowest note each, and none where nothing but hiss is left', () => {
    const sound = tones(8, [
      ...held(['A2', 'E3', 'A3', 'C4'], 0, 1),
      ...held(['F2', 'C3', 'A3', 'C4'], 2, 3),
      ...held(['C3', 'G3', 'C4', 'E4'], 4, 5),
      ...held(['G2', 'D3', 'B3', 'D4'], 6, 7),
    ])
    burst(sound, 0, 0.003, 1e6, 3)
    const low = heardIn([sound]).notes.filter(({ voice }) => voice === 'low')
    expect(low.map(({ note }) => Math.round(note))).toEqual([45, 41, 48, 43])
    low.forEach(({ endSec }, i) => expect(endSec).toBeLessThan(2 * i + 1.2))
  })

  it('are written with bars that have none, which are read back as they are', () => {
    const grid: PlayingGrid = { bpm: 120, beats: 16, beatsPerBar: 4 }
    const made = [
      ...held(['A2', 'E3', 'A3', 'C4'], 0, 0.95),
      ...held(['F2', 'F3', 'A3', 'C4'], 2, 3.95),
    ]
    const text = playingText(heardIn([tones(8, made)], grid), grid)
    expect(text).toContain('chords: Am:2 N.C.:2 | F | N.C. | N.C.')
    expect(readBack(text, grid).chords).toEqual([
      ['Am', 0, 2],
      ['F', 4, 4],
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

describe('broken chords of half a bar each', () => {
  it('change at a bar line or halfway to the next, and at none of the other beats', () => {
    const [am, f, c, g, em] = [
      ['A2', 'A3', 'C4', 'E4'],
      ['F2', 'A3', 'C4', 'F4'],
      ['C3', 'G3', 'C4', 'E4'],
      ['G2', 'G3', 'B3', 'D4'],
      ['E2', 'G3', 'B3', 'E4'],
    ]
    const made = [am, f, c, g, am, am, em, em].flatMap((names, half) =>
      names.map((name, i): Tone => ({
        ...{ atSec: half + i / 4, endSec: half + i / 4 + 0.5, note: readPitch(name) ?? NaN },
        ...{ partials: STRING, attackSec: 0.005, level: (sec) => Math.exp(-sec / 0.5) },
      })),
    )
    const heard = heardIn([tones(8, made)], { bpm: 120, beats: 16, beatsPerBar: 4 })
    expect(heard.kind).toBe('chords')
    expect(heard.chords.filter(({ atSec }) => atSec % 1 !== 0)).toEqual([])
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

  it('is told at the pitch it is played at, and by the names its notes have without that', () => {
    const high = made.map((tone) => ({ ...tone, note: Number(tone.note) + 0.3 }))
    const { notes, ...rest } = heardIn([tones(8 * BEAT, high)], GRID)
    const heard = notes.filter(({ voice }) => voice === 'low').map(({ note }) => note)
    expect(heard).toHaveLength(BASS.length)
    heard.forEach((note, i) => {
      expect(Math.abs(note - 0.3 - (readPitch(BASS[i][0]) ?? NaN))).toBeLessThan(0.05)
    })
    const text = playingText({ notes, ...rest }, GRID)
    expect(text).toMatch(/It is tuned (2[89]|3[012]) cents high/)
    expect(readBack(text, GRID).low.map(({ note }) => note)).toEqual(
      BASS.map(([name]) => readPitch(name)),
    )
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

describe('a bass that stays on one note, far louder than the chords over it', () => {
  it('is not told surely as one voice', () => {
    const chords = [
      [60, 64, 69, 72],
      [60, 65, 69, 72],
      [60, 64, 67, 72],
      [59, 62, 67, 71],
    ]
    const bass = Array.from({ length: 16 }, (_, i): Tone => ({
      ...{ atSec: i / 2, endSec: i / 2 + 0.46, note: 33, partials: [1, 0.6, 0.4, 0.2] },
      ...{ attackSec: 0.005, level: (sec) => 2.2 * Math.exp(-sec / 0.6) },
    }))
    for (const hits of [[0], [0.5, 1.5]]) {
      const over = chords.flatMap((chord, bar) =>
        hits.flatMap((at, i) =>
          chord.map((note): Tone => ({
            ...{ atSec: 2 * bar + at, endSec: 2 * bar + (hits[i + 1] ?? 2) - 0.05, note },
            ...{ partials: [1, 0.5, 0.25, 0.12], level: (sec) => 0.4 * Math.exp(-sec / 2) },
          })),
        ),
      )
      const grid = { bpm: 120, beats: 16, beatsPerBar: 4 }
      const { kind, sure } = heardIn([tones(8, [...bass, ...over])], grid)
      expect(kind === 'line' ? sure : 0, `chords at ${hits.join(' and ')} s`).toBeLessThan(0.65)
    }
  })
})
