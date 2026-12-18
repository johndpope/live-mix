// What the notes of a piece show by themselves: what each part plays and how
// often it is the same, and which notes lie outside the chord and the key.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { timelineOf } from '../piece/clock'
import { type PartSound } from '../piece/format'
import { perform, type PlayedPart } from '../piece/perform'
import { Timeline } from '../piece/timeline'
import { countNotes, lowThirds, notesPerBar, type PartNotes, strangeNotes } from '../report/notes'
import { pieceOf, recording, STRICT } from './piece-support'

const KNOCK = recording('knock', { seconds: 0.2 })
/** Eight beats that go round, at the tempo these pieces have. */
const BREAK = recording('break', {
  seconds: 4,
  loop: { tempo: 120, beats: 8, seconds: 4, hits: true },
})
/** Half a minute with no beat, on a C sharp. */
const HORN = recording('horn', { seconds: 30, note: 49 })

async function played(document: JsonObject, ...sounds: readonly PartSound[]) {
  const piece = await pieceOf({ feel: STRICT, ...document }, ...sounds)
  const timeline = new Timeline(piece.form, piece.loop)
  const parts = perform(piece, timeline)
  const named = (name: string): PlayedPart => {
    const found = parts.find(({ part }) => part.name === name)
    if (!found) throw new Error(`no part is named ${name}`)
    return found
  }
  return { ...{ piece, timeline, parts, named } }
}

/** The same as it is performed: in the time of whoever plays it. */
async function performed(document: JsonObject, ...sounds: readonly PartSound[]) {
  const { piece } = await played(document, ...sounds)
  const timeline = timelineOf(piece)
  return { timeline, parts: perform(piece, timeline) }
}

/** One part on a piano in C, and what it plays. */
const piano = (play: string, more: JsonObject = {}): JsonObject => ({
  key: 'C major',
  parts: { keys: 'felt-piano' },
  sections: { A: { bars: 2, play: { keys: play }, ...more } },
})

describe('what a part plays', () => {
  it('is its notes, from the lowest to the highest, and how many of its bars differ', async () => {
    const { named, timeline, piece } = await played({
      ...piano('C4:2 E4:2 | C4:2 E4:2 | A3:4 | r:4', { bars: 4 }),
      form: 'A A',
    })
    expect(countNotes(named('keys'), timeline, piece.key)).toEqual({
      ...{ range: ['A3', 'E4'], notes: 10 },
      ...{ bars: 6, different: 2 },
    })
  })

  it('differs from bar to bar by a rhythm, and not by how a hand strikes a chord', async () => {
    const different = async (play: string, feel: JsonObject): Promise<number> => {
      const { named, timeline } = await played({ ...piano(play, { bars: 4 }), feel })
      return countNotes(named('keys'), timeline, undefined).different
    }
    expect(await different('C4:1.5 E4:2.5 | C4:2 E4:2 | C4:1.75 E4:2.25 | r:4', STRICT)).toBe(3)
    expect(await different('C4:1/3 E4:11/3 | C4:1/4 E4:15/4 | r:4 | r:4', STRICT)).toBe(2)
    const loose = { ...STRICT, loose: 1 }
    const chords = '[C4 E4 G4 B4]:4 | [B4 G4 E4 C4]:4 | [C4 E4 G4 B4]:4 | [C4 E4 G4 B4]:4'
    expect(await different(chords, loose)).toBe(1)
  })

  it('is named with the flats of the key', async () => {
    const { named, timeline, piece } = await played({
      ...piano('Bb3:4 | Eb4:4'),
      key: 'Eb major',
    })
    expect(countNotes(named('keys'), timeline, piece.key).range).toEqual(['Bb3', 'Eb4'])
  })

  it('is the drums it strikes for a kit, and neither for a sound with no note', async () => {
    const { named, timeline } = await played(
      {
        parts: { drums: 'drum-kit', knocks: 'knock' },
        sections: {
          A: {
            bars: 1,
            play: { drums: { steps: { kick: 'x...', snare: '..x.' } }, knocks: { steps: 'x...' } },
          },
        },
      },
      KNOCK,
    )
    const drums = countNotes(named('drums'), timeline, undefined)
    expect(drums.drums).toEqual(['kick', 'snare'])
    expect(drums).not.toHaveProperty('range')
    const knocks = countNotes(named('knocks'), timeline, undefined)
    expect(knocks).not.toHaveProperty('range')
    expect(knocks).not.toHaveProperty('drums')
  })

  it('is heard in every bar it holds a note over, also in the next round', async () => {
    const low = async (last: string, loop: boolean) => {
      const { named, timeline } = await played({
        parts: { low: 'drone', keys: 'felt-piano' },
        sections: {
          A: { bars: 2, play: { low: { hold: 'C2' } } },
          B: { bars: 1, play: { keys: 'C4:4' } },
          C: { bars: 1, play: { low: { hold: last } } },
        },
        ...{ form: 'A B C', loop },
      })
      return countNotes(named('low'), timeline, undefined)
    }
    const held = { range: ['C2', 'C2'], notes: 0, bars: 3, different: 1 }
    expect(await low('C2', false)).toEqual(held)
    expect(await low('C2', true)).toEqual(held)
    expect(await low('D2', false)).toMatchObject({ bars: 3, different: 2 })
  })

  it('is, of a loop that is held, the note that the key of the piece brings it to', async () => {
    const key = { root: 5, mode: 'minor' } as const
    const loop = { tempo: 120, beats: 8, seconds: 4, hits: false, key }
    const riff = recording('riff', { seconds: 4, note: 65, loop })
    const heldIn = async (...keys: readonly string[]) => {
      const sections = keys.map((its, n) => [
        'AB'[n],
        { bars: 2, key: its, play: { a: { hold: true } } },
      ])
      const { named, timeline } = await played(
        {
          parts: { a: 'riff' },
          sections: Object.fromEntries(sections),
          form: ['A', 'B'].slice(0, keys.length).join(' '),
        },
        riff,
      )
      return countNotes(named('a'), timeline, undefined)
    }
    expect(await heldIn('F minor')).toMatchObject({ range: ['F4', 'F4'], bars: 2, different: 1 })
    expect(await heldIn('D minor')).toMatchObject({ range: ['D4', 'D4'], bars: 2, different: 1 })
    expect(await heldIn('F minor', 'D minor')).toMatchObject({
      ...{ range: ['D4', 'F4'], bars: 4, different: 2 },
    })
  })

  it('is counted by the bar over all parts', async () => {
    const { parts, timeline } = await played({
      parts: { keys: 'felt-piano', bass: 'string-bass' },
      sections: {
        A: { bars: 2, play: { keys: 'C4:1 D4:1 E4:2 | [C4 E4]:4', bass: 'C2:4 | C2:4' } },
      },
    })
    expect(notesPerBar(parts, timeline.places[0])).toBe(3.5)
  })
})

describe('what a part plays of a recording it cuts', () => {
  const counted = async (
    play: JsonValue,
    { sound = 'break', ...more }: { sound?: string } & JsonObject = {},
    section: JsonObject = {},
  ): Promise<PartNotes> => {
    const { named, timeline, piece } = await played(
      { parts: { a: sound }, sections: { A: { bars: 4, play: { a: play }, ...section } }, ...more },
      ...[BREAK, HORN],
    )
    return countNotes(named('a'), timeline, piece.key)
  }

  it('is so many pieces, where those that go on from each other are one', async () => {
    const twice = { notes: 0, pieces: 2, bars: 4, different: 2 }
    expect(await counted('0-4 | 4-6 r:2 | 0-4 | 4-6 r:2')).toEqual(twice)
    expect(await counted('0-8')).toEqual({ ...twice, pieces: 1 })
  })

  it.each<[string, string, number]>([
    ['the same piece in each', '0-4', 1],
    ['another place in the recording', '0-4 | 2-6 | 0-4 | 2-6', 2],
    ['the other way round', '2-4 r:2 | 2-0 r:2', 2],
    ['another time in the bar', '0-2 r:2 | r:2 0-2', 2],
    ['a third of a beat, where another is a quarter', 'r:1/3 0-1 r:8/3 | r:1/4 0-1 r:11/4', 2],
    ['a third of a beat into the recording', '1/3-4/3 r:3 | 1/4-5/4 r:3', 2],
    ['as long as it is heard', '0-4 | 0-4:2 r:2', 2],
    ['half a beat longer', '0-4:1.5 r:2.5 | 0-4:2 r:2', 2],
    ['a place it comes round to again', '0-12 r:4', 2],
    ['a place it comes round to backwards', '4-0 | 8-4', 2],
  ])('differs from bar to bar by %s', async (_, play, different) => {
    expect((await counted(play)).different).toBe(different)
  })

  it('differs by what is heard in a bar, and not by what of it began first', async () => {
    // Over each bar line but the first a piece goes on, beside one that begins there.
    const both = ['0-4', '2-4 0-2']
    expect(await counted(both)).toMatchObject({ pieces: 9, bars: 4, different: 1 })
  })

  it('is the same bar again however short its pieces are', async () => {
    // Three sixteenths of a beat are told apart from others as one and a half of an eighth.
    const short = await counted('0-3/16 r:1/2 4-4.1875 |', { tempo: 97 }, { bars: 16 })
    expect(short).toMatchObject({ pieces: 32, bars: 16, different: 1 })
  })

  it('differs by how the recording is brought to the piece', async () => {
    const speeds = [1, 0.5].map((speed) => ({ bars: 2, play: { a: { cut: '0-4', speed } } }))
    const [A, B] = speeds
    expect((await counted('', { sections: { A, B }, form: 'A B' })).different).toBe(2)
    // Both are let go after two beats, and one is higher.
    const pitches = ['0s-2s:2', { cut: '0s-2s:2', semitones: 1 }]
    const keys = pitches.map((a) => ({ bars: 2, play: { a } }))
    const [low, high] = keys
    const moved = { sound: 'horn', sections: { low, high }, form: 'low high' }
    expect((await counted('', moved)).different).toBe(2)
    // Eight beats at 120 are four at 60, so this is all of it there.
    const slow = { bars: 2, tempo: 60, play: { a: '0-4' } }
    expect((await counted('', { sections: { A, slow }, form: 'A slow' })).different).toBe(2)
  })

  it('is heard from where it begins between two beats as well', async () => {
    // Half a beat later it is half a beat less far in the bar after, and goes on for as much longer there.
    const later = await counted({ cut: '0-4', at: [2, 10.5] })
    expect(later).toMatchObject({ pieces: 2, bars: 4, different: 4 })
  })

  it('is the same bar again where a long piece has come to what another begins on', async () => {
    // At double its speed four seconds of it go by in a bar.
    const fast = { cut: '0s-8s 4s-8s', speed: 2 }
    const all = { pieces: 2, bars: 3, different: 2 }
    expect(await counted(fast, { sound: 'horn' }, { bars: 3 })).toMatchObject(all)
  })

  it('differs where the key of the piece moves the same piece', async () => {
    const sound = recording('riff', {
      seconds: 4,
      loop: { tempo: 120, beats: 8, seconds: 4, hits: true, key: { root: 0, mode: 'minor' } },
    })
    const inKeys = async (...keys: readonly string[]): Promise<number> => {
      const sections = keys.map((key, n) => [`${'AB'[n]}`, { bars: 2, key, play: { a: '0-4' } }])
      const document = { parts: { a: 'riff' }, sections: Object.fromEntries(sections), form: 'A B' }
      const { named, timeline } = await played(document, sound)
      return countNotes(named('a'), timeline, undefined).different
    }
    expect(await inKeys('C minor', 'D minor')).toBe(2)
    expect(await inKeys('C minor', 'C minor')).toBe(1)
  })

  it('is heard in each bar it sounds in: before the first, and over the end into the next round', async () => {
    // An eighth of a second of this one is over the bar line, and nothing of the other.
    expect(await counted({ cut: '0-4.25', at: 0 })).toMatchObject({ pieces: 1, bars: 2 })
    expect(await counted({ cut: '0-4', at: 0 })).toMatchObject({ pieces: 1, bars: 1 })
    const long = { cut: '0-6', at: 12 }
    expect(await counted(long)).toMatchObject({ pieces: 1, bars: 1 })
    expect(await counted(long, { loop: true })).toMatchObject({ pieces: 1, bars: 2, different: 2 })
    // The second time its pickup is over the end of the first, and is the same there.
    const upbeat = await counted({ cut: '4-0', at: -1 }, { form: 'A A' }, { pickup: 1 })
    expect(upbeat).toMatchObject({ pieces: 2, bars: 4, different: 2 })
    expect(await counted({ cut: '1s-6.5s', at: 2 }, { sound: 'horn' })).toMatchObject({ bars: 4 })
  })

  it('is told apart from its notes, which have a range where no piece has', async () => {
    const both = [{ cut: '1s-2s', at: 0 }, 'D3:4 | C#3:4 | r:4 | r:4']
    const range = ['C#3', 'D3']
    expect(await counted(both, { sound: 'horn' })).toMatchObject({ range, notes: 2, pieces: 1 })
    expect(await counted('1s-2s', { sound: 'horn' })).not.toHaveProperty('range')
  })

  it('is neither a wrong note nor part of a low third', async () => {
    const { parts, timeline } = await played(
      {
        ...{ key: 'C major', parts: { a: 'horn', b: 'horn' } },
        sections: {
          A: {
            bars: 1,
            play: { a: [{ cut: '1s-3s' }, 'E3:4'], b: 'C#3:4' },
          },
        },
      },
      HORN,
    )
    const { outside } = strangeNotes(parts, timeline)
    expect(outside.map(({ part, note }) => [part, note])).toEqual([['b', 'C#3']])
    const low = await played(
      {
        parts: { a: 'low' },
        sections: { A: { bars: 1, play: { a: [{ cut: '1s-3s' }, 'G2:4'] } } },
      },
      recording('low', { seconds: 8, note: 40 }),
    )
    expect(lowThirds(low.named('a'), low.timeline)).toBe(0)
  })
})

describe('notes outside the chord and the key', () => {
  const strange = async (document: JsonObject) => {
    const { parts, timeline } = await played(document)
    return strangeNotes(parts, timeline)
  }

  it('are named with where they stand in the document, once for each round', async () => {
    const { outside, rubbing } = await strange({
      ...piano('C4:4 | E4:2 F#4:1 G4:1', { chords: 'C | C' }),
      form: 'A A',
    })
    expect(outside).toEqual([
      {
        ...{ part: 'keys', section: 'A', bar: 2, beat: 3 },
        ...{ note: 'F#4', over: 'C', times: 2 },
      },
    ])
    expect(rubbing).toEqual([])
  })

  it('are named with the beat they begin on, also between two beats', async () => {
    const { outside } = await strange(piano('E4:1.5 F#4:0.5 G4:1.75 F#4:0.25 | E4:1/3 F#4:11/3'))
    const places = outside.map(({ bar, beat }) => `bar ${bar}, beat ${beat}`)
    expect(places).toEqual(['bar 1, beat 2.5', 'bar 1, beat 4.75', 'bar 2, beat 1.33'])
  })

  it('are none in a chord that brings them, and none of what a minor key borrows', async () => {
    const borrowed = await strange({
      ...piano('F#4:4 | G4:4', { chords: 'D7 | G' }),
    })
    expect(borrowed.outside).toEqual([])
    const minor = await strange({
      ...piano('G#4:2 F#4:2 | A4:4', { chords: 'Am | Am' }),
      key: 'A minor',
    })
    expect(minor.outside).toEqual([])
  })

  it('are none in the bass of a chord, and none in a piece that has no key', async () => {
    const bass = await strange(piano('Bb2:4 | C3:4', { chords: 'C/Bb | C' }))
    expect(bass.outside).toEqual([])
    const keyless = Object.entries(piano('F#4:4 | C4:4', { chords: 'C | C' })).filter(
      ([field]) => field !== 'key',
    )
    expect((await strange(Object.fromEntries(keyless))).outside).toEqual([])
  })

  it('are told in a mode, which borrows nothing', async () => {
    const mode = await strange({
      ...piano('F#4:4 | G4:4', { chords: 'G | G' }),
      key: 'G mixolydian',
    })
    expect(mode.outside.map(({ note }) => note)).toEqual(['F#4'])
  })

  it('rub when they are long and a half step over a note of the chord', async () => {
    const long = await strange(piano('F4:2 E4:2 | C4:4', { chords: 'C | C' }))
    expect(long.rubbing.map(({ note, bar, beat }) => [note, bar, beat])).toEqual([['F4', 1, 1]])
    const passing = await strange(piano('F4:0.5 E4:3.5 | C4:4', { chords: 'C | C' }))
    expect(passing.rubbing).toEqual([])
  })

  describe('that rub', () => {
    /** A line over four chords, whose Fs rub against the C, as it is told where nobody performs it, where a hand does, and with a foot under that. */
    const told = async (line: JsonValue, sound: string, ...sounds: readonly PartSound[]) => {
      const ways: readonly JsonObject[] = [
        {},
        { performing: true },
        { performing: true, pedal: 'chords' },
      ]
      const [nobody, hand, foot] = await Promise.all(
        ways.map(async (more) => {
          const { parts, timeline } = await performed(
            {
              ...{ key: 'C major', parts: { it: { sound, role: 'lead', ...more } } },
              sections: { A: { bars: 4, chords: 'C | F | G | C', play: { it: line } } },
            },
            ...sounds,
          )
          const { rubbing } = strangeNotes(parts, timeline)
          return rubbing.map(({ note, bar, beat }) => `${note} on ${bar}.${beat}`)
        }),
      )
      return { nobody, hand, foot }
    }
    const alike = (...notes: readonly string[]) => ({ nobody: notes, hand: notes, foot: notes })

    it.each([
      ['F5:0.75 r:1.25', []],
      ['F5:1 r:1', ['F5 on 1.3']],
      ['F5:1.25 r:0.75', ['F5 on 1.3']],
      ['F5:2', ['F5 on 1.3']],
      // A hand holds it for some hundredths of a second into the next.
      ['F5:0.85 A5:1.15', []],
    ])('are held to how long they are written, whoever plays them: %s', async (end, notes) => {
      const line = `E5:1 G5:1 ${end} | A5:2 r:2 | B5:1 A5:1 G5:2 | E5:4`
      expect(await told(line, 'tine-piano')).toEqual(alike(...notes))
    })

    it('are over where another goes on from them on the same bow', async () => {
      const line = { notes: 'E5:1 G5:1 F5:0.8 A5:1.2 | A5:4 | B5:4 | E5:4', hold: 1.3 }
      const { nobody, hand } = await told(line, 'chamber-strings')
      expect([nobody, hand]).toEqual([[], []])
      // Each key of a piano is let go by itself.
      expect(await told(line, 'tine-piano')).toEqual(alike('F5 on 1.3'))
    })

    it('are over with the recording that plays them, and last as long as one that is not let go', async () => {
      const bars = 'E5:2 F5:2 | A5:4 | B5:4 | E5:4'
      const short = recording('short', { seconds: 0.4, note: 77 })
      expect(await told(bars, 'short', short)).toEqual(alike())
      const long = recording('long', { seconds: 2, note: 77 })
      expect(await told(bars, 'long', long)).toEqual(alike('F5 on 1.3'))
      const hits = { steps: 'x... .... .... ....' }
      expect(await told(hits, 'long', long)).toEqual(alike('F5 on 1.1', 'F5 on 4.1'))
    })
  })

  it('are the nearest note where a recording is a little off the notes it plays', async () => {
    const horn = async (note: number) => {
      const { parts, timeline } = await played(
        {
          ...{ key: 'D minor', parts: { horn: 'off' } },
          sections: {
            A: { bars: 1, chords: 'Dm', play: { horn: { steps: 'x... .... .... ....' } } },
          },
        },
        recording('off', { seconds: 2, note }),
      )
      return strangeNotes(parts, timeline)
    }
    const none = { outside: [], rubbing: [] }
    expect(await horn(66.55)).toEqual(none)
    expect(await horn(68.6)).toEqual(none)
    const { outside } = await horn(66.45)
    expect(outside.map(({ note }) => note)).toEqual(['Gb4'])
    const { rubbing } = await horn(69.6)
    expect(rubbing.map(({ note }) => note)).toEqual(['Bb4'])
  })

  it('are none of a drum that is a part of its own, which sounds at the pitch it has', async () => {
    const kick = recording('kick', { seconds: 0.4, note: 44 }, { role: 'kick' })
    const strangeAs = async (part: JsonValue, low: JsonValue = { steps: 'x...x...x...x...' }) => {
      const sections = { A: { bars: 1, chords: 'C', play: { low } } }
      const { parts, timeline } = await played(
        { key: 'C major', parts: { low: part }, sections },
        kick,
      )
      return strangeNotes(parts, timeline)
    }
    expect(await strangeAs('kick')).toEqual({ outside: [], rubbing: [] })
    // The same hits are notes where they are what a bass plays.
    const { outside } = await strangeAs({ sound: 'kick', role: 'bass' })
    expect(outside.map(({ note, beat }) => `${note} on ${beat}`)).toEqual(
      [1, 2, 3, 4].map((beat) => `G#2 on ${beat}`),
    )
    // A tune is written, whichever drum it is for.
    for (const drum of ['kick', 'night-drum']) {
      const { outside: wrong } = await strangeAs(drum, 'F#2:2 A2:2')
      expect(wrong.map(({ note, beat }) => `${note} on ${beat}`)).toEqual(['F#2 on 1'])
    }
  })

  it('are looked for in what was written, and not in what follows the chords', async () => {
    // A walk comes into the next chord by a half step, which is what it is for.
    const { parts, timeline } = await played({
      ...{ key: 'C major', parts: { bass: 'string-bass' } },
      sections: {
        A: { bars: 4, chords: 'C | Eb | F# | A', play: { bass: { follow: 'bass', line: 'walk' } } },
      },
    })
    const outsideKey = parts[0].notes.filter(({ note }) => [1, 3, 6, 8, 10].includes(note % 12))
    expect(outsideKey).not.toHaveLength(0)
    expect(strangeNotes(parts, timeline)).toEqual({ outside: [], rubbing: [] })
  })
})

describe('low thirds', () => {
  const bars = async (...plays: readonly JsonValue[]): Promise<number> => {
    const { named, timeline } = await played({
      ...piano(''),
      sections: { A: { bars: 2, play: { keys: [...plays] } } },
    })
    return lowThirds(named('keys'), timeline)
  }

  it('are counted by the bar where two low notes sound together', async () => {
    expect(await bars('[C2 E2]:4 | [C2 E2]:2 [D2 F2]:2')).toBe(2)
  })

  it('are none an octave up, none between wider notes, and none one after the other', async () => {
    expect(await bars('[C3 E3]:4 | [C2 G2]:4')).toBe(0)
    expect(await bars('C2:2 E2:2 | C2:4')).toBe(0)
  })

  it('are none where one note is only let go while the next one begins', async () => {
    expect(await bars({ notes: 'C2:2 E2:2 | D2:2 F2:2', hold: 1.2 })).toBe(0)
    expect(await bars({ notes: 'C2:1 E2:1 r:2 | r:4', hold: 1.4 })).toBe(0)
    expect(await bars('C2:4 | r:4', 'r:3 E2:1 | r:4')).toBe(1)
    expect(await bars('C2:3 r:1 | r:4', 'r:2 E2:2 | r:4')).toBe(1)
    expect(await bars('C2:2.5 r:1.5 | r:4', 'r:2 E2:2 | r:4')).toBe(0)
  })

  it('are held to how long they are written, whoever plays them', async () => {
    const strings = { sound: 'chamber-strings' }
    // Under a foot this hand lets go of a key after a quarter of its length, unless it is the last of all.
    const soonest = { sound: 'tine-piano', pedal: 'bars', performing: { hand: 'piano', length: 2 } }
    const those = async (play: JsonValue): Promise<number[]> =>
      Promise.all(
        [strings, { ...strings, performing: true }, soonest].map(async (low) => {
          const { parts, timeline } = await performed({
            ...{ tempo: 130, parts: { low } },
            sections: { A: { bars: 1, play: { low: play } } },
          })
          return lowThirds(parts[0], timeline)
        }),
      )
    // A hand holds the first into the second, for half of what is left of that where it is let go early.
    expect(await those('C2:1 E2:0.25 r:2.75')).toEqual([0, 0, 0])
    expect(await those('[C2 E2]:0.25 r:3.75')).toEqual([1, 1, 1])
    // The first lies over all of the second as that is written, and then over less than half of it.
    expect(await those(['C2:2 r:2', 'r:1 E2:1 r:1 C5:1'])).toEqual([1, 1, 1])
    expect(await those(['C2:1 r:3', 'r:0.6 E2:1 r:1.4 C5:1'])).toEqual([0, 0, 0])
  })

  it('are told by the lower of the two, and are none where a note is played twice', async () => {
    expect(await bars('[A2 C3]:4 | [Bb2 Db3]:4')).toBe(1)
    expect(await bars('C2:4 | D2:4', 'C2:4 | D2:4')).toBe(0)
  })
})
