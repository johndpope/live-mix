// What a sound itself has a say in, and what it has none in: a mix that has a tone and a key
// is no beat, a swell that is over in a moment is no riser, and one note is no loop and in no key.

import { describe, expect, it } from 'vitest'

import { keyName } from '../entry'
import { type HeardSound, type LibrarySound } from '../types'
import { type Making, madeSound } from './made-sounds'

const strokes = (count: number, seconds: number): number[] =>
  Array.from({ length: count }, (_, i) => (i * seconds) / count)

/** Sixteen bars at 120 that are heard as a beat, as whatever is played in time is. */
const mix = (tonal: number, more: Partial<HeardSound> = {}): Making => ({
  seconds: 32,
  heard: {
    tonal,
    loop: { value: true, sure: 0.95 },
    tempo: { value: { bpm: 120, beats: 64 }, sure: 0.75 },
    onsetsSec: strokes(120, 32),
    family: { value: 'beat', sure: 0.9 },
    ...more,
  },
})

const told = ({ family, loop, tempo, key, note }: LibrarySound) => ({
  family: family.value,
  loop: loop.value,
  tempo: tempo?.value ?? null,
  key: key && keyName(key.value),
  note: note?.value ?? null,
})

describe('what is heard as a beat and has a tone and a key', () => {
  const kit = 'Copper Kits/120_lantern_Bm'

  it('is no beat, and keeps the key of the kit that it lies in', () => {
    const music = { family: 'unknown', loop: true, tempo: 120, key: 'B minor', note: null }
    for (const name of ['xy_kit120_lantern_full', 'xy_kit120_lantern_thnd', 'Lantern Mix']) {
      expect(told(madeSound(`${kit}/${name}.wav`, mix(0.7)))).toEqual(music)
    }
    // A key or a note that was heard in it is a tone.
    const key = { value: { root: 6, mode: 'minor' }, sure: 0.45 } as const
    expect(told(madeSound(`${kit}/Lantern Mix.wav`, mix(0.4, { key })))).toEqual(music)
  })

  it('is no beat where its own name or its file gives it the key', () => {
    const named = told(madeSound('Copper Pack/xy_120_F#_lantern.wav', mix(0.7)))
    expect(named).toMatchObject({ family: 'unknown', key: 'F# major' })
    const facts = { key: { root: 9, mode: 'minor' }, tempo: 120 } as const
    const filed = told(madeSound('Copper Pack/xy_lantern_9.wav', { ...mix(0.7), facts }))
    expect(filed).toMatchObject({ family: 'unknown', key: 'A minor' })
  })

  it('is one where it has no tone, and the key of the kit is none of its own', () => {
    expect(told(madeSound(`${kit}/xy_kit120_lantern_prt.wav`, mix(0.2)))).toMatchObject({
      ...{ family: 'beat', key: null },
    })
  })

  it('may be drums that ring where nothing gives it a key', () => {
    const { family, key } = madeSound('Copper Kits/120_lantern/xy_lantern_prt.wav', mix(0.9))
    expect(family.value).toBe('beat')
    // Under .6 it is told with a "perhaps".
    expect(family.sure).toBeLessThan(0.6)
    expect(key).toBeNull()
  })

  it('is one where its name or its folder says that it is of drums', () => {
    for (const path of [`${kit}/xy_120_lantern_drums`, 'Drum Loops/lantern_120_Bm/xy_lantern_9']) {
      expect(told(madeSound(`${path}.wav`, mix(0.8)))).toMatchObject({ family: 'beat', key: null })
    }
  })
})

describe('the top of a groove', () => {
  const top = (folder: string, tonal: number) =>
    told(madeSound(`Copper Pack/${folder}/lantern_122_Cm/xy122_lantern_top.wav`, mix(tonal)))

  it('is of drums where a folder says so, or where it has no tone', () => {
    expect(top('Drum Loops', 0.7)).toMatchObject({ family: 'beat', key: null })
    expect(top('Music Loops', 0.2)).toMatchObject({ family: 'beat', key: null })
    expect(top('Loops', 0.2)).toMatchObject({ family: 'beat', key: null })
  })

  it('is what plays on top of the music where it has a tone, and in its key', () => {
    expect(top('Music Loops', 0.7)).toMatchObject({ family: 'unknown', key: 'C minor' })
    expect(top('Loops', 0.7)).toMatchObject({ family: 'unknown', key: 'C minor' })
  })

  it('is of drums whatever tone it has where the word can be for nothing else', () => {
    for (const name of ['xy122_lantern_tops', 'xy122_lantern_top_loop', 'xy122_lantern_topper']) {
      expect(madeSound(`Copper Pack/Loops/${name}.wav`, mix(0.7)).family.value).toBe('beat')
    }
  })
})

describe('what an instrument does by its name alone', () => {
  const is = (path: string, seconds: number) =>
    madeSound(`Copper Pack/${path}.wav`, { seconds, heard: { loop: { value: false, sure: 0.9 } } })
      .family.value

  it('leads up to something where it lasts, and is a note of that instrument where it does not', () => {
    // A bar at 120 lasts two seconds.
    expect(is('One Shots/Horn Rise 3', 1.5)).toBe('brass')
    expect(is('One Shots/Horn Rise 3', 4)).toBe('riser')
    expect(is('Synth Fall 3', 0.8)).toBe('synth')
    expect(is('Synth Fall 3', 2.5)).toBe('fall')
    expect(is('Guitar Sweep 3', 1)).toBe('guitar')
  })

  it('is what it says, however short that is, among effects or by a word for nothing else', () => {
    expect(is('FX/Horn Rise 3', 1.5)).toBe('riser')
    expect(is('Sweep/xy_Sweep_Male_3', 1.5)).toBe('whoosh')
    expect(is('Horn Riser 3', 1.5)).toBe('riser')
    expect(is('Reverse Cymbal 3', 1.5)).toBe('riser')
  })
})

describe('one note', () => {
  const once = (more: Partial<HeardSound>): Making => ({
    seconds: 6.34,
    heard: { loop: { value: true, sure: 0.53 }, onsetsSec: [0], tonal: 0.9, ...more },
  })
  // The overtones of a note are a major chord on it.
  const asChord = { key: { value: { root: 4, mode: 'major' }, sure: 0.71 } } as const
  const asNote = { pitch: { value: 28.2, sure: 0.8 } }
  const coded = 'Copper Sampler/Old Upright Bass/QBRNTO2E1R03.wav'

  it('is no loop and has no key, by the letter that is joined to the codes of its name', () => {
    for (const heard of [asChord, asNote]) {
      expect(told(madeSound(coded, once(heard)))).toEqual({
        ...{ family: 'bass', loop: false, tempo: null, key: null, note: 28 },
      })
    }
  })

  it('is not read in such a code where another was heard', () => {
    const other = once({ pitch: { value: 31, sure: 0.8 } })
    expect(told(madeSound(coded, other)).note).toBe(31)
    expect(madeSound(coded, once({ key: { value: { root: 7, mode: 'major' }, sure: 0.71 } })).note)
      // Nothing else says that it has one.
      .toBeNull()
  })

  it('is no loop for a guess where it is struck once and nothing says that it goes round', () => {
    const heard = { ...asNote, loop: { value: true, sure: 0.55 } }
    expect(madeSound('Copper Lantern 3.wav', once(heard)).loop.value).toBe(false)
    expect(madeSound('Copper Loops/Lantern 3.wav', once(heard)).loop.value).toBe(true)
    // Nor where that was heard clearly, or where it is several notes.
    const clear = { ...asNote, loop: { value: true, sure: 0.8 } }
    expect(madeSound('Copper Lantern 3.wav', once(clear)).loop.value).toBe(true)
    const line = { ...heard, onsetsSec: strokes(9, 6) }
    expect(madeSound('Copper Lantern 3.wav', once(line)).loop.value).toBe(true)
  })

  it('is what is struck on bars, whatever key its overtones are heard in', () => {
    const heard = { loop: { value: false, sure: 0.75 }, ...asChord }
    const key = (path: string) => madeSound(path, { seconds: 0.6, heard }).key
    expect(key('Copper Pack/Percussion/xy_percussion_low_glock.wav')).toBeNull()
    expect(key('Copper Pack/Slow Bell 3.wav')).toBeNull()
    expect(key('Copper Pack/Glock Chord E.wav')?.value.root).toBe(4)
    expect(key('Copper Pack/Slow Piano 3.wav')?.value.root).toBe(4)
  })
})

describe('a letter that stands alone in the name of what is played once', () => {
  const making = (value: number, sure = 0.8): Making => ({
    seconds: 1.2,
    heard: { loop: { value: false, sure: 0.9 }, pitch: { value, sure } },
  })
  const note = (path: string, heard: Making) => madeSound(path, heard).note

  it('is its note where that is the note that was heard', () => {
    const path = 'Copper Pack/Bass Hits/XY_QRK_F_Bass_Hit_4.wav'
    expect(note(path, making(29.1))?.value).toBe(29)
    // It is surer for that than the ear alone.
    const alone = note('Copper Pack/Bass Hits/XY_QRK_Bass_Hit_4.wav', making(29.1))?.sure ?? 1
    expect(note(path, making(29.1))?.sure).toBeGreaterThan(alone)
  })

  it('is a letter as any other where another note was heard, or none', () => {
    const path = 'Copper Pack/Bass Hits/XY_QRK_F_Bass_Hit_4.wav'
    expect(note(path, making(32))).toEqual(
      note('Copper Pack/Bass Hits/XY_QRK_Bass_Hit_4.wav', making(32)),
    )
    expect(madeSound(path, { seconds: 1.2 }).note).toBeNull()
    expect(note('Copper Pack/Bass Hits/XY_Part_F_Bass_Hit_4.wav', making(29.1))?.from).toBe('sound')
  })
})

describe('the key of a folder', () => {
  const key = (name: string, heard: Partial<HeardSound> = {}) => {
    const sound = madeSound(`Copper Kits/lantern_122_Cm/${name}.wav`, mix(0.9, heard))
    return sound.key && keyName(sound.key.value)
  }
  const other = { key: { value: { root: 1, mode: 'major' }, sure: 0.6 } } as const

  it('stands against another letter in a name, which says what is played there', () => {
    expect(key('xy122_lantern_strings_C#', other)).toBe('C minor')
    expect(key('xy122_lantern_strings_C#')).toBe('C minor')
  })

  it('does not where that letter is by the tempo of the name, as a key is', () => {
    expect(key('xy_122_C#_lantern_strings', other)).toBe('C# major')
  })
})

describe('what is sung', () => {
  const filed = (kind: string, name: string) =>
    madeSound(`Copper Loops/${name}.wav`, {
      ...{ facts: { kinds: [kind], tempo: 100, beats: 16 }, seconds: 9.6 },
    }).family.value

  it('is a voice where its file is filed under what plays there', () => {
    expect(filed('Strings', 'Night Chant Lantern 01')).toBe('voice')
    expect(filed('Guitars', 'Old Speech 01')).toBe('voice')
  })

  it('is no voice for a word of its title, nor where it is filed under what nobody sings to', () => {
    expect(filed('Strings', 'Hey Lantern 01')).toBe('strings')
    expect(filed('Sound Effects', 'Night Chant Lantern 01')).toBe('effect')
  })
})
