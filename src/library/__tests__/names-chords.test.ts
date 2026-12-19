// Chords in a path: the 7 or the 9 of one is no octave, a loop of them in a pack of house or
// techno is found as stabs are, and what a file was packed for is no way that it sounds.

import { describe, expect, it } from 'vitest'

import { readName } from '../names'
import { searchLibrary } from '../search'
import { type LibrarySound } from '../types'
import { madeSound, type Making } from './made-sounds'

const midi = (path: string): number | null => readName(path).note?.value.midi ?? null
const tags = (path: string): readonly string[] => readName(path).tags

const libraryOf = (...sounds: readonly LibrarySound[]) => ({
  ...{ sounds: () => sounds, instruments: () => [] },
  get: (id: string) => sounds.find((one) => one.id === id),
})

describe('a 7 or a 9 behind the letter of a note', () => {
  it.each([
    // The name or a folder says that it is a chord.
    'Copper Keys/Chords/C7.wav',
    'Copper Keys/Chords/Slow/xy_G9_2.wav',
    'Copper Keys/Slow Chord C7.wav',
    'Copper Keys/C7 Chord 3.wav',
    'Copper Keys/F#9 chords.wav',
    // A sign follows.
    'Copper Keys/E7#9.wav',
    'Copper Keys/E7(b9) 3.wav',
  ])('is that of a chord in %s', (path) => {
    expect(midi(path)).toBeNull()
  })

  it.each([
    ['Copper Keys/C7.wav', 96],
    ['Copper Bells/xy_G9_2.wav', 127],
    // No other number is that of a chord there.
    ['Copper Keys/Chords/C3.wav', 48],
    ['Copper Keys/Chords/A4.wav', 69],
  ])('is an octave in %s', (path, note) => {
    expect(midi(path)).toBe(note)
  })

  it('leaves the files of a set their notes', () => {
    const set = [2, 3, 4, 5, 6, 7].map((octave) => midi(`Copper Organ/Organ C${octave}.wav`))
    expect(set).toEqual([36, 48, 60, 72, 84, 96])
  })

  it('is the note all the same where the sound has it', () => {
    const at = (value: number) =>
      madeSound('Copper Keys/Chords/C7.wav', {
        heard: { tonal: 0.99, onsetsSec: [0.01], pitch: { value, sure: 0.9 } },
      }).note?.value
    expect(at(96)).toBe(96)
  })
})

describe('a loop of chords that nobody says what plays', () => {
  const round: Making = { seconds: 8, heard: { loop: { value: true, sure: 0.9 } } }

  it('is found by "stabs" in a pack of house or techno, by a tag', () => {
    for (const path of [
      'Copper Deep House/Chord Loops/CDH_120_Am_Lantern.wav',
      'Copper Techno/Loops/CT_Chord_Loop_128_Lantern_Am.wav',
    ]) {
      const { family, tags: all } = madeSound(path, round)
      expect(family).toMatchObject({ value: 'synth', from: 'name' })
      expect(all).toEqual(expect.arrayContaining(['chord', 'stab']))
    }
  })

  it('has no such tag in another pack, on what is struck once, or on an instrument', () => {
    const tagsOf = (path: string, making: Making = round) => madeSound(path, making).tags
    expect(tagsOf('Copper Hills/Chord Loops/CH_120_Am_Lantern.wav')).not.toContain('stab')
    expect(tagsOf('Copper Deep House/One Shots/CDH_Chord_Am.wav', {})).not.toContain('stab')
    expect(tagsOf('Copper Deep House/Chord Loops/CDH_120_Am_Piano.wav')).not.toContain('stab')
    const corrections = [{ by: 'person', family: 'strings' }] as const
    const said = tagsOf('Copper Deep House/Chord Loops/CDH_120_Am_Birch.wav', {
      ...{ ...round, corrections },
    })
    expect(said).not.toContain('stab')
  })

  it('comes for chords, chord loops and stabs', () => {
    const library = libraryOf(
      madeSound('Copper Deep House/Chord Loops/CDH_120_Am_Lantern.wav', { ...round, number: 1 }),
      madeSound('Copper Deep House/Synth Loops/CDH_120_Am_Birch.wav', { ...round, number: 2 }),
      madeSound('Copper Deep House/Drum Loops/CDH_120_Cedar.wav', { ...round, number: 3 }),
    )
    for (const text of ['chords', 'chord loop', 'stabs']) {
      const [first] = searchLibrary(library, { text, loop: true }).hits
      expect(first.entry.name).toBe('CDH_120_Am_Lantern')
      expect(first.meets).toBeGreaterThan(0.5)
    }
  })
})

describe('a chord stab where only loops of chords are there', () => {
  const round: Making = { seconds: 8, heard: { loop: { value: true, sure: 0.9 } } }
  const library = libraryOf(
    madeSound('Copper Hills/Chord Loops/CH_120_Am_Lantern.wav', { ...round, number: 1 }),
    madeSound('Copper Hills/Pads/CH_120_Am_Birch_Chords.wav', { ...round, number: 2 }),
    madeSound('Copper Hills/Strings/CH_Cello_Chord_Cedar.wav', { number: 3 }),
    madeSound('Copper Hills/Synths/CH_120_Am_Alder.wav', { ...round, number: 4 }),
  )

  it('is answered with those that are played on keys, as near to it and no more', () => {
    const { hits } = searchLibrary(library, { text: 'chord stab' })
    const first = hits.slice(0, 2).map(({ entry }) => entry.name)
    expect(first.sort()).toEqual(['CH_120_Am_Birch_Chords', 'CH_120_Am_Lantern'])
    for (const { meets, why } of hits.slice(0, 2)) {
      expect(meets).toBeGreaterThanOrEqual(0.5)
      expect(meets).toBeLessThan(0.7)
      expect(why.join(', ')).toContain('chord')
    }
    // What is bowed is none, and a synth that nobody says plays chords is none.
    for (const { meets } of hits.slice(2)) expect(meets).toBeLessThan(0.5)
  })

  it('is no answer to a stab that nobody asks to be a chord', () => {
    const { hits } = searchLibrary(library, { text: 'stab' })
    for (const { meets } of hits) expect(meets).toBeLessThan(0.5)
  })
})

describe('the word for a kind of file', () => {
  it.each([
    'Copper House - ACID WAV',
    'WAV_ACID_Copper',
    'Copper_-_Acid_Wav',
    'Copper Acid Rex',
    'Copper AIFF ACID',
    'Copper ACID Loops',
  ])('is no style of what lies in "%s"', (folder) => {
    const path = `${folder}/Drums/Copper_Bass_120_Lantern.wav`
    expect(tags(path)).not.toContain('acid')
    const library = libraryOf(
      madeSound(path, { seconds: 8 }),
      madeSound('Copper Lines/Bass Cedar.wav', { seconds: 8, number: 1 }),
    )
    const { hits, unused } = searchLibrary(library, { text: 'acid bass' })
    expect(unused).toEqual(['acid'])
    expect(hits.every(({ called }) => !called.includes('acid'))).toBe(true)
  })

  it.each([
    'Copper Acid/Bass_120_Lantern.wav',
    'Copper Acid House/WAV/Bass_120_Lantern.wav',
    'Copper Acid Loops/Bass_120_Lantern.wav',
    'Copper/Acid Bass_120_Lantern.wav',
  ])('is one elsewhere: %s', (path) => {
    expect(tags(path)).toContain('acid')
  })
})
