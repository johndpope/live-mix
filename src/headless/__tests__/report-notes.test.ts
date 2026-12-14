// What the notes of a piece show by themselves: what each part plays and how
// often it is the same, and which notes lie outside the chord and the key.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PartSound } from '../piece/format'
import { perform, type PlayedPart } from '../piece/perform'
import { Timeline } from '../piece/timeline'
import { countNotes, lowThirds, notesPerBar, strangeNotes } from '../report/notes'
import { pieceOf, recording, STRICT } from './piece-support'

const KNOCK = recording('knock', { seconds: 0.2 })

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

  it('are told by the lower of the two, and are none where a note is played twice', async () => {
    expect(await bars('[A2 C3]:4 | [Bb2 Db3]:4')).toBe(1)
    expect(await bars('C2:4 | D2:4', 'C2:4 | D2:4')).toBe(0)
  })
})
