// What a playing says in words: rows that are read back as the same music, and what the sentences beside them hold.

import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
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

/** Notes as a hand plays them that is so many seconds late. */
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

const chord = (symbol: string, beat: number, beats: number, sure = 0.9): ChordHeard => ({
  atSec: (beat * 60) / GRID.bpm,
  endSec: ((beat + beats) * 60) / GRID.bpm,
  symbol,
  sure,
})

type Struck = readonly [beat: number, ...drums: (readonly [DrumHeard, number])[]]

/** Strokes by the beat they fall on, each drum with how far it is under its loudest. */
const struck = (
  strokes: readonly Struck[],
  { bpm }: PlayingGrid,
  late: (beat: number) => number = () => 0,
): StrokeHeard[] =>
  strokes.map(([beat, ...drums]) => ({
    atSec: (beat * 60) / bpm + late(beat),
    endSec: (beat * 60) / bpm + late(beat) + 0.1,
    drums: drums.map(([drum]) => drum),
    levelDb: 0,
    drumsDb: drums.map(([, level]) => level),
    sure: 0.95,
  }))

const round = (beats: number): number => Math.round(beats * 1e6) / 1e6
/** What a row says, as it was written: `[note, beat, beats]`. */
const asWritten = (notes: readonly { note: number; beat: number; beats: number }[]): Written[] =>
  notes.map(({ note, beat, beats }) => [note, round(beat), round(beats)])

const PHRASE: readonly Written[] = [
  [52, 0, 2],
  [55, 2, 1],
  [54, 3, 1],
  [57, 4, 3],
]

describe('a line in the notation of a piece', () => {
  it('is one row with bar lines and rests whose lengths add up to the bars', () => {
    const text = playingText(made({ notes: played(PHRASE, GRID) }), GRID)
    expect(text).toContain('\nnotes: E3:2 G3:1 F#3:1 | A3:3 r:1\n')
    const { notes, issues } = readBack(text, GRID)
    expect(issues).toEqual([])
    expect(asWritten(notes)).toEqual(PHRASE)
  })

  it('ties a note over a bar line, and holds one through more than a bar', () => {
    const grid = { bpm: 120, beats: 12, beatsPerBar: 4 }
    const written: Written[] = [
      [60, 2, 8.5],
      [62, 10.5, 1.5],
    ]
    const text = playingText(made({ notes: played(written, grid) }), grid)
    const { notes, issues } = readBack(text, grid)
    expect(issues).toEqual([])
    expect(asWritten(notes)).toEqual(written)
  })

  it('counts in the coarsest step that all of it stands on', () => {
    const steps = [
      [1, 'quarters'],
      [1 / 2, 'eighths'],
      [1 / 4, 'sixteenths'],
      [1 / 3, 'triplets of eighths'],
    ] as const
    for (const [step, name] of steps) {
      const written = Array.from({ length: 6 }, (_, i): Written => [60 + i, i * step, step])
      const text = playingText(made({ notes: played(written, GRID) }), GRID)
      expect(text, name).toContain(`counts in ${name}`)
      const { notes, issues } = readBack(text, GRID)
      expect(issues, name).toEqual([])
      expect(asWritten(notes), name).toEqual(
        written.map(([note, beat, beats]) => [note, round(beat), round(beats)]),
      )
    }
  })

  it('says how late it is played, and leaves that out of the row', () => {
    const late = played(PHRASE, GRID, { late: () => 0.03 })
    const text = playingText(made({ notes: late }), GRID)
    expect(text).toContain('late by 30 ms on average')
    expect(asWritten(readBack(text, GRID).notes)).toEqual(PHRASE)
    const early = played(PHRASE, GRID, { late: (beat) => (beat === 0 ? 0 : -0.02) })
    expect(playingText(made({ notes: early }), GRID)).toMatch(/early by 1[5-9] ms on average/)
  })

  it('says how it is swung, and writes it straight', () => {
    // Every second eighth comes after 58 percent of its beat: 50 ms late at 96 BPM.
    const swing = (beat: number): number => (beat % 1 === 0 ? 0 : (0.08 * 60) / GRID.bpm)
    const written = Array.from({ length: 16 }, (_, i): Written => [60 + (i % 5), i / 2, 0.5])
    const text = playingText(made({ notes: played(written, GRID, { late: swing }) }), GRID)
    expect(text).toContain('counts in eighths')
    expect(text).toContain('swung, 58 percent')
    expect(asWritten(readBack(text, GRID).notes)).toEqual(written)
  })

  it('keeps a short note as long as its place unless a real rest follows', () => {
    const detached = played(PHRASE, GRID).map((note) => ({ ...note, endSec: note.endSec - 0.1 }))
    expect(playingText(made({ notes: detached }), GRID)).toContain('E3:2 G3:1 F#3:1 | A3:3 r:1')
    const short = played([[52, 0, 1], ...PHRASE.slice(1)], GRID)
    expect(playingText(made({ notes: short }), GRID)).toContain('E3:1 r:1 G3:1')
  })

  it('spells its notes by the key', () => {
    const black = played(
      [
        [58, 0, 2],
        [66, 2, 2],
      ],
      GRID,
    )
    const inKey = (root: number, mode: 'major' | 'minor'): string =>
      playingText(made({ notes: black, key: { root, mode } }), GRID)
    expect(inKey(5, 'major')).toContain('notes: Bb3:2 Gb4:2')
    expect(inKey(4, 'minor')).toContain('notes: A#3:2 F#4:2')
    expect(inKey(4, 'minor')).toContain('E minor')
    expect(inKey(4, 'minor')).toContain('G major')
  })

  it('names the notes of a recording that is tuned high as they are fingered', () => {
    // 36, 42, 48 and 54 cents high for two beats, one, one and three: 46 on average.
    const high = played(PHRASE, GRID).map((each, i) => ({
      ...each,
      note: each.note + 0.36 + i * 0.06,
    }))
    const text = playingText(made({ notes: high }), GRID)
    expect(text).toContain('notes: E3:2 G3:1 F#3:1 | A3:3 r:1')
    expect(text).toContain('46 cents high')
  })

  it('names what was not clear, by where it is', () => {
    const notes = played(PHRASE, GRID)
    expect(playingText(made({ notes }), GRID)).not.toContain('clear')
    notes[2] = { ...notes[2], sure: 0.4 }
    const [line] = playingText(made({ notes }), GRID)
      .split('\n')
      .filter((each) => each.startsWith('Not clear'))
    expect(line).toContain('F#3 on beat 4 of bar 1')
    expect(line).not.toContain('E3')
  })

  it('names the least sure of many that were not clear, in order, and counts the others', () => {
    // Of sixteen notes only the first and the last are clear. Six are less sure than the rest.
    const least = [3, 5, 6, 10, 13, 14]
    const written = Array.from({ length: 16 }, (_, i): Written => [48 + i, i / 2, 0.5])
    const notes = played(written, GRID).map((note, i) => {
      const sure = i === 0 || i === 15 ? 0.95 : least.includes(i) ? 0.4 + i / 100 : 0.7
      return { ...note, sure }
    })
    const keys = ['D#3', 'F3', 'F#3', 'A#3', 'C#4', 'D4']
    const beats = ['2.5 of bar 1', '3.5 of bar 1', '4 of bar 1', '2 of bar 2', '3.5 of bar 2']
    const places = [...beats, '4 of bar 2'].map((beat, i) => `${keys[i]} on beat ${beat}`)
    expect(playingText(made({ notes }), GRID)).toContain(`${places.join('; ')}; 8 more.`)
    const free = keys.map((key, i) => `${key} at ${(least[i] * 0.3125).toFixed(1)} s`)
    expect(playingText(made({ notes }))).toContain(`${free.join('; ')}; 8 more.`)
  })

  it('leaves out the lesser of two notes on one step, and says so', () => {
    const notes = [
      ...played(PHRASE, GRID),
      { atSec: 0.01, endSec: 0.05, note: 64, levelDb: -9, sure: 0.5 },
    ]
    const text = playingText(made({ notes }), GRID)
    expect(asWritten(readBack(text, GRID).notes)).toEqual(PHRASE)
    expect(text).toContain('1 note')
  })
})

describe('chords in the notation of a piece', () => {
  it('are one row, with the lowest and the highest voice beside it', () => {
    const low: Written[] = [
      [40, 0, 4],
      [36, 4, 2],
      [35, 6, 2],
    ]
    const high: Written[] = [
      [71, 0, 4],
      [72, 4, 2],
      [74, 6, 2],
    ]
    const playing = made({
      kind: 'chords',
      chords: [chord('Em7', 0, 4), chord('C', 4, 2), chord('G/B', 6, 2)],
      notes: [...played(low, GRID, { voice: 'low' }), ...played(high, GRID, { voice: 'high' })],
    })
    const text = playingText(playing, GRID)
    expect(text).toContain('\nchords: Em7 | C:2 G/B:2\n')
    expect(text).toContain('\nlow: E2:4 | C2:2 B1:2\n')
    expect(text).toContain('\nhigh: B4:4 | C5:2 D5:2\n')
    const back = readBack(text, GRID)
    expect(back.issues).toEqual([])
    expect(back.chords).toEqual([
      ['Em7', 0, 4],
      ['C', 4, 2],
      ['G/B', 6, 2],
    ])
    expect(asWritten(back.low)).toEqual(low)
    expect(asWritten(back.high)).toEqual(high)
  })

  it('go on over a bar line as one, and rest where there is none', () => {
    const grid = { ...GRID, beats: 16 }
    const chords = [chord('Dm9', 0, 8), chord('G7', 10, 2)]
    const text = playingText(made({ kind: 'chords', chords }), grid)
    expect(text).toContain('chords: Dm9 | % | N.C.:2 G7:2 | N.C.')
    const back = readBack(text, grid)
    expect(back.issues).toEqual([])
    expect(back.chords).toEqual([
      ['Dm9', 0, 8],
      ['G7', 10, 2],
    ])
  })

  it('stand in one bar where there is only one', () => {
    const grid = { ...GRID, beats: 4 }
    const chords = [chord('C', 0, 2), chord('G', 2, 2)]
    const back = readBack(playingText(made({ kind: 'chords', chords }), grid), grid)
    expect(back.issues).toEqual([])
    expect(back.chords).toEqual([
      ['C', 0, 2],
      ['G', 2, 2],
    ])
  })

  it('leaves out a voice that is not clear, and says so', () => {
    const playing = made({
      kind: 'chords',
      chords: [chord('Em7', 0, 4), chord('C', 4, 4)],
      notes: [
        ...played(PHRASE, GRID, { voice: 'high', sure: 0.3 }),
        ...played([[40, 0, 8]], GRID, { voice: 'low' }),
      ],
    })
    const text = playingText(playing, GRID)
    expect(text).toContain('\nlow: E2:4~ | E2:4\n')
    expect(text).not.toContain('\nhigh:')
    expect(text).toMatch(/Not clear: .*highest voice/)
  })

  it('says of a root and a fifth that the third was not heard', () => {
    const playing = made({ kind: 'chords', chords: [chord('E5', 0, 4), chord('C', 4, 4, 0.5)] })
    const line = playingText(playing, GRID)
      .split('\n')
      .find((each) => each.startsWith('Not clear'))
    expect(line).toContain('third of E5')
    expect(line).toContain('C in bar 2')
  })
})

describe('strokes in the notation of a piece', () => {
  const BREAK: readonly Struck[] = [
    [0, ['kick', 0], ['hat', 0]],
    [0.5, ['hat', -5]],
    [1, ['snare', 0], ['hat', 0]],
    [1.5, ['hat', -5]],
    [1.75, ['snare', -9]],
    [2, ['hat', 0]],
    [2.5, ['kick', -4], ['hat', -5]],
    [3, ['snare', 0], ['hat', 0]],
    [3.5, ['hat', -5]],
  ]
  const grid = { bpm: 90, beats: 4, beatsPerBar: 4 }

  it('are a row of steps for each drum, with how hard each is', () => {
    const text = playingText(made({ kind: 'strokes', strokes: struck(BREAK, grid) }), grid)
    expect(text).toContain('\nkick: X... .... ..x. ....\n')
    expect(text).toContain('\nsnare: .... X..o .... X...\n')
    expect(text).toContain('\nhat: x.o. x.o. x.o. x.o.\n')
    expect(text).toContain('step 0.25')
    expect(readBack(text, grid).issues).toEqual([])
  })

  it('are read back on their beats, also in threes', () => {
    const three = { bpm: 100, beats: 6, beatsPerBar: 3 }
    const beats = [0, 2 / 3, 1, 5 / 3, 2, 3, 4, 13 / 3, 14 / 3, 5]
    const playing = made({
      kind: 'strokes',
      strokes: struck(
        beats.map((beat) => [beat, ['tom', 0]]),
        three,
      ),
    })
    const back = readBack(playingText(playing, three), three)
    expect(back.issues).toEqual([])
    expect(back.hits.map(({ beat }) => round(beat))).toEqual(beats.map(round))
  })

  it('are written straight where they are swung, and that is said', () => {
    const late = (beat: number): number => ((beat * 4) % 2 === 1 ? (0.16 / 4) * (60 / 90) : 0)
    const sixteenths = Array.from({ length: 16 }, (_, i): Struck => [i / 4, ['hat', 0]])
    const strokes = struck(sixteenths, grid, late)
    // 0.04 of a beat later is 0.04 / 0.5 = 8 percent of the pair: 58 percent.
    const text = playingText(made({ kind: 'strokes', strokes }), grid)
    expect(text).toContain('\nhat: xxxx xxxx xxxx xxxx\n')
    expect(text).toContain('swung, 58 percent')
  })
})

describe('a recording with no beat', () => {
  const note = (midi: number, atSec: number, endSec: number, levelDb = 0): NoteHeard => ({
    atSec,
    endSec,
    note: midi,
    levelDb,
    sure: 0.9,
  })
  const phrases = [
    { fromSec: 1.2, toSec: 3.1 },
    { fromSec: 12.4, toSec: 20.1 },
    { fromSec: 24, toSec: 25 },
  ]
  const notes = [
    note(62, 1.2, 3.1, -6),
    ...[57, 60, 62, 64].map((midi, i) => note(midi, 12.4 + 2 * i, 14.2 + 2 * i, -9)),
    note(67, 24, 25),
  ]

  it('is said by its phrases, with their notes, and which is the longest and the loudest', () => {
    const text = playingText(made({ notes, phrases }))
    expect(text).toContain('\n12.4s-20.1s: A3 C4 D4 E4\n')
    expect(text).toContain('6 notes, A3 to G4, in 3 phrases')
    expect(text).toMatch(/longest [^.]*12\.4 s/)
    expect(text).toMatch(/loudest [^.]*24\.0 s/)
    expect(readBack(text).issues).toEqual([])
  })

  it('keeps to its limit with the clearest and the longest of many, in order', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ fromSec: 10 * i, toSec: 10 * i + 4 }))
    // The phrase from 300 s on is the clearest, and the one from 420 s the longest.
    many[42] = { fromSec: 420, toSec: 429 }
    const all = many.flatMap(({ fromSec, toSec }, i) =>
      Array.from({ length: 8 }, (_, k): NoteHeard => {
        const each = (toSec - fromSec) / 8
        const at = fromSec + k * each
        return { ...note(60 + k, at, at + each), sure: i === 30 ? 1 : 0.6 }
      }),
    )
    const text = playingText(made({ notes: all, phrases: many }), undefined, { most: 700 })
    expect(text.length).toBeLessThanOrEqual(700)
    expect(text).toContain('60 phrases')
    expect(text).toContain('300.0s-304.0s: C4 C#4')
    expect(text).toContain('420.0s-429.0s: C4 C#4')
    const from = [...text.matchAll(/^(\d+\.\d)s-/gm)].map(([, sec]) => Number(sec))
    expect(from.length).toBeGreaterThan(4)
    expect(from).toEqual([...from].sort((a, b) => a - b))
    expect(text).toContain(`${from.length} of them`)
  })

  it('writes as much of a phrase as there is room for, where one has too many notes', () => {
    const long = Array.from({ length: 900 }, (_, i) => note(60 + (i % 12), i * 0.5, i * 0.5 + 0.5))
    const playing = made({ notes: long, phrases: [{ fromSec: 0, toSec: 450 }] })
    const text = playingText(playing)
    expect(text.length).toBeLessThanOrEqual(1600)
    expect(text.length).toBeGreaterThan(1200)
    expect(readBack(text).issues).toEqual([])
    expect(text).toContain('0.0s-')
  })

  it('names its chords by phrase, and its drums by when they are struck', () => {
    const chords = [
      { atSec: 0, endSec: 2, symbol: 'Em7', sure: 0.9 },
      { atSec: 2, endSec: 5, symbol: 'C', sure: 0.9 },
    ]
    const lines = playingText(made({ kind: 'chords', chords })).split('\n')
    expect(lines).toContain('0.0s-5.0s: Em7 C')
    const strokes = struck(
      [
        [0, ['kick', 0], ['hat', 0]],
        [1, ['snare', 0]],
      ],
      GRID,
    )
    const text = playingText(made({ kind: 'strokes', strokes }))
    expect(text).toContain('0.00 kick+hat, 0.63 snare')
    const doubtful = strokes.map((stroke) => ({ ...stroke, sure: 0.4 }))
    expect(playingText(made({ kind: 'strokes', strokes: doubtful }))).toContain(
      'kick+hat at 0.00 s; snare at 0.63 s.',
    )
  })

  it('says how it is tuned, of chords as of a line', () => {
    const low = notes.map((each) => ({ ...each, note: each.note - 0.3, voice: 'low' as const }))
    const chords = [{ atSec: 1.2, endSec: 3.1, symbol: 'Dm', sure: 0.9 }]
    expect(playingText(made({ notes: low, phrases }))).toContain('30 cents low')
    expect(playingText(made({ kind: 'chords', chords, notes: low, phrases }))).toContain(
      '30 cents low',
    )
  })
})

describe('whether it is chords or a line', () => {
  const notClear = (playing: Playing, grid?: PlayingGrid): string =>
    playingText(playing, grid)
      .split('\n')
      .filter((line) => line.startsWith('Not clear'))
      .join()

  it('is said to be not clear where it is less sure than its chords and its notes are', () => {
    const line = { notes: played(PHRASE, GRID) }
    const chords = { kind: 'chords', chords: [chord('Em7', 0, 4), chord('C', 4, 4)] } as const
    for (const grid of [GRID, undefined]) {
      // Each of its notes and chords is 0.9 sure: 0.6 of all of it leaves two thirds for the kind.
      expect(notClear(made({ ...line, sure: 0.6 }), grid)).toMatch(/one line, or chords/)
      expect(notClear(made({ ...chords, sure: 0.6 }), grid)).toMatch(/chords, or one line/)
      expect(notClear(made({ ...line, sure: 0.88 }), grid)).toBe('')
      // With a beat it says that there are no voices to write.
      expect(notClear(made({ ...chords, sure: 0.88 }), grid)).not.toMatch(/one line/)
    }
  })
})

describe('what plays nothing', () => {
  it('is said in a sentence, with where it sounds', () => {
    const text = playingText(made({ kind: 'nothing', sure: 0.9 }))
    expect(text).toMatch(/no notes/)
    expect(text).toContain('0.0 s to 5.0 s')
    expect(playingText(made({ kind: 'nothing', sure: 1, phrases: [] }))).toMatch(/silent/)
  })

  it('is not called silent where it can be heard: a click alone has no phrase either', () => {
    expect(playingText(made({ kind: 'nothing', sure: 0.9, phrases: [] }))).toBe(
      'It has no notes, chords or strokes that can be told, 90 percent sure.',
    )
  })
})

describe('any playing at all', () => {
  const chance = seededRandom(7, 'playings')
  const whole = (below: number): number => Math.floor(chance() * below)
  const STEPS = [1, 1 / 2, 1 / 4, 1 / 3]

  /** A loop as somebody might play it: on one step, a little late and a little loose. */
  function anyLoop(): { grid: PlayingGrid; step: number; places: number[]; atSec: number[] } {
    const beatsPerBar = 3 + whole(2)
    const bars = 1 + whole(8)
    const grid = { bpm: 60 + whole(80), beats: bars * beatsPerBar, beatsPerBar }
    const step = STEPS[whole(4)]
    const steps = Math.round(grid.beats / step)
    const places = Array.from({ length: steps }, (_, i) => i).filter(() => chance() < 0.7)
    const late = 0.03 * (2 * chance() - 1)
    const atSec = places.map((place) =>
      Math.max(0, (place * step * 60) / grid.bpm + late + 0.006 * (2 * chance() - 1)),
    )
    return { grid, step, places, atSec }
  }

  it('is read back as the same notes on the same beats', () => {
    for (let time = 0; time < 150; time += 1) {
      const { grid, step, places, atSec } = anyLoop()
      if (places.length < 4) continue
      const notes = places.map((_, i): NoteHeard => {
        const next = atSec[i + 1] ?? (grid.beats * 60) / grid.bpm
        const held = chance() < 0.8 ? 1 : 0.4
        const at = { atSec: atSec[i], endSec: atSec[i] + held * (next - atSec[i]) }
        return { ...at, note: 36 + whole(60) + 0.2 * (chance() - 0.5), levelDb: 0, sure: 0.9 }
      })
      const text = playingText(made({ notes }), grid, { most: 1e5 })
      const back = readBack(text, grid)
      expect(back.issues, text).toEqual([])
      expect(
        back.notes.map(({ note, beat }) => [note, round(beat)]),
        text,
      ).toEqual(notes.map(({ note }, i) => [Math.round(note), round(places[i] * step)]))
    }
  })

  it('is read back as the same chords on the same beats', () => {
    const ROOTS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
    const TRIADS = ['', 'm', '5', 'sus2', 'sus4', 'dim', 'aug', '6', 'm6', 'add9']
    const KINDS = [...TRIADS, '7', 'maj7', 'm7', 'm7b5', '9', 'maj9', 'm9']
    type Stands = readonly [symbol: string, beat: number, beats: number]
    /** A chord that goes on over a bar line is named in both bars. */
    const joined = (chords: readonly Stands[]): Stands[] =>
      chords.reduce<Stands[]>((before, [symbol, beat, beats]) => {
        const last = before.at(-1)
        if (last?.[0] !== symbol || last[1] + last[2] !== beat)
          return [...before, [symbol, beat, beats]]
        return [...before.slice(0, -1), [symbol, last[1], last[2] + beats]]
      }, [])
    for (let time = 0; time < 100; time += 1) {
      const { grid } = anyLoop()
      const written: Stands[] = []
      let beat = 0
      while (beat < grid.beats) {
        const beats = Math.min(grid.beats - beat, 1 + whole(6))
        const over = chance() < 0.3 ? `/${ROOTS[whole(14)]}` : ''
        const symbol = `${ROOTS[whole(14)]}${KINDS[whole(17)]}${over}`
        // Now and then nothing is played for a while.
        if (chance() < 0.9) written.push([symbol, beat, beats])
        beat += beats
      }
      const chords = written.map(([symbol, from, beats]): ChordHeard => {
        const each = 60 / grid.bpm
        return { atSec: from * each, endSec: (from + beats) * each, symbol, sure: 0.9 }
      })
      const text = playingText(made({ kind: 'chords', chords }), grid, { most: 1e5 })
      const back = readBack(text, grid)
      expect(back.issues, text).toEqual([])
      expect(joined(back.chords), text).toEqual(joined(written))
    }
  })

  it('is read back as the same strokes on the same beats', () => {
    const DRUMS: DrumHeard[] = ['kick', 'snare', 'hat', 'open hat', 'tom', 'cymbal', 'percussion']
    for (let time = 0; time < 100; time += 1) {
      const { grid, step, places, atSec } = anyLoop()
      if (places.length < 4) continue
      const strokes = places.map((_, i): StrokeHeard => {
        const drums = DRUMS.filter(() => chance() < 0.3)
        if (drums.length === 0) drums.push('hat')
        const drumsDb = drums.map(() => -12 * chance())
        return { atSec: atSec[i], endSec: atSec[i] + 0.1, drums, drumsDb, levelDb: 0, sure: 0.9 }
      })
      const text = playingText(made({ kind: 'strokes', strokes }), grid, { most: 1e5 })
      const back = readBack(text, grid)
      expect(back.issues, text).toEqual([])
      const meant = strokes.flatMap(({ drums }, i) =>
        drums.map((drum) => `${round(places[i] * step)} ${drum}`),
      )
      expect(back.hits.map(({ beat, voice }) => `${round(beat)} ${voice}`).sort(), text).toEqual(
        meant.sort(),
      )
    }
  })

  it('keeps to its limit, and what is left of its rows is read all the same', () => {
    const grid = { bpm: 120, beats: 64, beatsPerBar: 4 }
    const written = Array.from({ length: 256 }, (_, i): Written => [60 + (i % 12), i / 4, 0.25])
    const line = made({ notes: played(written, grid) })
    const drums = made({
      kind: 'strokes',
      strokes: struck(
        written.map(([, beat]) => [beat, ['kick', 0], ['snare', 0], ['hat', 0], ['tom', 0]]),
        grid,
      ),
    })
    for (const playing of [line, drums]) {
      for (const most of [1600, 700, 300, 120, 40, 5, 0]) {
        const text = playingText(playing, grid, { most })
        expect(text.length).toBeLessThanOrEqual(most)
        const { issues, bars } = readBack(text)
        expect(issues, text).toEqual([])
        if (most === 700) {
          expect(bars).toBeGreaterThan(0)
          expect(bars).toBeLessThan(16)
          expect(text).toContain(`first ${bars} of its 16 bars`)
        }
      }
    }
    expect(playingText(line, grid).length).toBeLessThanOrEqual(1600)
    // Every note over a bar line, so that none is left hanging where the row is cut.
    const held = written.slice(0, 32).map(([note], i): Written => [note, 2 * i + 1, 2])
    const tied = made({ notes: played(held.slice(0, -1), grid) })
    expect(readBack(playingText(tied, grid, { most: 350 })).issues).toEqual([])
  })
})
