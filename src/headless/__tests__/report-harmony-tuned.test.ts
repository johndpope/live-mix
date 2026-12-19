// An instrument that the piece itself tunes to other keys: it is held against
// the key and the chords by what it sounds, and what is wrong with it is told
// by the keys that are written.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { pitchName } from '../music'
import { type PartHeard } from '../report/harmony-scene'
import { BEAT, partKnown, sampled, timeOf, type Told, toldOf } from './harmony-support'
import { CHORDS, LOW } from './pedal-support'

describe('an instrument that the piece itself tunes', () => {
  /** Plucked strings under a chord, on a key as it is written and a half step under it as it is heard. */
  const playedWith = (
    chord: string,
    keys: string,
    params: JsonObject,
    { key = 53, beats = 8, more = {} }: { key?: number; beats?: number; more?: JsonObject } = {},
  ): Promise<Told> => {
    const strings = `${pitchName(key)}:${beats}${beats < 8 ? ` r:${8 - beats}` : ''}`
    const heard: PartHeard = {
      ...partKnown('strings', [[key - 1, 0, beats]], timeOf(chord)),
      adds: [{ what: 'moved', by: -1, beside: 0, share: 1 }],
      added: [{ atSec: 0, durSec: BEAT * beats, note: key - 1, key, what: 'moved' }],
    }
    return toldOf(
      {
        parts: { strings: { sound: 'my-strings', params }, keys: { sound: 'tine-piano' } },
        sections: { A: { bars: 2, chords: chord, play: { strings, keys } } },
        ...more,
      },
      { strings: heard },
      sampled(),
    )
  }
  const toldWith = async (chord: string, keys: string, params: JsonObject): Promise<string[]> => {
    const { problems } = await playedWith(chord, keys, params)
    return problems.map(({ code, said, how }) => `${code}: ${said}. ${how}`)
  }

  it('is meant to sound other keys than are written', async () => {
    expect(await toldWith('C | C', '[G4 C5]:8', { tune: -1 })).toEqual([])
    // It is not where the piece says nothing of it, or asks for another height than is heard.
    const strange = [
      'unwritten_notes: "strings" sounds 1 half step under its keys: E3 where F3 is written. Write the notes of "strings" 1 semitone up, or give it another sound',
    ]
    expect(await toldWith('C | C', '[G4 C5]:8', {})).toEqual(strange)
    expect(await toldWith('C | C', '[G4 C5]:8', { tune: 2 })).toEqual(strange)
  })

  it('is in the key by what it sounds, and called by what is written', async () => {
    // Each is over before it is heard to be wrong, so that nothing but the notes can tell of it.
    const inE = async (key: number, params: JsonObject): Promise<string[]> => {
      const { slips } = await playedWith('E | E', '[G#4 B4]:8', params, {
        ...{ key, beats: 0.25, more: { key: 'E major' } },
      })
      return slips.map(({ code, said }) => `${code}: ${said}`)
    }
    const isOutside = (note: string): string =>
      `wrong_notes: one note is outside both the chord and the key: ${note} over E ("strings" in A, bar 1, beat 1)`
    // It sounds the E of the chord where F is written, and an F where that is F sharp.
    expect(await inE(53, { tune: -1 })).toEqual([])
    expect(await inE(54, { tune: -1 })).toEqual([isOutside('F#3')])
    // Where the piece does not tune it so that is told, and the notes are what they are.
    expect(await inE(53, {})).toEqual([isOutside('F3')])
  })

  it('rubs as any other part does, and is told by the key that would fit', async () => {
    // The key of E3 sounds an E flat here, and that of G flat 3 an F.
    expect(await toldWith('F7 | F7', '[Eb4 F4]:8', { tune: -1 })).toEqual([
      'clash: "strings" rubs with "keys": E3 beside Eb4, a major seventh apart, for 8 beats in A, bar 1, beat 1 (0:00). Write E3 or Gb3 for F3 in A, bar 1, beat 1',
    ])
  })
})

describe('the low notes of an instrument that the piece tunes', () => {
  /** What the notes alone are told of, where an ear says so much of how far they are moved. */
  const slipsOf = async (
    strings: string,
    part: JsonObject,
    { chords = CHORDS, moved }: { chords?: string; moved?: number } = {},
  ): Promise<string[]> => {
    const heard: PartHeard = {
      ...partKnown('strings', [], timeOf(chords)),
      adds: moved === undefined ? [] : [{ what: 'moved', by: moved, beside: 0, share: 1 }],
    }
    const { slips } = await toldOf(
      {
        parts: { strings: { sound: 'my-strings', ...part } },
        sections: { A: { bars: 4, chords, play: { strings } } },
      },
      { strings: heard },
      sampled(),
    )
    return slips.map(({ code, said }) => `${code}: ${/: (.*\))\. /.exec(said)?.[1] ?? ''}`)
  }
  const octaveUp = (notes: string): string =>
    notes.replace(/([A-G])(\d)/g, (_, tone, octave) => `${tone}${Number(octave) + 1}`)
  const THIRDS = '[C2 E2]:4 | [F2 A2]:4 | [G2 B2]:4 | [C2 E2]:4'

  // An octave of a key is all partials of that key, so that no ear can tell of it.
  it('are where an octave puts them, for the chord that they ring on into', async () => {
    const pedal = 'down'
    const under = (octave: number): string =>
      `muddy_pedal: C${octave} and F${octave} under G (A, bar 3, beat 1) and F${octave} under C (A, bar 4, beat 1)`
    expect(await slipsOf(LOW, { pedal })).toEqual([under(2)])
    expect(await slipsOf(LOW, { pedal, params: { tune: 12 } })).toEqual([])
    expect(await slipsOf(octaveUp(LOW), { pedal })).toEqual([])
    expect(await slipsOf(octaveUp(LOW), { pedal, params: { tune: -12 } })).toEqual([under(3)])
  })

  it('are where an octave puts them, for a third between two of them', async () => {
    const low = ['low_thirds: ']
    expect(await slipsOf(THIRDS, {})).toEqual(low)
    expect(await slipsOf(THIRDS, { params: { tune: 12 } })).toEqual([])
    expect(await slipsOf(octaveUp(THIRDS), {})).toEqual([])
    expect(await slipsOf(octaveUp(THIRDS), { params: { tune: -12 } })).toEqual(low)
  })

  it('ring on into the chord that is heard, and are called by the keys that are written', async () => {
    // A fourth up the key of C2 sounds an F and that of F2 a B flat, and neither is in the chord of C.
    const chords = '| F | Bb | C | F |'
    const tuned = { pedal: 'down', params: { tune: 5 } }
    expect(await slipsOf(LOW, tuned, { chords, moved: 5 })).toEqual([
      'muddy_pedal: C2 and F2 under C (A, bar 3, beat 1) and F2 under F (A, bar 4, beat 1)',
    ])
  })
})
