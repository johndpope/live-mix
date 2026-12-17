// What the letters and the numbers of a path are taken for, and what the sound is taken for by
// that: a pack that is called as a note is, a chord that is written as one, a machine that has
// a number for a name, a hiss that is none, and a file that was filed under what its name says.

import { describe, expect, it } from 'vitest'

import { keyName } from '../entry'
import { readName } from '../names'
import { searchLibrary } from '../search'
import { type HeardSound } from '../types'
import { type Making, madeSound } from './made-sounds'

/** A loop of sixteen beats at 120, heard as a beat, as whatever is played in time is. */
const round = (heard: Partial<HeardSound> = {}): Making => ({
  seconds: 8,
  heard: {
    ...{ loop: { value: true, sure: 0.98 }, family: { value: 'beat', sure: 0.7 } },
    tempo: { value: { bpm: 120, beats: 16 }, sure: 0.75 },
    onsetsSec: Array.from({ length: 32 }, (_, i) => i / 4),
    ...heard,
  },
})

describe('a machine of drums with a number for a name', () => {
  // Its bass drum rings, so that a key was heard in it.
  const heard = round({
    ...{ tonal: 0.76, key: { value: { root: 9, mode: 'minor' }, sure: 0.4 } },
  })

  it.each(['TR-707', 'TR 606', 'tr505', 'TR_626', 'TR-727', 'TR-909'])(
    'is one in a folder that is called %s',
    (machine) => {
      const { family, key } = madeSound(`Copper/${machine} LOOPS 120/xy_loop23.wav`, heard)
      expect(family.value).toBe('beat')
      expect(key).toBeNull()
    },
  )

  it('is none where the number counts the sounds', () => {
    const { family } = madeSound('Copper/Lantern Loops 120/xy_707loop23.wav', heard)
    expect(family.value).toBe('unknown')
  })
})

describe('the code of a pack that is written as a note is', () => {
  const heard = round({
    ...{ tonal: 0.86, key: { value: { root: 5, mode: 'major' }, sure: 0.59 } },
  })

  it('is no note of what has its key beside its tempo', () => {
    const folder = 'COPPER_SOUL_2/DS3_WAV_LPS/DS3_MUSIC_LPS'
    // The letter behind the tempo, and not the one that the pack is marked with.
    expect(readName(`${folder}/DS3_120_C_High_Lantern_a.wav`).note?.value).toEqual({
      ...{ pitchClass: 0, midi: null },
    })
    const { note, key } = madeSound(`${folder}/DS3_120_C_High_Lantern_a.wav`, heard)
    expect(note).toBeNull()
    expect(key && keyName(key.value)).toBe('C major')
  })

  it('is the note of what lies in a folder for that note', () => {
    for (const path of ['Copper Bass/A2/A2_lantern_01', 'Copper Bass/A2 Soft/A2_lantern_01']) {
      expect(readName(`${path}.wav`).note?.value.midi).toBe(45)
    }
  })
})

describe('a chord that is written as a note with an octave is', () => {
  it.each([
    ['G9SUS4', 7],
    ['A7sus4', 9],
    ['D9add13', 2],
    ['E7dim', 4],
    ['C6maj', 0],
  ])('has no note in %s', (chord, root) => {
    // The ear hears the chord, which begins on the letter.
    const key = { value: { root, mode: 'major' }, sure: 0.45 } as const
    const { note } = madeSound(`Copper Guitars/chords/xy_guit_chord_${chord}.wav`, {
      ...{ seconds: 6, heard: { tonal: 0.99, onsetsSec: [0.01], key } },
    })
    expect(note).toBeNull()
  })

  it('leaves the notes that are joined to a code', () => {
    const making = { heard: { tonal: 0.99, pitch: { value: 28, sure: 0.9 } } } as const
    expect(madeSound('Copper Bass/xy_1E1X04.wav', making).note?.value).toBe(28)
  })
})

describe('what has nearly all of its sound in the highest third', () => {
  const kit = 'Copper Kits/120_lantern_Bm'
  const top = (tonal: number, shares: HeardSound['shares']) =>
    madeSound(`${kit}/xy_kit120_lantern_top2.wav`, round({ tonal, shares, pitch: null, key: null }))

  it('is metal, and no tone, however little of it is noise', () => {
    const { family, key } = top(0.78, [0, 0.001, 0.134, 0.865])
    expect(family.value).toBe('beat')
    expect(key).toBeNull()
  })

  it('has one where more of it lies lower', () => {
    const { family, key } = top(0.78, [0, 0.3, 0.5, 0.2])
    expect(family.value).toBe('unknown')
    expect(key && keyName(key.value)).toBe('B minor')
  })
})

describe('what a program filed under the last word of its name', () => {
  const filed = (path: string, kinds: readonly string[]) =>
    madeSound(path, { ...round(), facts: { beats: 16, kinds } }).family.value

  it('is that, though the word before it is one for a voice', () => {
    expect(filed('Copper House/Lantern Shout Synth.caf', ['Synthesizer', 'Keyboards'])).toBe(
      'synth',
    )
    expect(filed('Copper House/Lantern Chant Pad.caf', ['Pad'])).toBe('pad')
  })

  it('is the voice where the name says nothing else', () => {
    expect(filed('Copper House/Lantern Chant.caf', ['Synthesizer', 'Keyboards'])).toBe('voice')
  })
})

describe('the sea', () => {
  const sounds = ['Lantern Street 03', 'Lantern Rain 04', 'Lantern Beach 02'].map((name, number) =>
    madeSound(`Field Recordings/${name}.wav`, {
      ...{ number, seconds: 40, heard: { family: { value: 'ambience', sure: 0.4 } } },
    }),
  )
  const library = {
    ...{ sounds: () => sounds, instruments: () => [] },
    get: (id: string) => sounds.find((one) => one.id === id),
  }

  it.each(['ocean waves', 'sea', 'the seashore', 'surf'])('is found at a beach by "%s"', (text) => {
    const { hits } = searchLibrary(library, { text, limit: 5 })
    expect(hits.at(0)?.entry.name).toBe('Lantern Beach 02')
    // And as what was asked for, not as the nearest to it that there is.
    expect(hits.at(0)?.meets).toBeGreaterThan(0.6)
  })
})
