import { describe, expect, test } from 'vitest'

import { type JsonObject } from '../../../core/json'
import { type NoteHeard } from '../../../library/playing'
import { pieceOf, recording, STRICT } from '../../__tests__/piece-support'
import { type PartSound } from '../../piece'
import { perform } from '../../piece/perform'
import { Timeline } from '../../piece/timeline'
import { type PlayingRead } from '../chord-tones'
import { recordedIn } from '../recorded'
import { type SheetPart } from '../types'

const playing = (more: Partial<PlayingRead>): PlayingRead => ({
  ...{ version: 1, kind: 'line', sure: 0.9, key: { root: 0, mode: 'major' } },
  ...{ notes: [], chords: [], strokes: [], phrases: [] },
  ...more,
})

const SCALE = [60, 62, 64, 65, 67, 69, 71, 72]
/** Eight beats at 120: the scale of C major, a note on each beat, each of them half a beat long. */
const scale = (shift = 0): NoteHeard[] =>
  SCALE.map((note, i) => ({
    ...{ atSec: i / 2, endSec: i / 2 + 0.25, note: note + shift, levelDb: 0, sure: 0.9 },
  }))
const LINE = playing({ notes: scale() })

const C_MAJOR = { root: 0, mode: 'major' } as const
/** A loop of eight beats at 120 in C major. */
const loop = (facts: JsonObject = {}): PartSound =>
  recording('the-loop', {
    seconds: 4,
    loop: { seconds: 4, tempo: 120, beats: 8, key: C_MAJOR, hits: false, ...facts },
  })

/** What a part plays from its recording in a piece. */
async function read(
  document: JsonObject,
  sound: PartSound,
  ...takes: readonly PlayingRead[]
): Promise<ReturnType<typeof recordedIn>> {
  const seconds = sound.plays.kind === 'recording' ? sound.plays.seconds : NaN
  const piece = await pieceOf(
    { feel: STRICT, parts: { a: { sound: sound.id, role: 'lead' } }, ...document },
    sound,
  )
  const timeline = new Timeline(piece.form, piece.loop)
  const [played] = perform(piece, timeline)
  return recordedIn(
    played,
    takes.map((one) => ({ playing: one, seconds })),
    timeline,
  )
}

const song = (bars: number, play: JsonObject | string, more: JsonObject = {}): JsonObject => ({
  sections: { A: { bars, play: { a: play } } },
  ...more,
})

const rounded = (value: number): number => Math.round(value * 1000) / 1000
/** The beat, the length in beats and the height of each note. */
const told = ({ notes }: Pick<SheetPart, 'notes'>): number[][] =>
  notes.map(({ beat, beats, note }) => [beat, beats, note].map(rounded))

describe('a loop that is held', () => {
  test('has its notes on their beats, and comes back with each round', async () => {
    const part = await read(song(4, { hold: true }), loop(), LINE)
    expect(told(part)).toEqual([
      ...SCALE.map((note, i) => [i, 0.5, note]),
      ...SCALE.map((note, i) => [8 + i, 0.5, note]),
    ])
    expect(part.notes[9].from).toEqual({ is: 'read', place: 1 })
  })

  test('keeps its beats at the tempo of the piece, and is moved to its key', async () => {
    const part = await read(song(2, { hold: true }, { tempo: 105, key: 'D major' }), loop(), LINE)
    expect(told(part)).toEqual(SCALE.map((note, i) => [i, 0.5, note + 2]))
    expect(part.reading?.moved).toEqual([2])
    expect(part.reading?.cents).toBe(0)
  })

  test('is as much lower as it is run slower, where that is all that is done to it', async () => {
    // At 120.4 it is played at 120 with nothing but its speed changed: a third of a percent.
    const facts = { seconds: (8 * 60) / 120.4, tempo: 120.4 }
    const [seconds] = [facts.seconds]
    const sound = recording('the-loop', { seconds, loop: { ...facts, beats: 8, hits: false } })
    const part = await read(song(2, { hold: true }), sound, playing({ notes: [scale()[0]] }))
    expect(part.notes[0].note - 60).toBeCloseTo(12 * Math.log2(120 / 120.4), 6)
  })

  test('is read no further than its last beat, where it rings on', async () => {
    // Its eight beats take four seconds, and the file is six seconds long.
    const sound = recording('the-loop', {
      seconds: 6,
      loop: { seconds: 6, tempo: 120, beats: 8, hits: false },
    })
    const late: NoteHeard = { atSec: 4.5, endSec: 5, note: 80, levelDb: 0, sure: 1 }
    const part = await read(song(2, { cut: '0-8' }), sound, playing({ notes: [...scale(), late] }))
    expect(told(part)).toEqual(SCALE.map((note, i) => [i, 0.5, note]))
  })
})

describe('a loop that is cut', () => {
  test('has the notes of each piece where that is played', async () => {
    const part = await read(song(2, { cut: '4-8 0-2 6-8' }), loop(), LINE)
    expect(told(part).map(([beat, , note]) => [beat, note])).toEqual([
      ...[
        [0, 67],
        [1, 69],
        [2, 71],
        [3, 72],
      ],
      ...[
        [4, 60],
        [5, 62],
      ],
      ...[
        [6, 71],
        [7, 72],
      ],
    ])
    expect(part.notes.map(({ from }) => 'place' in from && from.place)).toEqual([
      ...[4, 5, 6, 7, 0, 1, 6, 7],
    ])
  })

  test('has them backwards where a piece is', async () => {
    const part = await read(song(1, { cut: '4-0' }), loop(), LINE)
    // Each fills the first half of its beat, which is the second half of one that goes back.
    expect(told(part)).toEqual([
      [0.5, 0.5, 65],
      [1.5, 0.5, 64],
      [2.5, 0.5, 62],
      [3.5, 0.5, 60],
    ])
    expect(part.reading?.back).toBe(true)
  })

  test('at twice its speed is an octave up, with half as many beats', async () => {
    const part = await read(song(1, { cut: '0-4', speed: 2 }), loop({ key: null }), LINE)
    expect(told(part)).toEqual(SCALE.map((note, i) => [i / 2, 0.25, note + 12]))
    expect(part.reading?.moved).toEqual([12])
  })

  test('is moved by what is asked for', async () => {
    const part = await read(song(2, { cut: '0-8', semitones: -1.5 }), loop({ key: null }), LINE)
    expect(told(part)).toEqual(SCALE.map((note, i) => [i, 0.5, note - 1.5]))
  })

  test('is softer where a piece is', async () => {
    const part = await read(song(2, { cut: '0-4@127 4-8@32' }), loop(), LINE)
    expect(part.notes.map(({ strength }) => rounded(strength))).toEqual([
      ...[1, 1, 1, 1],
      ...Array.from({ length: 4 }, () => rounded(32 / 127)),
    ])
  })
})

describe('a recording with no beat', () => {
  /** Three seconds: E4 for one, and G4 for two. */
  const phrase = playing({
    notes: [
      { atSec: 0, endSec: 1, note: 64.1, levelDb: 0, sure: 0.8 },
      { atSec: 1, endSec: 3, note: 67.1, levelDb: 0, sure: 0.8 },
    ],
  })

  test('is cut in seconds, and says the seconds of the file', async () => {
    const sound = recording('a-phrase', { seconds: 3 })
    const part = await read(song(1, { cut: '1s-3s' }), sound, phrase)
    expect(told(part)).toEqual([[0, 4, 67.1]])
    expect(part.notes[0].from).toEqual({ is: 'read', place: 1 })
    expect(part.reading?.cents).toBe(10)
  })

  test('is shorter where it is played higher', async () => {
    const sound = recording('a-phrase', { seconds: 3, note: 64.1 })
    const part = await read(song(1, 'E5:4'), sound, phrase)
    // An octave less a tenth of a semitone up: 1.9886 times as fast.
    const faster = 2 ** ((76 - 64.1) / 12)
    expect(told(part)).toEqual([
      // One second of the file and then two, at two beats a second.
      [0, rounded(2 / faster), 76],
      [rounded(2 / faster), rounded(4 / faster), 79],
    ])
  })

  test('plays its takes in turn', async () => {
    const other = playing({ notes: [{ ...phrase.notes[0], note: 50 }] })
    const sound = recording('two-takes', { seconds: 3 })
    const part = await read(song(2, 'C4:4 C4:4'), sound, phrase, other)
    expect(told(part).map(([beat, , note]) => [beat, note])).toEqual([
      [0, 64.1],
      [2, 67.1],
      [4, 50],
    ])
  })

  test('that goes on as a bed comes back where it is joined', async () => {
    // Of 20 seconds two are laid over the start of the next round, which comes after 18.
    const one = playing({ notes: [{ atSec: 5, endSec: 6, note: 48, levelDb: 0, sure: 1 }] })
    const sound = recording('a-bed', { seconds: 20, loop: 'bed' })
    const part = await read(song(24, { hold: true }), sound, one)
    expect(told(part)).toEqual([
      [10, 2, 48],
      [46, 2, 48],
      [82, 2, 48],
    ])
  })
})

describe('a piece that loops', () => {
  test('has what goes over its end at its start', async () => {
    const document = {
      loop: true,
      sections: { A: { bars: 1, pickup: 1, play: { a: { cut: '0-2', at: -1 } } } },
    }
    const part = await read(document, loop(), LINE)
    expect(told(part)).toEqual([
      [0, 0.5, 62],
      [3, 0.5, 60],
    ])
  })
})

describe('chords', () => {
  const chords = playing({
    kind: 'chords',
    key: { root: 4, mode: 'minor' },
    chords: [
      { atSec: 0, endSec: 2, symbol: 'Em7', sure: 0.8 },
      { atSec: 2, endSec: 4, symbol: 'C/G', sure: 0.7 },
    ],
    notes: [
      { atSec: 0, endSec: 2, note: 40.2, levelDb: 0, sure: 0.9, voice: 'low' },
      { atSec: 0, endSec: 2, note: 59.2, levelDb: 0, sure: 0.9, voice: 'high' },
    ],
  })
  const E_MINOR = { root: 4, mode: 'minor' } as const

  test('are named as they sound in the piece, in its spelling', async () => {
    const part = await read(
      song(2, { hold: true }, { key: 'F minor' }),
      loop({ key: E_MINOR }),
      chords,
    )
    expect(
      part.chords.map(({ beat, beats, symbol, root, bass, tones }) => ({
        ...{ beat, beats, symbol, root, bass, tones },
      })),
    ).toEqual([
      { beat: 0, beats: 4, symbol: 'Fm7', root: 5, bass: 5, tones: [0, 3, 7, 10] },
      { beat: 4, beats: 4, symbol: 'Db/Ab', root: 1, bass: 8, tones: [0, 4, 7] },
    ])
  })

  test('tell how far they are from the usual tuning', async () => {
    const part = await read(song(2, { cut: '0-8', semitones: 0.5 }), loop({ key: null }), chords)
    // 20 cents high in the file, and moved by 50.
    expect(part.chords.map(({ cents, symbol }) => [cents, symbol])).toEqual([
      [-30, 'Fm7'],
      [-30, 'Db/Ab'],
    ])
  })

  test('have a note that only their name tells, with that name as it is in the piece', async () => {
    const inner = { atSec: 0, endSec: 2, note: 55.2, levelDb: -8, sure: 0.6, symbol: 'Em7' }
    const one = { ...chords, notes: [...chords.notes, inner] }
    const part = await read(
      song(2, { hold: true }, { key: 'F minor' }),
      loop({ key: E_MINOR }),
      one,
    )
    expect(part.notes.map(({ note, from }) => [rounded(note), from])).toEqual([
      [41.2, { is: 'read', place: 0 }],
      [56.2, { is: 'named', place: 0, symbol: 'Fm7' }],
      [60.2, { is: 'read', place: 0 }],
    ])
    expect(part.notes[1].sure).toBe(0.6)
  })

  test('that are broken into their notes have no others', async () => {
    const broken = playing({
      kind: 'chords',
      chords: [{ atSec: 0, endSec: 2, symbol: 'Em7', sure: 0.8 }],
      notes: [{ atSec: 0, endSec: 0.5, note: 52, levelDb: 0, sure: 0.9 }],
    })
    const part = await read(song(1, { cut: '0-4' }), loop({ key: null }), broken)
    expect(part.chords.map(({ symbol }) => symbol)).toEqual(['Em7'])
    expect(told(part)).toEqual([[0, 1, 52]])
  })
})

describe('drums', () => {
  test('are strokes of the usual map, where they are struck', async () => {
    const beat = playing({
      kind: 'strokes',
      strokes: [
        { atSec: 0, endSec: 0.5, drums: ['kick', 'hat'], levelDb: 0, drumsDb: [0, 0], sure: 0.9 },
        { atSec: 0.5, endSec: 1, drums: ['snare'], levelDb: 0, drumsDb: [0], sure: 0.7 },
      ],
    })
    const part = await read(song(1, { cut: '0-2 1-2:1 0-1' }), loop({ key: null }), beat)
    expect(part.strokes.map(({ beat: at, drum, key }) => [at, drum, key])).toEqual([
      [0, 'kick', 36],
      [0, 'closed hat', 42],
      [1, 'snare', 38],
      [2, 'snare', 38],
      [3, 'kick', 36],
      [3, 'closed hat', 42],
    ])
    expect(part.strokes[2].sure).toBe(0.7)
    expect(part.notes).toEqual([])
  })
})
