// Where the harmony of a section becomes another: what its chords say, and what
// the notes of a part say by themselves where it has none.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type Turn, turnsIn } from '../piece/harmony'
import { perform } from '../piece/perform'
import { Timeline } from '../piece/timeline'
import { pieceOf, STRICT } from './piece-support'

/** The harmonies of each section of a piece in which `keys` plays. */
async function turnsOf(sections: JsonObject, form = 'A'): Promise<Turn[][]> {
  const parts = { keys: { sound: 'felt-piano', feel: STRICT } }
  const piece = await pieceOf({ parts, sections, form })
  const timeline = new Timeline(piece.form, piece.loop)
  const [{ notes }] = perform(piece, timeline)
  return timeline.places.map((place) => turnsIn(place, notes))
}

const tonesOf = (turns: readonly Turn[]): number[][] =>
  turns.map(({ tones }) => [...tones].sort((a, b) => a - b))

describe('a section with chords', () => {
  it('turns at each of them, whose tones are all of its own and its bass', async () => {
    const play = { keys: 'C2:4 | C2:4' }
    const [turns] = await turnsOf({ A: { bars: 2, chords: '| C | C/D Fm |', play } })
    expect(turns.map(({ beat, symbol }) => [beat, symbol])).toEqual([
      [0, 'C'],
      [4, 'C/D'],
      [6, 'Fm'],
    ])
    expect(tonesOf(turns)).toEqual([
      [0, 4, 7],
      [0, 2, 4, 7],
      [0, 5, 8],
    ])
  })

  it('has no tones where it has no chord', async () => {
    const [turns] = await turnsOf({
      A: { bars: 2, chords: '| C | N.C. |', play: { keys: 'C2:4 | r' } },
    })
    expect(turns[1]).toEqual({ beat: 4, tones: new Set(), symbol: undefined })
  })
})

describe('a section without', () => {
  it.each<[string, string | string[], number[]]>([
    ['another chord over the same bass', '[C3 E3 G3]:4 | [C3 F3 A3]:4', [0, 4]],
    ['the same chord over another bass', '[C3 E3 G3]:4 | [E3 G3 C4]:4', [0, 4]],
    ['the same chord an octave higher', '[C3 E3 G3]:4 | [C4 E4 G4]:4', [0]],
    ['a new low tone under two that stay', '[C3 E3 G3]:2 [A2 C3 E3]:2', [0, 2]],
    ['a chord turned over inside a bar', '[E3 G3 C4]:2 [C3 E3 G3]:2', [0]],
    [
      'a tune of single notes, which is told on a bar line alone',
      'G4:1 E4:1 D4:1 F4:1 | E4:1 C4:1 B3:1 D4:1',
      [0, 4],
    ],
    ['one low tone before a bar line', 'C3:1 E3:1 G3:1 B2:1 | A2:1 C3:1 E3:1 A3:1', [0, 4]],
    ['a bass that comes before its chord', 'C3:1 E3:1 A3:1 G2:1 | B2:1 D3:1 G3:1 D3:1', [0, 4]],
    [
      'a tune far over the chord it began with',
      'C2:0.5 G2:0.5 E3:0.5 C5:0.5 D4:0.5 F4:0.5 A4:0.5 C5:0.5',
      [0],
    ],
    [
      'chords in a row that have two tones in common',
      '[C3 E4 G4]:1 [G2 D4 G4]:1 [A2 C4 E4]:1 [E2 B3 G4]:1',
      [0, 1, 2, 3],
    ],
    ['chords in a row under a tune', ['[C3 E3 G3]:2 [E3 G3 B3]:2', 'G4:1 A4:1 G4:1 E4:1'], [0, 2]],
    [
      'chords in a row with a step of the bass between them',
      ['[C4 E4]:1 [C4 E4]:1 [B3 D4]:2', 'C3:0.5 B2:0.5 A2:1 G2:2'],
      [0, 1, 2],
    ],
    ['bare fifths in a row', '[C2 G2]:2 [Eb2 Bb2]:2', [0, 2]],
    ['a chord in a row that goes far up', '[A2 C4 E4]:2 [D3 A3 D4 F4]:2', [0, 2]],
    [
      'a chord that is turned over in a row',
      '[C4 E4 G4]:1 [G3 C4 E4]:1 [E3 G3 C4]:1 [C3 E3 G3]:1',
      [0],
    ],
    ['chords over a bass that is held', ['D2:4', '[F3 A3 D4]:2 [E3 A3 C#4]:2'], [0, 2]],
    [
      'chords over a bass that is struck again',
      ['D2:1 D2:1 D2:1 D2:1', '[F3 A3 D4]:2 [E3 A3 C#4]:2'],
      [0, 2],
    ],
    [
      'chords over a bass that is let go, which would be lost',
      ['D2:1 r:3', '[F3 A3 D4]:2 [E3 A3 C#4]:2'],
      [0],
    ],
    [
      'the rest of a chord over its bass, as in a waltz',
      ['G2:1 [F3 B3 D4]:1 [F3 B3 D4]:2', '[B4 D5]:2 [C5 E5]:2'],
      [0],
    ],
    [
      'a tune in chords over a broken one',
      [
        'C2:0.5 G2:0.5 E3:0.5 G3:0.5 C4:0.5 G3:0.5 E3:0.5 G3:0.5',
        '[E4 G4 C5]:1 [D4 F4 B4]:1 [E4 G4 C5]:2',
      ],
      [0],
    ],
    [
      'a tune over a broken chord',
      ['C3:0.5 G3:0.5 E3:0.5 G3:0.5 C3:2', 'C5:0.5 D5:0.5 F5:0.5 A5:0.5 G5:2'],
      [0],
    ],
    [
      'a new bass that the tune has gone through before',
      ['C3:0.5 E3:0.5 G3:0.5 E3:0.5 A2:0.5 C3:0.5 E3:0.5 C3:0.5', 'G4:1 A4:1 C5:2'],
      [0, 2],
    ],
    [
      'the fifth under a bass, as in a stride',
      ['G2:1 [F3 G3 B3]:1 D2:1 [F3 G3 B3]:1', 'D5:4'],
      [0],
    ],
    [
      'one tone of a chord that moves by a half step on a bar line',
      '[F2 C3 A3]:4 | [F2 C3 Ab3]:4',
      [0, 4],
    ],
    [
      'chords over a bass that is struck again and held',
      ['D2:1 D2:3', '[F3 A3 D4]:2 [E3 A3 C#4]:2'],
      [0, 2],
    ],
    [
      'chords struck twice over a bass that is held',
      ['D2:4', '[F3 A3 D4]:1 [F3 A3 D4]:1 [E3 A3 C#4]:2'],
      [0, 2],
    ],
    [
      'chords over a bass that is let go as the next is struck',
      ['D2:2.1 r:1.9', '[F3 A3 D4]:2 [E3 A3 C#4]:2'],
      [0],
    ],
    [
      'chords over a bass that is let go while another key is held',
      ['D2:1 r:3', '[F3 A3 D4]:4', 'r:2 [E3 G3 C#4]:2'],
      [0],
    ],
    ['a chord over a held bass that settles', ['C2:4', '[C4 F4 G4]:2 [C4 E4 G4]:2'], [0, 2]],
    [
      'a chord that is struck again and again under a tune',
      ['[C3 E3 G3]:1 [C3 E3 G3]:1 [C3 E3 G3]:2', 'E5:1 F5:1 G5:2'],
      [0],
    ],
    [
      'the rest of a chord and half as much again over a bass that is let go',
      '[A2 C4 E4]:1 [E3 A3 C4]:1 [E3 B3 C4 D4]:2',
      [0],
    ],
    [
      'the rest of a chord over its bass in octaves',
      ['[G2 G3]:1 [F3 B3 D4]:1 [F3 B3 D4]:2', 'D5:4'],
      [0],
    ],
    [
      'a chord with its bass under the one before it, which stood alone',
      '[A2 A3 C4 E4]:2 [F2 A3 C4 F4]:2',
      [0, 2],
    ],
    ['two chords over a bass that is let go, as in a waltz', 'C2:1 [C3 E3 G3]:1 [D3 F3 A3]:2', [0]],
    [
      'a tune in sixths over a broken chord',
      ['C3:0.5 G3:0.5 E3:0.5 G3:0.5 C3:0.5 G3:0.5 E3:0.5 G3:0.5', '[E4 C5]:1 [F4 D5]:1 [G4 E5]:2'],
      [0],
    ],
    [
      'broken chords whose bass goes up and down',
      'C3:0.5 E3:0.5 G3:0.5 C4:0.5 D3:0.5 F#3:0.5 A3:0.5 D4:0.5',
      [0, 2],
    ],
    [
      'broken chords far over middle C',
      'C5:0.5 E5:0.5 G5:0.5 E5:0.5 B4:0.5 D5:0.5 G5:0.5 D5:0.5',
      [0, 2],
    ],
    ['a chord struck at once over a broken one', 'C2:0.5 E2:0.5 G2:1 [Ab2 C3 Eb3]:2', [0, 2]],
    [
      'the third of a broken chord under its bass',
      'C3:0.5 E3:0.5 G3:0.5 E3:0.5 E2:0.5 G3:0.5 C3:0.5 G3:0.5',
      [0],
    ],
    [
      'a broken chord that goes on over a bar line',
      'C2:0.5 G2:0.5 C3:0.5 E3:0.5 G3:0.5 C4:0.5 E4:0.5 G4:0.5 | C5:0.5 G4:0.5 E4:0.5 C4:0.5 G3:0.5 E3:0.5 C3:0.5 G2:0.5',
      [0],
    ],
    [
      'the last key of a broken chord, which is struck before the next one',
      'Bb2:0.5 D3:0.5 F3:0.5 D3:0.5 Eb3:0.5 G3:0.5 Bb3:0.5 G3:0.5',
      [0, 2],
    ],
    [
      'the same under a tune',
      [
        'Bb2:0.5 D3:0.5 F3:0.5 D3:0.5 Eb3:0.5 G3:0.5 Bb3:0.5 G3:0.5',
        'F5:0.5 D5:0.5 F5:0.5 C5:0.5 Bb4:2',
      ],
      [0, 2],
    ],
    [
      'broken chords in threes across the beat',
      'C3:0.5 E3:0.5 G3:0.5 D3:0.5 F3:0.5 A3:0.5 D3:1',
      [0, 1.5],
    ],
    ['the rest of a chord over a bass that is held', ['C3:4', 'r:1 [E4 G4 C5]:3'], [0]],
    [
      'a chord in passing over a bass that goes to and fro',
      ['D2:1.5 A2:0.5 D3:1 A2:1', '[F4 A4]:0.5 r:0.5 [F4 A4]:0.5 r:0.5 [F4 A4]:1 [E4 G4]:1'],
      [0],
    ],
    [
      'the third of a broken chord that comes last, under a tune',
      ['C3:0.5 G3:0.5 E3:0.5 G3:0.5 C3:2', 'C5:0.5 D5:0.5 E5:1 C5:2'],
      [0],
    ],
    [
      'the rest of a chord over its bass after two tones of a tune',
      ['G2:1 [F3 B3 D4]:1 [F3 B3 D4]:2', 'D5:0.5 E5:0.5 D5:3'],
      [0],
    ],
    ['a run in thirds', '[C4 E4]:0.5 [D4 F4]:0.5 [E4 G4]:0.5 [F4 A4]:0.5 [G4 B4]:2', [0]],
    ['a run up', 'C3:0.5 D3:0.5 E3:0.5 F3:0.5 G3:0.5 A3:0.5 B3:0.5 C4:0.5', [0]],
    ['a run down', 'C4:0.5 B3:0.5 A3:0.5 G3:0.5 F3:0.5 E3:0.5 D3:0.5 C3:0.5', [0]],
  ])('%s', async (_, keys, beats) => {
    const bars = [keys].flat()[0].split('|').length
    const [turns] = await turnsOf({ A: { bars, play: { keys } } })
    expect(turns.map(({ beat }) => beat)).toEqual(beats)
  })

  it('turns on each of the two beats of six eighths, also over a tone that was there', async () => {
    const play = { keys: 'F2:0.5 C3:0.5 A3:0.5 C3:0.5 E3:0.5 G3:0.5' }
    const [turns] = await turnsOf({ A: { bars: 1, meter: '6/8', play } })
    expect(turns.map(({ beat }) => beat)).toEqual([0, 1.5])
  })

  it('counts from the bar line of its own section', async () => {
    // A new bass on the third quarter note that was a tone of the chord before.
    const broken = 'F2:0.5 C3:0.5 A3:0.5 A2:0.5 C3:0.5 E3:0.5 G3:0.5'
    const sections = {
      A: { bars: 2, meter: '7/8', play: { keys: `F2:3.5 | ${broken}` } },
      B: { bars: 1, meter: '7/8', play: { keys: 'F2:3.5' } },
      C: { bars: 1, meter: '4/4', play: { keys: `${broken} r:0.5` } },
    }
    const [[, ...inSecond], , inThird] = await turnsOf(sections, 'A B C')
    expect(inSecond.map(({ beat }) => beat)).toEqual([3.5, 5.5])
    expect(inThird.map(({ beat }) => beat)).toEqual([10.5, 12.5])
  })

  it('has the lowest that is struck in it for its bass, as a chord that is written has its own', async () => {
    const play = { keys: 'E3:1 G3:1 C4:1 E3:1 | E3:1 C3:1 A2:1 A3:1' }
    const [heard] = await turnsOf({ A: { bars: 2, play } })
    expect(heard.map(({ bass }) => bass)).toEqual([4, 9])
    const [written] = await turnsOf({ A: { bars: 2, chords: '| C/E | F |', play } })
    expect(written.map(({ bass }) => bass)).toEqual([4, 5])
  })

  it('has the tones that are struck from there on', async () => {
    const play = { keys: 'C3:1 E3:1 G3:1 C4:1 | A2:1 C3:1 E3:1 A3:1' }
    const [turns] = await turnsOf({ A: { bars: 2, play } })
    expect(tonesOf(turns)).toEqual([
      [0, 4, 7],
      [0, 4, 9],
    ])
  })

  it.each<[string, string, number[]]>([
    [
      'all that is struck under middle C, also the fifth of five',
      'F2:0.5 C3:0.5 E3:0.5 G3:0.5 A3:2',
      [0, 4, 5, 7, 9],
    ],
    [
      'but the four lowest where that says less, whatever a tune passes through over them',
      'C2:1 E4:0.5 G4:0.5 B4:0.5 [D5 F5]:1.5',
      [0, 4, 7, 11],
    ],
  ])('has %s', async (_, keys, tones) => {
    const [turns] = await turnsOf({ A: { bars: 1, play: { keys } } })
    expect(tonesOf(turns)).toEqual([tones])
  })

  it('goes by what is struck in it, and not before it or after', async () => {
    const sections = {
      A: { bars: 1, play: { keys: '[C3 E3 G3]:4' } },
      B: { bars: 1, play: { keys: '[F3 A3 C4]:4' } },
    }
    const turns = await turnsOf(sections, 'A B A')
    expect(turns.map((each) => each.map(({ beat }) => beat))).toEqual([[0], [4], [8]])
  })

  it('has no harmony where nothing is struck', async () => {
    const [turns] = await turnsOf({
      A: { bars: 2, play: { keys: 'r | [C3 E3 G3]:4' } },
    })
    expect(turns.map(({ beat }) => beat)).toEqual([4])
  })
})

describe('a tone between two keys', () => {
  it('is that of the nearest', () => {
    const [section] = [{ chords: [], beatsPerBar: 4 }]
    const place = { section, beat: 0, beats: 8 } as unknown as Parameters<typeof turnsIn>[0]
    const chord = (beat: number, off: number) =>
      [48, 52, 55].map((note) => ({ beat, note: note + off, atSec: beat, durSec: 4 }))
    const turns = turnsIn(place, [...chord(0, 0.2), ...chord(4, -0.3)])
    expect(turns.map(({ beat, tones }) => [beat, [...tones]])).toEqual([[0, [0, 4, 7]]])
  })
})
