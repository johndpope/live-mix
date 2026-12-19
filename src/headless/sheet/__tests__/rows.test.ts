import { describe, expect, test } from 'vitest'

import { anyPiece, bowed, pieceOf } from '../../__tests__/piece-support'
import { readKey, readNotes, readSteps } from '../../music'
import { perform } from '../../piece/perform'
import { Timeline } from '../../piece/timeline'
import { rowsOf } from '../rows'
import { type SheetNote, type SheetPart, type SheetSection, type SheetStroke } from '../types'
import { writtenIn } from '../written'
import { note, part, section } from './support'

/** A note that was read off a recording. */
const read = (beat: number, beats: number, pitch: number, more: Partial<SheetNote> = {}) =>
  note(beat, beats, pitch, { from: { is: 'read', place: beat }, ...more })

const stroke = (beat: number, drum: string, more: Partial<SheetStroke> = {}): SheetStroke => ({
  ...{ beat, beats: 0.25, atSec: beat / 2, durSec: 0.1, drum, key: 36, strength: 0.72, sure: 1 },
  from: { is: 'written', key: 36, beat },
  ...more,
})

const rows = (its: Partial<SheetPart>, where: Partial<SheetSection> = {}): string[] =>
  rowsOf(part(its), section(where)).map(({ what, row }) => (what === '' ? row : `${what}: ${row}`))

describe('the notes of a part', () => {
  test('stand one after another, and what is struck together in brackets', () => {
    const notes = [note(0, 1, 64), note(1, 0.5, 67), note(1.5, 0.5, 69), note(5, 3, 74)]
    const chord = [note(2, 2, 67), note(2, 2, 60), note(2, 2, 64)]
    expect(rows({ notes: [...notes, ...chord] })).toEqual([
      'E4:1 G4:0.5 A4:0.5 [C4 E4 G4]:2 | r:1 D5:3',
    ])
  })

  test('are tied where they go on over a bar line', () => {
    expect(rows({ notes: [note(2, 3, 60), note(5, 3, 62)] })).toEqual(['r:2 C4:2~ | C4:1 D4:3'])
  })

  test('are written once where they last for whole bars', () => {
    expect(rows({ notes: [note(0, 8, 60), note(8, 8, 62)] }, { bars: 4, beats: 16 })).toEqual([
      'C4:8 | D4:8',
    ])
  })

  test('that go on for whole bars after the one they begin in are written once there as well', () => {
    expect(rows({ notes: [note(3, 9, 60), note(12, 4, 62)] }, { bars: 4, beats: 16 })).toEqual([
      'r:3 C4:1~ | C4:8 | D4:4',
    ])
  })

  test('are written once where the same bars come again', () => {
    const notes = [0, 8].flatMap((from) => [
      note(from, 4, 60),
      note(from + 4, 2, 64),
      note(from + 6, 2, 65),
    ])
    expect(rows({ notes }, { bars: 4, beats: 16 })).toEqual(['C4:4 | E4:2 F4:2'])
  })

  test('are two rows where one goes on under others, the higher first', () => {
    const notes = [note(0, 4, 48), note(0, 2, 64), note(2, 2, 65), note(4, 4, 48), note(4, 4, 67)]
    expect(rows({ notes })).toEqual(['E4:2 F4:2 | [C3 G4]:4', 'C3:4 | r:4'])
  })

  test('have no rest where one is only let go before the next, and one where it is short', () => {
    expect(rows({ notes: [note(0, 0.9, 60), note(1, 0.5, 62), note(2, 2, 64)] })).toEqual([
      'C4:1 D4:0.5 r:0.5 E4:2 | r:4',
    ])
    // Bowed notes run into each other.
    expect(rows({ notes: [note(0, 2.1, 60), note(2, 2.1, 62), note(4, 4, 64)] })).toEqual([
      'C4:2 D4:2 | E4:4',
    ])
  })

  test('have a rest that is written, however long the note before it is', () => {
    expect(rows({ notes: [note(0, 3.5, 60), note(4, 1.75, 62), note(6, 2, 64)] })).toEqual([
      'C4:3.5 r:0.5 | D4:1.75 r:0.25 E4:2',
    ])
    // A loose hand plays a note late, and all of it. Of a chord that is rolled the notes end together.
    const late = note(0.06, 3.5, 60, { from: { is: 'written', key: 60, beat: 0 } })
    expect(rows({ notes: [late, note(4, 4, 62)] })).toEqual(['C4:3.5 r:0.5 | D4:4'])
    const rolled = note(0.06, 3.44, 64, { from: { is: 'written', key: 64, beat: 0 } })
    expect(rows({ notes: [note(0, 3.5, 60), rolled, note(4, 4, 62)] })).toEqual([
      '[C4 E4]:3.5 r:0.5 | D4:4',
    ])
    // One that is shorter than a sixteenth is none, and stands for a note that is let go early.
    expect(rows({ notes: [note(0, 1.5, 60), note(1.625, 6.375, 62)] })).toEqual([
      'C4:1.625 D4:2.375~ | D4:4',
    ])
    expect(rows({ notes: [note(0, 0.125, 60), note(0.125, 3.375, 62), note(4, 4, 64)] })).toEqual([
      'C4:0.125 D4:3.375 r:0.5 | E4:4',
    ])
    // Let go at nine tenths of its time it has none, and nobody can tell where one that was read ends.
    expect(rows({ notes: [note(0, 3.6, 60), note(4, 4, 62)] })).toEqual(['C4:4 | D4:4'])
    expect(rows({ notes: [read(0, 3.5, 60), read(4, 4, 62)] })).toEqual(['C4:4 | D4:4'])
  })

  test('have a rest where nothing sounds for more than a beat, whatever they were read as', () => {
    const where = { bars: 3, beats: 12 }
    expect(rows({ notes: [read(0, 10.5, 60)] }, where)).toEqual(['C4:4~ | C4:4~ | C4:2.5 r:1.5'])
    expect(rows({ notes: [read(0, 11.1, 60)] }, where)).toEqual(['C4:12'])
  })

  test('are thirds of a beat where they are', () => {
    const notes = [0, 1, 2].map((i) => note(i / 3, 1 / 3, 60 + 2 * i))
    expect(rows({ notes: [...notes, note(1, 2 / 3, 65), note(5 / 3, 19 / 3, 67)] })).toEqual([
      'C4:1/3 D4:1/3 E4:1/3 F4:2/3 G4:7/3~ | G4:4',
    ])
  })

  test('stand where they were written, and not where a hand moved them', () => {
    const late = note(2.03, 1.9, 62, { from: { is: 'written', key: 62, beat: 2 } })
    expect(rows({ notes: [note(0, 2, 60), late, note(4, 4, 64)] })).toEqual(['C4:2 D4:2 | E4:4'])
  })

  test('stand on the step they are written a hair beside, as one writes who plays loosely', () => {
    let at = 0
    const row = [
      [1.52, 64],
      [0.51, 64],
      [0.99, 69],
      [1.05, 71],
      [2.43, 72],
      [1.5, 71],
    ].map(([beats, pitch]) => {
      const its = note(at, beats, pitch)
      at += beats
      return its
    })
    expect(rows({ notes: row })).toEqual(['E4:1.5 E4:0.5 A4:1 B4:1 | C5:2.5 B4:1.5'])
    // One that is a hair before a section is of that section.
    const sections = [{}, { name: 'B', bar: 3, beat: 8 }]
    const early = [note(0, 7.95, 60), note(7.95, 4, 62)]
    expect(sections.map((where) => rows({ notes: early }, where))).toEqual([
      ['C4:8'],
      ['D4:4 | r:4'],
    ])
    // Thirty-seconds are steps of their own.
    const fast = [0, 1, 2, 3].map((i) => note(i / 8, 1 / 8, 60 + i))
    expect(rows({ notes: [...fast, note(0.5, 7.5, 67)] })).toEqual([
      'C4:0.125 C#4:0.125 D4:0.125 D#4:0.125 G4:3.5~ | G4:4',
    ])
  })

  test('are called as the key has them', () => {
    const key = readKey('F minor')
    expect(rows({ notes: [note(0, 8, 68)] }, { key })).toEqual(['Ab4:8'])
    expect(rows({ notes: [note(0, 8, 68)] })).toEqual(['G#4:8'])
    // Without a key of the piece it is the one that was read.
    const reading = { ...({ kind: 'line', sure: 1, cents: 0, moved: [0], back: false } as const) }
    const notes = [read(0, 8, 68)]
    expect(rows({ notes, reading: { ...reading, key: { root: 5, mode: 'minor' } } })).toEqual([
      'Ab4:8',
    ])
  })

  test('that were read stand on the step they count in, and say which is not sure', () => {
    const notes = [read(0.02, 0.97, 60), read(1.03, 0.9, 62, { sure: 0.4 }), read(2.01, 5.9, 64)]
    expect(rows({ notes })).toEqual(['C4:1 D4?:1 E4:2~ | E4:4'])
  })

  test('are one where the same one falls on a step twice', () => {
    // A bow that is turned: the step is a beat, and it turns on no part of one.
    const turned = [read(0.02, 0.38, 60), read(0.4, 1.5, 60), read(2, 2, 62), read(4, 4, 64)]
    expect(rows({ notes: turned })).toEqual(['C4:2 D4:2 | E4:4'])
  })

  test('are the longer one of two that follow each other between two steps', () => {
    const slid = [read(0.02, 0.38, 60), read(0.4, 1.5, 62), read(2, 2, 62), read(4, 4, 64)]
    expect(rows({ notes: slid })).toEqual(['D4:2 D4:2 | E4:4'])
    // Two that sound at once are both there.
    const both = [read(0.02, 1.9, 60), read(0.05, 1.9, 64), read(2, 2, 62), read(4, 4, 64)]
    expect(rows({ notes: both })).toEqual(['[C4 E4]:2 D4:2 | E4:4'])
  })

  test('are named without what all of them are off, and with what one is', () => {
    const high = { ...({ kind: 'line', sure: 1, key: null, moved: [0], back: false } as const) }
    const notes = [read(0, 4, 60.2), read(4, 2, 62.2), read(6, 2, 64.65)]
    expect(rows({ notes, reading: { ...high, cents: 20 } })).toEqual(['C4:4 | D4:2 E4+45:2'])
    const low = [read(0, 4, 60), read(4, 2, 62), read(6, 2, 63.6)]
    expect(rows({ notes: low, reading: { ...high, cents: 0 } })).toEqual(['C4:4 | D4:2 E4-40:2'])
  })

  test('are named without what an instrument is off, which nothing says', () => {
    expect(rows({ notes: [note(0, 4, 59.7), note(4, 4, 63.7)] })).toEqual(['C4:4 | E4:4'])
  })

  test('that came before a section and go on in it stand there as well', () => {
    const notes = [note(0, 16, 38)]
    const second = { bar: 3, beat: 8 }
    expect(rows({ notes })).toEqual(['D2:8'])
    expect(rows({ notes }, second)).toEqual(['D2:8'])
    // What only rings on a little is not told again.
    expect(rows({ notes: [note(0, 8.3, 38)] }, second)).toEqual([])
  })

  test('that go on from before are not taken for ones that are struck again later', () => {
    const [before, again] = [note(-2, 4, 60), note(4, 2, 60)]
    expect(rows({ notes: [before, again] })).toEqual(['C4:2 r:2 | C4:2 r:2'])
    expect(rows({ notes: [{ ...before, ...{ beat: 0, beats: 2 } }, again] })).toEqual(['C4:2 r:2'])
  })

  test('that lead into the first section have a bar of their own', () => {
    const notes = [note(-1, 1, 57), note(0, 8, 62)]
    expect(rowsOf(part({ notes }), section(), 1).map(({ row }) => row)).toEqual(['A3:1 | D4:8'])
  })

  test('are read by a piece as what they are, whatever is played', async () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const piece = await pieceOf(anyPiece(seed), bowed())
      const timeline = new Timeline(piece.form, false)
      const [played] = perform(piece, timeline)
      const { notes } = writtenIn(played, [], timeline)
      // Each by its place in the whole piece, in steps of a twenty-fourth of a beat, and its pitch.
      const found = timeline.places.flatMap((place) => {
        const { beatsPerBar, bars } = place.section
        const its = { ...section(), ...place.section, ...place, bars, chords: [] }
        const own = rowsOf(part({ notes }), { ...its, name: '', atSec: 0, durSec: 1 })
        return own.flatMap(({ row }) => {
          const { value, issues } = readNotes(row, { beatsPerBar, bars })
          expect(issues, `${seed}: ${row}`).toEqual([])
          return value.map(({ beat, note: pitch }) => [Math.round(24 * (place.beat + beat)), pitch])
        })
      })
      for (const { from, beat, beats, note: pitch } of notes) {
        const at = 24 * ('beat' in from ? from.beat : beat)
        if (beats === 0 || at < -0.1 || at > 24 * timeline.beats - 2.4) continue
        // On an eighth or a sixth of a beat it stands there, and on what is finer no further off than 0.09 beats.
        const isOn = [3, 4].some((step) => Math.abs(at / step - Math.round(at / step)) < 0.01)
        const most = isOn ? 0.1 : 2.2
        const its = found.filter(([step, its]) => its === pitch && Math.abs(step - at) <= most)
        expect(its, `${seed}: ${pitch} at ${at}`).not.toEqual([])
      }
    }
  })
})

describe('the drums of a part', () => {
  const beat = (drum: string, ...beats: number[]): SheetStroke[] =>
    beats.map((at) => stroke(at, drum))

  test('have a row of signs each, with a gap after every beat', () => {
    const strokes = [...beat('kick', 0, 2.5, 4), ...beat('snare', 1, 3, 5, 7)]
    expect(rows({ strokes })).toEqual([
      'kick: x... .... ..x. .... | x... .... .... ....',
      'snare: .... x... .... x...',
    ])
  })

  test('have nothing between the lines of a bar where none is struck', () => {
    const where = { bars: 4, beats: 16 }
    expect(rows({ strokes: beat('kick', 8, 10) }, where)).toEqual([
      'kick: .... .... .... .... | | x... .... x... .... | .... .... .... ....',
    ])
    expect(rows({ strokes: beat('kick', 0, 13) }, where)).toEqual([
      'kick: x... .... .... .... | | | .... x... .... ....',
    ])
  })

  test('are read by a piece as what they are', () => {
    const shape = { beatsPerBar: 4, bars: 4 }
    for (const beats of [[0], [15], [4, 8.25], [0, 4, 8, 12], [3.5, 11.5], [8, 9], [0, 4, 8]]) {
      const [row] = rows({ strokes: beat('kick', ...beats) }, { bars: 4, beats: 16 })
      const { value, issues } = readSteps({ kick: row.replace('kick: ', '') }, shape)
      // It says so where fewer bars than there are come again.
      expect(
        issues.filter(({ message }) => !/repeats? to fill/.test(message)),
        row,
      ).toEqual([])
      expect(
        value.map((hit) => hit.beat),
        row,
      ).toEqual(beats)
    }
  })

  test('have a sign for a hard one and for a soft one', () => {
    const strokes = [
      stroke(0, 'snare', { strength: 0.96 }),
      stroke(1, 'snare'),
      stroke(2, 'snare', { strength: 0.42 }),
    ]
    expect(rows({ strokes }, { bars: 1, beats: 4 })).toEqual(['snare: X... x... o... ....'])
  })

  test('say which step a sign is where it is no sixteenth', () => {
    const strokes = beat('ride', 0, 2 / 3, 1, 5 / 3, 2, 8 / 3, 3, 11 / 3)
    expect(rows({ strokes }, { bars: 1, beats: 4 })).toEqual(['ride, step 1/3: x.x x.x x.x x.x'])
    const rolled = beat('snare', 3.5, 3.625, 3.75, 3.875)
    expect(rows({ strokes: rolled }, { bars: 1, beats: 4 })).toEqual([
      'snare, step 1/8: ........ ........ ........ ....xxxx',
    ])
  })

  test('have a step that sixteenths and thirds both stand on where a drum has some of each', () => {
    const shape = { beatsPerBar: 4, bars: 1 }
    for (const [beats, step, row] of [
      [
        [0, 0.25, 0.5, 0.75, 1, 4 / 3, 5 / 3, 3],
        12,
        'x..x..x..x.. x...x...x... ............ x...........',
      ],
      [
        [0, 0.125, 1 / 3, 2],
        24,
        'x..x....x............... ........................ x....................... ........................',
      ],
    ] as const) {
      const strokes = beat('closed hat', ...beats)
      expect(rows({ strokes }, { bars: 1, beats: 4 })).toEqual([
        `closed hat, step 1/${step}: ${row}`,
      ])
      const { value, issues } = readSteps({ hat: row }, shape, { step: 1 / step })
      expect(issues).toEqual([])
      value.forEach((hit, i) => expect(hit.beat).toBeCloseTo(beats[i], 6))
      expect(value).toHaveLength(beats.length)
    }
  })

  test('that lead into the first bar stand before it, and are in no bar that comes again', () => {
    const where = section()
    const shape = { beatsPerBar: 4, bars: 2, pickup: 1.5 }
    const own = (strokes: readonly SheetStroke[]) => rowsOf(part({ strokes }), where, 1.5)
    const fill = [-1, -0.75, -0.5, -0.25, 0, 1, 2, 3, 4, 5, 6, 7]
    expect(own(beat('snare', ...fill))).toEqual([
      { what: 'snare', row: '.. xxxx | x... x... x... x...', comesAgain: true },
    ])
    expect(readSteps({ snare: own(beat('snare', ...fill))[0].row }, shape).value).toMatchObject(
      fill.map((at) => ({ beat: at })),
    )
    expect(own([...beat('crash', -1.5), ...beat('kick', 0, 4)])).toEqual([
      { what: 'crash', row: 'x. .... | .... .... .... ....', comesAgain: true },
      { what: 'kick', row: 'x... .... .... ....', comesAgain: true },
    ])
    expect(own(beat('tom', -1 / 3, 0))).toEqual([
      {
        what: 'tom, step 1/3',
        row: '. ..x | x.. ... ... ... | ... ... ... ...',
        comesAgain: false,
      },
    ])
  })

  test('that were read are as loud beside each other as they were heard', () => {
    // 12 dB under the others are half of their strength.
    const strokes = [0, 1, 2, 3].map((at) =>
      stroke(at + 0.01, 'snare', {
        ...{ strength: at === 3 ? 0.36 : 0.72, from: { is: 'read', place: at } },
      }),
    )
    expect(rows({ strokes }, { bars: 1, beats: 4 })).toEqual(['snare: X... X... X... o...'])
  })
})

describe('the chords of a recording', () => {
  test('stand by name, and say which is not sure', () => {
    const chord = (beat: number, beats: number, symbol: string, sure = 1) => ({
      ...{ beat, beats, atSec: 0, durSec: 1, symbol, root: 0, bass: 0, tones: [0], cents: 0 },
      ...{ strength: 1, sure, place: beat },
    })
    const chords = [chord(0.02, 2, 'Em7'), chord(2, 6, 'C'), chord(8, 4, 'G/B', 0.4)]
    const all = { ...{ bars: 4, beats: 16 } }
    expect(rows({ chords }, all)).toEqual(['chords: Em7:2 C:2 | % | G/B? | N.C.'])
  })
})
