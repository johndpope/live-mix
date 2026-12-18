// Turns of music that are right, and that have a half step in them or a note
// outside the key. Whoever is told of one as a fault takes the colour out of a
// piece, so nothing may be told of them: not where their chords are written, with
// the key or without it, not where the key alone is, and not where a document
// says nothing of either.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { codes, lineFrom, toldOf } from './harmony-support'

interface Turn {
  readonly key: string
  readonly chords: string
  /** The same chords by shorter names, which leave out what a hand plays on top of them. */
  readonly plain?: string
  readonly keys: string
  readonly bass: string
  readonly voice: string
}

const TURNS: Readonly<Record<string, Turn>> = {
  'a flat ninth that leads home in minor': {
    key: 'C minor',
    chords: 'Cm | G7b9 | Cm | Cm',
    plain: 'Cm | G | Cm | Cm',
    keys: '[Eb3 G3 C4]:4 | [F3 B3 D4 Ab4]:4 | [Eb3 G3 C4]:4 | [Eb3 G3 C4]:4',
    bass: 'C2:4 | G2:4 | C2:4 | C2:4',
    voice: 'G4:4 | B4:4 | C5:4 | G4:4',
  },
  'a flat ninth that one hand plays with its chord, in major': {
    key: 'C major',
    chords: 'C | G7b9 | C | C',
    plain: 'C | G | C | C',
    keys: '[E3 G3 C4]:4 | [F3 Ab3 B3 D4]:4 | [E3 G3 C4]:4 | [E3 G3 C4]:4',
    bass: 'C2:4 | G2:4 | C2:4 | C2:4',
    voice: 'G4:4 | F4:4 | E4:4 | G4:4',
  },
  'a sharp ninth over the third of a seventh chord': {
    key: 'E minor',
    chords: 'E7#9 | A7 | E7#9 | E7#9',
    plain: 'E | A | E | E',
    keys: '[G#3 D4 G4]:4 | [G3 C#4 E4]:4 | [G#3 D4 G4]:4 | [G#3 D4 G4]:4',
    bass: 'E2:4 | A2:4 | E2:4 | E2:4',
    voice: 'B4:2 G4:2 | E4:4 | D4:2 E4:2 | B4:4',
  },
  'a tune that touches the flat ninth of a minor key': {
    key: 'D minor',
    chords: 'Dm | A7 | Dm | Gm',
    plain: 'Dm | A | Dm | Gm',
    keys: '[F3 A3 D4]:4 | [G3 C#4 E4]:4 | [F3 A3 D4]:4 | [G3 Bb3 D4]:4',
    bass: 'D2:4 | A2:4 | D2:4 | G2:4',
    voice: 'A4:2 F4:2 | E4:1 G4:1 Bb4:1 C#5:1 | D5:4 | Bb4:2 G4:2',
  },
  'a bass that goes down by half steps under one chord': {
    key: 'A minor',
    chords: 'Am | Am/G# | Am/G | Am/F#',
    plain: 'Am | Am | Am | Am',
    keys: '[A3 C4 E4]:4 | [A3 C4 E4]:4 | [A3 C4 E4]:4 | [A3 C4 E4]:4',
    bass: 'A2:4 | G#2:4 | G2:4 | F#2:4',
    voice: 'E5:4 | E5:4 | C5:4 | A4:4',
  },
  'a voice inside the chords that goes down by half steps': {
    key: 'A minor',
    chords: 'Am | AmM7 | Am7 | Am6',
    plain: 'Am | Am | Am | Am',
    keys: '[A3 C4 E4]:4 | [G#3 C4 E4]:4 | [G3 C4 E4]:4 | [F#3 C4 E4]:4',
    bass: 'A2:4 | A2:4 | A2:4 | A2:4',
    voice: 'E5:4 | E5:4 | C5:4 | A4:4',
  },
  'a fifth that rises by half steps to the next chord': {
    key: 'C major',
    chords: 'C | C+ | F | Fm',
    keys: '[C4 E4 G4]:4 | [C4 E4 G#4]:4 | [C4 F4 A4]:4 | [C4 F4 Ab4]:4',
    bass: 'C2:4 | C2:4 | F2:4 | F2:4',
    voice: 'C5:4 | C5:4 | C5:4 | C5:4',
  },
  'a fourth that is held over the change and falls': {
    key: 'C major',
    chords: 'F | C | G | C',
    keys: '[C4 F4 A4]:4 | [C4 E4 G4]:4 | [B3 D4 G4]:4 | [C4 E4 G4]:4',
    bass: 'F2:4 | C2:4 | G2:4 | C2:4',
    voice: 'F5:4~ | F5:1 E5:3 | C5:1 B4:3 | C5:4',
  },
  'a leading note that is held over the change and rises': {
    key: 'C minor',
    chords: 'G7 | Cm | Fm | Cm',
    keys: '[F3 G3 D4]:4 | [Eb3 G3 C4]:4 | [F3 Ab3 C4]:4 | [Eb3 G3 C4]:4',
    bass: 'G2:4 | C2:4 | F2:4 | C2:4',
    voice: 'B4:4~ | B4:1 C5:3 | Ab4:4 | G4:4',
  },
  'a sixth that falls to the fifth of every chord': {
    key: 'C major',
    chords: 'C | Am | F | G',
    keys: '[E3 G3 C4]:4 | [E3 A3 C4]:4 | [F3 A3 C4]:4 | [D3 G3 B3]:4',
    bass: 'C2:4 | A1:4 | F1:4 | G1:4',
    voice: 'A4:2 G4:2 | F4:2 E4:2 | D5:2 C5:2 | E5:2 D5:2',
  },
  'a bass that comes to the next chord a beat early': {
    key: 'C major',
    chords: 'C | F | G | C',
    keys: '[E3 G3 C4]:4 | [F3 A3 C4]:4 | [G3 B3 D4]:4 | [E3 G3 C4]:4',
    bass: 'C2:3 F2:1 | F2:3 G2:1 | G2:3 C2:1 | C2:4',
    voice: 'G4:4 | A4:4 | B4:4 | C5:4',
  },
  'a tune that comes to the next chord half a beat early': {
    key: 'C major',
    chords: 'C | F | G | C',
    keys: '[E3 G3 C4]:4 | [F3 A3 C4]:4 | [D3 G3 B3]:4 | [E3 G3 C4]:4',
    bass: 'C2:4 | F2:4 | G2:4 | C2:4',
    voice: 'G4:3.5 A4:0.5 | A4:3.5 B4:0.5 | B4:3.5 C5:0.5 | C5:4',
  },
  'a bass that is held over the change and falls': {
    key: 'C major',
    chords: 'C | G/B | Am | G',
    plain: 'C | G | Am | G',
    keys: '[E3 G3 C4]:4 | [G3 B3 D4]:4 | [A3 C4 E4]:4 | [G3 B3 D4]:4',
    bass: 'C3:4~ | C3:1 B2:3~ | B2:1 A2:3 | G2:4',
    voice: 'G4:4 | G4:4 | E4:4 | D4:4',
  },
  'a tune that stays on one note over four chords': {
    key: 'C major',
    chords: 'C | Am | F | G',
    keys: '[E3 G3 C4]:4 | [E3 A3 C4]:4 | [F3 A3 C4]:4 | [D3 G3 B3]:4',
    bass: 'C2:4 | A1:4 | F1:4 | G1:4',
    voice: 'C5:4 | C5:4 | C5:4 | C5:4',
  },
  'a blues': {
    key: 'F major',
    chords: 'F7 | Bb7 | F7 | C7',
    plain: 'F | Bb | F | C',
    keys: '[A3 Eb4]:4 | [Ab3 D4]:4 | [A3 Eb4]:4 | [Bb3 E4 G4]:4',
    bass: 'F2:1 A2:1 C3:1 D3:1 | Bb2:1 D3:1 F3:1 E3:1 | F2:1 A2:1 C3:1 B2:1 | C3:1 E3:1 G3:1 E3:1',
    voice: 'Ab4:1.5 F4:0.5 C5:2 | Db5:1 Bb4:3 | Ab4:1 A4:1 F4:2 | Ab4:2 C5:2',
  },
  'a minor third that is pulled up to the major one': {
    key: 'A major',
    chords: 'A7 | D7 | A7 | E7',
    plain: 'A | D | A | E',
    keys: '[G3 C#4 E4]:4 | [F#3 C4 D4]:4 | [G3 C#4 E4]:4 | [G#3 D4 E4]:4',
    bass: 'A1:4 | D2:4 | A1:4 | E2:4',
    voice: 'C5:1 C#5:1 E5:2 | F5:1 F#5:1 A5:2 | C5:2 A4:2 | G5:1 E5:3',
  },
  'a tune with its own minor seventh over a major chord': {
    key: 'G major',
    chords: 'G | C | G | D',
    keys: '[G3 B3 D4]:4 | [G3 C4 E4]:4 | [G3 B3 D4]:4 | [F#3 A3 D4]:4',
    bass: 'G2:4 | C2:4 | G2:4 | D2:4',
    voice: 'D5:1 F5:1 D5:2 | E5:2 C5:2 | Bb4:1 B4:1 D5:2 | A4:4',
  },
  'a tune with the minor seventh of its home chord, and no other note outside': {
    key: 'G major',
    chords: 'G | C | G | D',
    keys: '[G3 B3 D4]:4 | [G3 C4 E4]:4 | [G3 B3 D4]:4 | [F#3 A3 D4]:4',
    bass: 'G2:4 | C2:4 | G2:4 | D2:4',
    voice: 'D5:1 F5:1 D5:2 | E5:2 C5:2 | B4:4 | A4:4',
  },
  'a tune of five notes in minor over chords in major': {
    key: 'A major',
    chords: 'A | D | A | E',
    keys: '[A3 E4]:4 | [A3 D4]:4 | [A3 E4]:4 | [B3 E4]:4',
    bass: 'A2:4 | D2:4 | A2:4 | E2:4',
    voice: 'C5:1 D5:1 E5:2 | G5:1 E5:1 D5:2 | C5:1 A4:1 C5:2 | E5:4',
  },
  'a bass that walks as high as a tenor': {
    key: 'F major',
    chords: 'F7 | F7 | Bb7 | F7',
    plain: 'F | F | Bb | F',
    keys: '[A3 Eb4 G4]:4 | [A3 Eb4 G4]:4 | [Ab3 D4 G4]:4 | [A3 Eb4 G4]:4',
    bass: 'F3:1 G3:1 A3:1 C4:1 | D4:1 C4:1 A3:1 F3:1 | Bb2:1 C3:1 D3:1 F3:1 | F3:1 D3:1 C3:1 F2:1',
    voice: 'C5:4 | A4:4 | F5:4 | C5:4',
  },
  'a left hand that rolls through a seventh chord': {
    key: 'C major',
    chords: 'C7 | C7 | F7 | C7',
    plain: 'C | C | F | C',
    keys: '[E4 Bb4 C5]:4 | [E4 Bb4 C5]:4 | [Eb4 A4 C5]:4 | [E4 Bb4 C5]:4',
    bass: 'C3:0.5 E3 G3 A3 Bb3 A3 G3 E3 | C3:0.5 E3 G3 A3 Bb3 A3 G3 E3 | F3:0.5 A3 C4 D4 Eb4 D4 C4 A3 | C3:0.5 E3 G3 A3 Bb3 A3 G3 E3',
    voice: 'G5:2 E5:2 | C5:4 | C5:2 Eb5:2 | C5:4',
  },
  'a diminished chord between two others': {
    key: 'C major',
    chords: 'F | F#dim7 | C/G | G7',
    plain: 'F | F#dim | C | G',
    keys: '[F3 A3 C4]:4 | [F#3 A3 C4 Eb4]:4 | [G3 C4 E4]:4 | [G3 B3 F4]:4',
    bass: 'F2:4 | F#2:4 | G2:4 | G2:4',
    voice: 'A4:4 | A4:4 | G4:4 | B4:4',
  },
}

/** What a document says of its harmony. */
interface Written {
  readonly key?: string
  readonly chords?: string
}

/** A piece in which that is played, with so much of it written as `has`. */
const pieceOf = ({ keys, bass, voice }: Turn, has: Written): JsonObject => ({
  tempo: 100,
  parts: {
    keys: { sound: 'tine-piano' },
    bass: { sound: 'string-bass' },
    voice: { sound: 'flute' },
  },
  ...(has.key !== undefined && { key: has.key }),
  sections: {
    A: {
      ...{ bars: 4, play: { keys, bass, voice } },
      ...(has.chords !== undefined && { chords: has.chords }),
    },
  },
})

describe.each(Object.entries(TURNS))('%s', (_, turn) => {
  const { key, chords, plain } = turn
  const ways: [string, Written][] = [
    ['with its chords and its key', { key, chords }],
    ['with its chords', { chords }],
    ['with its key', { key }],
    ['with neither', {}],
  ]
  if (plain !== undefined) ways.push(['with plain names for its chords', { key, chords: plain }])
  it.each(ways)('is right %s', async (_way, has) => {
    const { problems } = await toldOf(pieceOf(turn, has))
    expect(problems.map(({ said }) => said)).toEqual([])
  })
})

describe('what is only like one of them is told of', () => {
  /** Each is a turn with some lines that are others, and what is told of it. */
  type Like = readonly [what: string, turn: string, lines: Partial<Turn>, told: string]
  const LIKE: readonly Like[] = [
    [
      'a tone a half step over the root of a minor chord',
      'a flat ninth that leads home in minor',
      {
        chords: 'Cm | Gm | Cm | Cm',
        keys: '[Eb4 G4 C5]:4 | [G4 Bb4 D5]:4 | [Eb4 G4 C5]:4 | [Eb4 G4 C5]:4',
        voice: 'G5:4 | Ab5:4 | C6:4 | G5:4',
      },
      'clash voice',
    ],
    [
      'a flat ninth of a tune, in a key that has none, beside a hand without it',
      'a flat ninth that one hand plays with its chord, in major',
      {
        chords: 'C | G7 | C | C',
        keys: '[E3 G3 C4]:4 | [F3 B3 D4]:4 | [E3 G3 C4]:4 | [E3 G3 C4]:4',
        voice: 'G4:4 | Ab4:4 | E4:4 | G4:4',
      },
      'clash voice',
    ],
    [
      'both thirds in one hand, with no seventh',
      'a sharp ninth over the third of a seventh chord',
      {
        chords: 'Em | C | Em | Em',
        keys: '[G3 B3 E4]:4 | [G3 C4 E4]:4 | [G#3 B3 G4]:4 | [G3 B3 E4]:4',
        bass: 'E2:4 | C2:4 | E2:4 | E2:4',
      },
      'tone_outside keys',
    ],
    [
      'the third of a seventh chord with another root than the one that is written',
      'a flat ninth that one hand plays with its chord, in major',
      {
        chords: 'C | C | F | C',
        keys: '[E3 G3 C4]:4 | [C4 D4 F#4]:4 | [F3 A3 C4]:4 | [E3 G3 C4]:4',
        bass: 'C2:4 | D2:4 | F2:4 | C2:4',
        voice: 'G4:4 | A4:4 | A4:4 | G4:4',
      },
      'tone_outside keys',
    ],
    [
      'one half step down under a chord, and back',
      'a bass that goes down by half steps under one chord',
      { chords: 'Am | Am | Am | Am', bass: 'A2:4 | G#2:4 | A2:4 | A2:4' },
      'clash bass',
    ],
    [
      'two of them down under a chord that is written, and a leap',
      'a bass that goes down by half steps under one chord',
      { chords: 'Am | Am | Am | Am', bass: 'A2:4 | G#2:4 | G2:4 | E2:4' },
      'clash bass',
    ],
    [
      'a bass that stays on one of them for six beats',
      'a bass that goes down by half steps under one chord',
      { chords: 'Am | Am | Am | Am', bass: 'A2:2 G#2:2~ | G#2:4 | G2:4 | F#2:4' },
      'clash bass',
    ],
    [
      'a fourth that is held over for three beats',
      'a fourth that is held over the change and falls',
      { voice: 'F5:4~ | F5:3 E5:1 | D5:4 | C5:4' },
      'clash voice',
    ],
    [
      'a fourth that is held over and leaps',
      'a fourth that is held over the change and falls',
      { voice: 'F5:4~ | F5:2 C5:2 | D5:4 | C5:4' },
      'clash voice',
    ],
    [
      'a fourth that is struck with its chord and rises',
      'a fourth that is held over the change and falls',
      { voice: 'C5:4 | F5:2 G5:2 | D5:4 | C5:4' },
      'clash voice',
    ],
    [
      'a fourth that is struck a little before its chord and rises',
      'a fourth that is held over the change and falls',
      { voice: 'C5:3.95 F5:0.05~ | F5:2 G5:2 | D5:4 | C5:4' },
      'clash voice',
    ],
    [
      'a bass that comes to the next chord two beats early',
      'a bass that comes to the next chord a beat early',
      { bass: 'C2:2 F2:2 | F2:2 G2:2 | G2:2 C2:2 | C2:4' },
      'clash bass',
    ],
    [
      'a tune that comes to that note over the last chord alone',
      'a tune that stays on one note over four chords',
      { voice: 'G4:4 | A4:4 | A4:4 | C5:4' },
      'clash voice',
    ],
    [
      'a minor seventh of a tune over a chord that is written with the major one',
      'a tune with its own minor seventh over a major chord',
      { chords: 'Gmaj7 | C | Gmaj7 | D', voice: 'D5:1 F5:1 D5:2 | E5:2 C5:2 | B4:4 | A4:4' },
      'tone_outside voice',
    ],
    [
      'one note of a minor row alone, in a tune in major',
      'a tune of five notes in minor over chords in major',
      { voice: 'C5:2 E5:2 | F#5:2 D5:2 | C#5:4 | B4:4' },
      'tone_outside voice',
    ],
    [
      'two notes that the key lacks, of which no blues has the one',
      'a tune of five notes in minor over chords in major',
      { voice: 'C5:2 E5:2 | F5:0.5 E5:3.5 | A4:4 | B4:4' },
      'tone_outside voice',
    ],
    [
      'the minor seventh of a chord in a part that has no third',
      'a blues',
      {
        chords: 'F | Bb | F | C',
        keys: '[A3 C4]:4 | [Bb3 D4]:4 | [A3 C4]:4 | [C4 E4]:4',
        bass: 'F2:4 | Bb1:4 | F2:4 | C2:4',
        voice: '[Eb4 F4]:4 | [D4 F4]:4 | [F4 A4]:4 | [E4 G4]:4',
      },
      'tone_outside voice',
    ],
  ]

  it.each(LIKE)('%s', async (_what, like, lines, told) => {
    const turn = { ...TURNS[like], ...lines }
    expect(codes(await toldOf(pieceOf(turn, turn)))).toEqual([told])
  })

  it('the five notes of a minor row in a recording, which nobody chose for these chords', async () => {
    const turn = TURNS['a tune of five notes in minor over chords in major']
    const start = [
      ...lineFrom(0, [72, 1], [74, 1], [76, 2]),
      ...lineFrom(4, [79, 1], [76, 1], [74, 2]),
    ]
    const voice = [...start, ...lineFrom(8, [72, 1], [69, 1], [72, 2], [76, 4])]
    const told = await toldOf({ ...pieceOf(turn, turn), tempo: 120 }, { voice })
    expect(codes(told)).toEqual(['tone_outside voice'])
  })

  /** The same where the key alone is written, and the chords are read of what is played. */
  const READ: readonly Like[] = [
    [
      'one half step down and back',
      'a bass that goes down by half steps under one chord',
      { bass: 'A2:4 | G#2:4 | A2:4 | A2:4' },
      'clash bass',
    ],
    [
      'a wrong note of a bass for all of a bar, a half step under the next one',
      'a bass that is held over the change and falls',
      {
        key: 'F major',
        keys: '[F3 A3 C4]:4 | [E3 A3 C4]:4 | [F3 A3 C4]:4 | [F3 A3 C4]:4',
        bass: 'F2:4 | A2:4 | E2:4 | F2:4',
        voice: 'C5:4 | C5:4 | A4:4 | A4:4',
      },
      'clash bass',
    ],
  ]
  it.each(READ)('%s, where no chord is written', async (_what, like, lines, told) => {
    const turn = { ...TURNS[like], ...lines }
    expect(codes(await toldOf(pieceOf(turn, { key: turn.key })))).toEqual([told])
  })
})
