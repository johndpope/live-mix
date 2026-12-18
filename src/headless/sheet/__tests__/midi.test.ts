import { describe, expect, test } from 'vitest'

import { readKey } from '../../music'
import { midiOf } from '../midi'
import { type SheetStroke } from '../types'
import { type MidiEvent, note, notesIn, part, readMidi, secondsAt, section, sheet } from './support'

const BEAT = 960

const kinds = (events: readonly MidiEvent[], kind: number): [number, readonly number[]][] =>
  events.filter((event) => event.kind === kind).map(({ at, bytes }) => [at, bytes])

const stroke = (beat: number, key: number, more: Partial<SheetStroke> = {}): SheetStroke => ({
  ...{ beat, beats: 4, atSec: beat / 2, durSec: 2, drum: 'kick', key, strength: 0.72, sure: 1 },
  from: { is: 'written', key: 60, beat },
  ...more,
})

const keyOf = (text: string) => {
  const key = readKey(text)
  if (!key) throw new Error(`${text} is no key`)
  return key
}

describe('the bytes of a file', () => {
  test('are those of the standard, for one note', () => {
    const file = midiOf(
      sheet({
        title: 'T',
        beats: 4,
        sections: [section({ bars: 1, beats: 4, durSec: 2 })],
        parts: [part({ name: 'p', notes: [note(1, 2, 60, { strength: 1 })] })],
      }),
    )
    const words = (text: string): number[] => [...text].map((sign) => sign.charCodeAt(0))
    expect([...file]).toEqual([
      // A header of six bytes: format 1, two tracks, 960 ticks for a quarter.
      ...[...words('MThd'), 0, 0, 0, 6, 0, 1, 0, 2, 3, 0xc0],
      // The first track: 30 bytes.
      ...[...words('MTrk'), 0, 0, 0, 30],
      ...[0, 0xff, 3, 1, ...words('T')],
      // Four quarters to a bar, a click for each, 8 thirty-seconds to a quarter.
      ...[0, 0xff, 0x58, 4, 4, 2, 24, 8],
      // 500,000 microseconds for a quarter.
      ...[0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20],
      ...[0, 0xff, 6, 1, ...words('A')],
      // 3,840 ticks on: 30 times 128.
      ...[0x9e, 0, 0xff, 0x2f, 0],
      // The part: 20 bytes. 960 ticks are 7 times 128 and 64.
      ...[...words('MTrk'), 0, 0, 0, 20],
      ...[0, 0xff, 3, 1, ...words('p')],
      ...[0x87, 0x40, 0x90, 60, 127],
      ...[0x8f, 0, 0x80, 60, 64],
      ...[0x87, 0x40, 0xff, 0x2f, 0],
    ])
  })
})

describe('the first track', () => {
  test('has the title, and a marker where each section begins', () => {
    const { format, division, tracks } = readMidi(
      midiOf(
        sheet({
          title: 'Zwölf Häuser',
          sections: [
            section(),
            section({ name: 'Brücke', bar: 3, beat: 8, atSec: 4 }),
            section({ bar: 5, beat: 16, atSec: 8 }),
          ],
          beats: 24,
        }),
      ),
    )
    expect([format, division, tracks.length]).toEqual([1, BEAT, 2])
    expect(tracks[0].filter(({ kind }) => kind === 3).map(({ text }) => text)).toEqual([
      'Zwölf Häuser',
    ])
    expect(tracks[0].filter(({ kind }) => kind === 6).map(({ at, text }) => [at, text])).toEqual([
      [0, 'A'],
      [8 * BEAT, 'Brücke'],
      [16 * BEAT, 'A'],
    ])
  })

  test('has the meter of each section, once where it stays', () => {
    const { tracks } = readMidi(
      midiOf(
        sheet({
          sections: [
            section({ bars: 1, beats: 4 }),
            section({ bars: 1, beat: 4, beats: 4 }),
            section({ bars: 1, beat: 8, beats: 3.5, beatsPerBar: 3.5 }),
            section({ bars: 1, beat: 11.5, beats: 3, beatsPerBar: 3 }),
          ],
          beats: 14.5,
        }),
      ),
    )
    // 4/4, 7/8 and 3/4: the second number is a power of two.
    expect(kinds(tracks[0], 0x58)).toEqual([
      [0, [4, 2, 24, 8]],
      [8 * BEAT, [7, 3, 24, 8]],
      [11.5 * BEAT, [3, 2, 24, 8]],
    ])
  })

  test('has a meter as it was written, where another has bars as long', () => {
    const { tracks } = readMidi(
      midiOf(
        sheet({
          pickup: 1,
          sections: [
            section({ bars: 1, beats: 3, beatsPerBar: 3, countedIn: 8 }),
            section({ bars: 1, beat: 3, beats: 3, beatsPerBar: 3, countedIn: 4 }),
            section({ bars: 1, beat: 6, beats: 4, beatsPerBar: 4, countedIn: 2 }),
          ],
          beats: 10,
        }),
      ),
    )
    // Two eighths before the first bar, 6/8, 3/4 and 2/2.
    expect(kinds(tracks[0], 0x58)).toEqual([
      [0, [2, 3, 24, 8]],
      [1 * BEAT, [6, 3, 24, 8]],
      [4 * BEAT, [3, 2, 24, 8]],
      [7 * BEAT, [2, 1, 24, 8]],
    ])
  })

  test('counts a pickup as a bar of its own, so that the bars of the piece begin where they do', () => {
    const { tracks } = readMidi(
      midiOf(
        sheet({
          pickup: 1.5,
          sections: [section({ atSec: 0.75 })],
          parts: [part({ notes: [note(-1.5, 0.5, 60), note(0, 1, 62)] })],
        }),
      ),
    )
    expect(kinds(tracks[0], 0x58)).toEqual([
      [0, [3, 3, 24, 8]],
      [1.5 * BEAT, [4, 2, 24, 8]],
    ])
    expect(notesIn(tracks[1]).map(([at, end, key]) => [at, end, key])).toEqual([
      [0, 0.5 * BEAT, 60],
      [1.5 * BEAT, 2.5 * BEAT, 62],
    ])
  })

  test('has the key of a section, by how many sharps or flats it has', () => {
    const keys = ['E minor', 'Bb major', 'F minor', 'D dorian', 'F# major', 'Eb minor']
    const { tracks } = readMidi(
      midiOf(
        sheet({
          sections: keys.map((key, i) =>
            section({ bars: 1, beats: 4, beat: 4 * i, key: keyOf(key) }),
          ),
          beats: 4 * keys.length,
        }),
      ),
    )
    // Flats count under 0, which is 256 less in a byte. The second number is 1 for minor.
    expect(kinds(tracks[0], 0x59)).toEqual([
      [0, [1, 1]],
      [4 * BEAT, [254, 0]],
      [8 * BEAT, [252, 1]],
      // A file knows major and minor. The notes of D dorian are those of C major.
      [12 * BEAT, [0, 0]],
      [16 * BEAT, [6, 0]],
      [20 * BEAT, [250, 1]],
    ])
  })

  test('has the tempo so that a note is heard in the file at its second, also where it changes', () => {
    // From 90 to 150 over 32 beats: the seconds of a beat are 60/60*32 times the logarithm of what the tempo grew by.
    const secondsOf = (beat: number): number => 32 * Math.log((90 + (60 * beat) / 32) / 90)
    const beats = [0, 3, 7.5, 16, 29.25]
    const last = secondsOf(32)
    const file = readMidi(
      midiOf(
        sheet({
          sections: [
            section({ bars: 8, beats: 32, durSec: last, tempo: [90, 150] }),
            section({ beat: 32, atSec: last, tempo: [150, 150] }),
          ],
          beats: 40,
          parts: [part({ notes: [...beats, 34].map((beat, i) => note(beat, 1, 60 + i)) })],
        }),
      ),
    )
    const heard = notesIn(file.tracks[1]).map(([at]) => secondsAt(file, at))
    ;[...beats.map(secondsOf), last + (2 * 60) / 150].forEach((second, i) => {
      expect(Math.abs(heard[i] - second)).toBeLessThan(0.001)
    })
  })

  test('says a tempo that stays once', () => {
    const { tracks } = readMidi(
      midiOf(sheet({ sections: [section(), section({ beat: 8, atSec: 4 })], beats: 16 })),
    )
    expect(kinds(tracks[0], 0x51)).toEqual([[0, [0x07, 0xa1, 0x20]]])
  })
})

describe('the track of a part', () => {
  const tracksOf = (...parts: Parameters<typeof part>[0][]) =>
    readMidi(midiOf(sheet({ parts: parts.map((one) => part(one)) }))).tracks.slice(1)

  test('is named after it, and has its notes with their lengths and as hard as they are played', () => {
    const [track] = tracksOf({
      name: 'Glöckchen',
      notes: [
        note(0, 1, 60, { strength: 1 }),
        note(1.25, 0.5, 67),
        note(2, 6, 72, { strength: 0 }),
      ],
    })
    expect(track[0]).toMatchObject({ kind: 3, text: 'Glöckchen' })
    expect(notesIn(track)).toEqual([
      [0, BEAT, 60, 127, 1],
      // 0.72 of 127 are 91.4.
      [1.25 * BEAT, 1.75 * BEAT, 67, 91, 1],
      [2 * BEAT, 8 * BEAT, 72, 1, 1],
    ])
  })

  test('is there for a part that has nothing to write as well', () => {
    const [track] = tracksOf({ name: 'rain' })
    expect(track.map(({ kind }) => kind)).toEqual([3, 0x2f])
  })

  test('has a channel of its own, and never the one of the drums', () => {
    const tracks = tracksOf(
      ...Array.from({ length: 17 }, (_, i) => ({ name: `p${i}`, notes: [note(0, 1, 60)] })),
    )
    expect(tracks.map((track) => notesIn(track)[0][4])).toEqual([
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 13, 14, 15, 16],
      ...[1, 2],
    ])
  })

  test('has one of its own beside a kit too, which takes none of them', () => {
    const kit = { name: 'kit', strokes: [stroke(0, 36)] }
    const [first, ...others] = Array.from({ length: 15 }, (_, i) => ({
      name: `p${i}`,
      notes: [note(0, 1, 60)],
    }))
    const channels = tracksOf(first, kit, ...others).map((track) => notesIn(track)[0][4])
    expect(channels[1]).toBe(10)
    expect(new Set(channels).size).toBe(16)
  })

  test('has its drums on the tenth, none longer than a sixteenth', () => {
    const [track] = tracksOf({
      name: 'kit',
      strokes: [stroke(0, 36), stroke(1, 42, { beats: 0.1 })],
    })
    expect(notesIn(track)).toEqual([
      [0, BEAT / 4, 36, 91, 10],
      [BEAT, 1.1 * BEAT, 42, 91, 10],
    ])
  })

  test('is two where a recording has drums over its notes', () => {
    const [notes, drums] = tracksOf({
      name: 'loop',
      notes: [note(0, 1, 60)],
      strokes: [stroke(0, 36, { from: { is: 'read', place: 0 } })],
    })
    expect([notes[0].text, drums[0].text]).toEqual(['loop', 'loop (drums)'])
    expect([notesIn(notes)[0][4], notesIn(drums)[0][4]]).toEqual([1, 10])
  })

  test('is two where a drum rings on a note, and the drum has the name', () => {
    const [drums, notes] = tracksOf({
      ...{ name: 'wood', strokes: [stroke(0, 76)] },
      notes: [note(0, 0.2, 75, { from: { is: 'read', place: 0 } })],
    })
    expect([drums[0].text, notes[0].text]).toEqual(['wood', 'wood (notes)'])
    expect([notesIn(drums)[0][4], notesIn(notes)[0][4]]).toEqual([10, 1])
  })

  test('ends a note where its key is struck again, and lets go of the key when neither is heard', () => {
    const [track] = tracksOf({ notes: [note(0, 4, 60), note(1, 1, 60), note(1, 2, 64)] })
    expect(notesIn(track).map(([at, end, key]) => [at, end, key])).toEqual([
      [0, BEAT, 60],
      [BEAT, 4 * BEAT, 60],
      [BEAT, 3 * BEAT, 64],
    ])
  })

  test('strikes a key once where two tones fall on it at once', () => {
    const [track] = tracksOf({ notes: [note(0, 1, 60), note(0, 3, 60.2, { strength: 1 })] })
    expect(notesIn(track)).toEqual([[0, 3 * BEAT, 60, 127, 1]])
  })

  test('keeps the intervals of a recording that is out of tune', () => {
    const reading = {
      kind: 'line',
      sure: 1,
      key: null,
      cents: 50,
      moved: [0],
      back: false,
    } as const
    const [track] = tracksOf({ reading, notes: [note(0, 1, 60.48), note(1, 1, 62.52)] })
    expect(notesIn(track).map(([, , key]) => key)).toEqual([60, 62])
  })

  test('keeps the intervals of an instrument that sounds a quarter tone high', () => {
    const [track] = tracksOf({ notes: [note(0, 1, 60.49), note(1, 1, 62.51), note(2, 1, 64.5)] })
    expect(notesIn(track).map(([, , key]) => key)).toEqual([60, 62, 64])
  })

  test('ends with a piece that loops', () => {
    const { tracks } = readMidi(
      midiOf(sheet({ loop: true, parts: [part({ notes: [note(6, 4, 60)] })] })),
    )
    expect(notesIn(tracks[1]).map(([at, end]) => [at, end])).toEqual([[6 * BEAT, 8 * BEAT]])
  })
})
