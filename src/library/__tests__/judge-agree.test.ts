// What a sound itself has a say in, and what it has none in: a mix that has a tone and a key
// is no beat, a swell that is over in a moment is no riser, and one note is no loop and in no key.

import { describe, expect, it } from 'vitest'

import { keyName, rootName } from '../entry'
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

const told = ({ family, loop, tempo, key, keyRoot, note }: LibrarySound) => ({
  family: family.value,
  loop: loop.value,
  tempo: tempo?.value ?? null,
  key: keyRoot ? rootName(keyRoot.value) : key && keyName(key.value),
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
    expect(named).toMatchObject({ family: 'unknown', key: 'F#, major or minor not heard' })
    const facts = { key: { root: 9, mode: 'minor' }, tempo: 120 } as const
    const filed = told(madeSound('Copper Pack/xy_lantern_9.wav', { ...mix(0.7), facts }))
    expect(filed).toMatchObject({ family: 'unknown', key: 'A minor' })
  })

  it('is no beat where a folder of music has the key, or the kit no more than a letter for it', () => {
    const inFolder = told(madeSound('Copper Loops in Am/xy_lantern_9.wav', mix(0.7)))
    expect(inFolder).toMatchObject({ family: 'unknown', key: 'A minor' })
    const inKit = told(madeSound('Copper Kits/Lantern_B_120/xy_lantern_9.wav', mix(0.7)))
    expect(inKit).toMatchObject({ family: 'unknown', key: 'B, major or minor not heard' })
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
    // What was heard bears that out as well where the drums ring.
    const key = { value: { root: 6, mode: 'minor' }, sure: 0.6 } as const
    const beat = (heard: Making) => madeSound('Drum Loops/xy_lantern_9.wav', heard).family
    expect(beat(mix(0.8, { key }))).toEqual(beat(mix(0.2)))
  })

  it('is what its name says where that can be a title, and all of a kit that is named', () => {
    const lows = { shares: [0.5, 0.3, 0.15, 0.05] } as const
    const key = { value: { root: 6, mode: 'minor' }, sure: 0.6 } as const
    const is = (path: string, making: Making) => madeSound(`${path}.wav`, making).family.value
    // A bass drum plays in drums that are called after the rain, and a bass in music that is.
    expect(is('Copper Loops/Rain Lantern', mix(0.2, lows))).toBe('beat')
    expect(is('Copper Loops/Rain Lantern', mix(0.7, { ...lows, key }))).toBe('ambience')
    expect(is('Copper Pack/Brush Kit Ride 120', mix(0.7, { ...lows, key }))).toBe('beat')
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

  it('is one of its drums where a hit of it lies among drums, and rings', () => {
    const rings: Making = {
      seconds: 1.5,
      heard: { tonal: 0.9, onsetsSec: [0], family: { value: 'stab', sure: 0.4 } },
    }
    const hit = (folder: string) => madeSound(`${folder}/Lantern Top 3.wav`, rings).family.value
    expect(hit('Copper Pack/Drums')).toBe('hat')
    expect(hit('Copper Pack/One Shots')).toBe('stab')
  })

  it('is of drums whatever tone it has where the word can be for nothing else', () => {
    for (const name of ['xy122_lantern_tops', 'xy122_lantern_top_loop', 'xy122_lantern_topper']) {
      expect(madeSound(`Copper Pack/Loops/${name}.wav`, mix(0.7)).family.value).toBe('beat')
    }
  })
})

describe('what an instrument does by its name alone', () => {
  const is = (path: string, seconds: number, heard: Partial<HeardSound> = {}) =>
    madeSound(`Copper Pack/${path}.wav`, {
      ...{ seconds, heard: { loop: { value: false, sure: 0.9 }, ...heard } },
    }).family.value

  it('leads up to something where it lasts, and is a note of that instrument where it does not', () => {
    // A bar at 120 lasts two seconds.
    expect(is('One Shots/Horn Rise 3', 1.5)).toBe('brass')
    expect(is('One Shots/Horn Rise 3', 4)).toBe('riser')
    expect(is('Synth Fall 3', 0.8)).toBe('synth')
    expect(is('Synth Fall 3', 2.5)).toBe('fall')
    expect(is('Guitar Sweep 3', 1)).toBe('guitar')
  })

  it('lasts for a bar at the tempo that its name has', () => {
    // A bar lasts 1.875 s at 128, and 3 s at 80.
    expect(is('One Shots/Horn Rise 128bpm', 1.875)).toBe('riser')
    // Whoever cuts a file takes off a little.
    expect(is('One Shots/Horn Rise 128bpm', 1.86)).toBe('riser')
    expect(is('One Shots/Horn Rise 128bpm', 1.8)).toBe('brass')
    expect(is('One Shots/Horn Rise 80bpm', 2.5)).toBe('brass')
    expect(is('One Shots/Horn Rise 80bpm', 3)).toBe('riser')
  })

  it('leads up to something in a folder of what plays it where that is heard as well', () => {
    const rises = { family: { value: 'riser', sure: 0.25 } } as const
    const path = 'brass/stabs/xy_brass_rise_G'
    expect(is(path, 8, rises)).toBe('riser')
    expect(is('Synths/Synth Rise 8 Bars 128', 15, rises)).toBe('riser')
    // Over in a moment it is a note, and one that lasts and does not rise is held.
    expect(is(path, 1.5, rises)).toBe('brass')
    expect(is(path, 8, { family: { value: 'pad', sure: 0.3 } })).toBe('brass')
    // No name says of these that they rise: a lift is more often a word of a title.
    expect(is('brass/stabs/xy_brass_G', 8, rises)).toBe('brass')
    expect(is('Strings/String Lift 3', 8, rises)).toBe('strings')
    // And drums that lead up to something are those drums, as the ones that build up are.
    const clearly = { family: { value: 'riser', sure: 0.6 } } as const
    expect(is('Snares/Snare Rise 3', 8, clearly)).toBe('snare')
  })

  it('is no question where its folder has another title', () => {
    expect(is('Old Synth Alien/Old Synth Alien C1', 0.6)).toBe('synth')
    expect(is('Textures/Guitar Lantern 3', 0.6)).toBe('guitar')
  })

  it('is what it says, however short that is, among effects or by a word for nothing else', () => {
    expect(is('FX/Horn Rise 3', 1.5)).toBe('riser')
    expect(is('Sweep/xy_Sweep_Male_3', 1.5)).toBe('whoosh')
    expect(is('Horn Riser 3', 1.5)).toBe('riser')
    expect(is('Reverse Cymbal 3', 1.5)).toBe('riser')
  })
})

describe('what lies among hits', () => {
  // A hit with its echo is heard as so many strokes, and those in time as a beat.
  const echoes: Making = {
    seconds: 3,
    heard: {
      ...{ tonal: 0.3, loop: { value: false, sure: 0.8 }, onsetsSec: [0, 1, 2] },
      family: { value: 'beat', sure: 0.5 },
    },
  }

  it('is no beat for the strokes that are heard in it, with a tempo in its name or without', () => {
    for (const path of ['Hits/Hit 3', 'Hits/Hit 120bpm', 'Lantern Trailer/Hits/Copper 3']) {
      expect(told(madeSound(`${path}.wav`, echoes))).toMatchObject({
        family: 'impact',
        loop: false,
      })
    }
    expect(madeSound('Music Hits/Street 4.wav', echoes).family).toMatchObject({
      ...{ value: 'ambience', from: 'name' },
    })
    expect(told(madeSound('Copper Pack/Hits/Lantern 3.wav', mix(0.3)))).toMatchObject({
      ...{ family: 'impact', loop: false },
    })
  })

  it('can be one where it goes round, and so can what has a hit in its title', () => {
    const lows = mix(0.3, { shares: [0.5, 0.3, 0.15, 0.05] })
    for (const path of ['Radio Hits/Street Loop 3', 'Hits/Loops/Street 3']) {
      expect(told(madeSound(`${path}.wav`, lows))).toMatchObject({ family: 'beat', loop: true })
    }
    expect(madeSound('Copper Pack/Hit The Road.wav', lows).family.value).toBe('beat')
  })
})

describe('a place that is called after an instrument', () => {
  const is = (path: string, tonal: number, heard: Partial<HeardSound> = {}) =>
    madeSound(`Copper Pack/${path}.wav`, {
      ...{ seconds: 60, heard: { loop: { value: false, sure: 0.8 }, tonal, ...heard } },
    }).family.value

  it('is a place in a folder of recordings of such, where nothing in it has a tone', () => {
    expect(is('Field Recordings/Organ Lantern Wind', 0.06)).toBe('ambience')
    expect(is('Ambiences/Bass Rock 3', 0.2)).toBe('ambience')
  })

  it('is the instrument where that is heard, and in any other folder', () => {
    expect(is('Field Recordings/12 Bagpipes Lantern', 0.8)).toBe('winds')
    const pitch = { value: 60, sure: 0.8 }
    expect(is('Field Recordings/Organ Lantern 3', 0.3, { pitch })).toBe('organ')
    expect(is('Organ Lantern Wind', 0.06)).toBe('organ')
    expect(is('Field Recordings/Organs/Organ Lantern 3', 0.06)).toBe('organ')
  })

  it('is the instrument where its name has a key or a note, as no place has', () => {
    expect(is('Ambiences/Violins Lantern 120 Am', 0.2)).toBe('strings')
    expect(is('Field Recordings/Organ Lantern C4', 0.2)).toBe('organ')
    expect(is('Field Recordings/Organ Lantern 96', 0.2)).toBe('ambience')
  })

  it('is what plays where only the title of its pack has such a word, or its name is of no thing', () => {
    expect(is('Quiet Ambience/One Shots/Bass Lantern 3', 0.2)).toBe('bass')
    expect(is('Ambiences/Bass Lantern 3', 0.2)).toBe('ambience')
    expect(is('Ambiences/Pad Lantern 3', 0.2)).toBe('pad')
  })

  it('is no other thing that was recorded there', () => {
    expect(is('Field Recordings/Door Slam 3', 0.06)).toBe('foley')
  })
})

describe('one note', () => {
  const once = (more: Partial<HeardSound>): Making => ({
    seconds: 6.34,
    heard: { loop: { value: true, sure: 0.53 }, onsetsSec: [0], tonal: 0.9, ...more },
  })
  // The overtones of a note are a major chord on it.
  const asChord = { key: { value: { root: 4, mode: 'major' }, sure: 0.71 } } as const
  // Their seventh is no note of the major key on it. Where that is loud the minor key goes better.
  const withSeventh = {
    key: { value: { root: 4, mode: 'minor' }, sure: 0.54 },
    noteShares: [0.02, 0.06, 0.26, 0.01, 0.26, 0.02, 0, 0.04, 0.1, 0, 0.1, 0.13],
  } as const
  const asNote = { pitch: { value: 28.2, sure: 0.8 } }
  const coded = 'Copper Sampler/Old Upright Bass/QBRNTO2E1R03.wav'

  it('is no loop and has no key, by the letter that is joined to the codes of its name', () => {
    for (const heard of [asChord, withSeventh, asNote]) {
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
    // A minor chord is no single note, whatever its lowest is.
    const minor = { key: { value: { root: 4, mode: 'minor' }, sure: 0.71 } } as const
    const thirds = [0, 0, 0, 0, 0.4, 0, 0, 0.3, 0, 0, 0, 0.3]
    for (const chord of [minor, { ...minor, noteShares: thirds }]) {
      // So that is a chord on the letter, and not the note.
      expect(madeSound(coded, once(chord)).note).toBeNull()
    }
  })

  it('is written there with a sign or without, and with the one digit of an octave', () => {
    const note = (letter: string, root: number) => {
      const heard = once({ key: { value: { root, mode: 'major' }, sure: 0.71 } })
      return madeSound(`Copper Sampler/Old Upright Bass/QBRNTO2${letter}R03.wav`, heard).note?.value
    }
    expect(note('F#1', 6)).toBe(30)
    // Two digits count something, and nothing is played as high as the B of a tenth octave.
    expect(note('E03X', 4)).toBeUndefined()
    expect(note('B9', 11)).toBeUndefined()
  })

  it('is one of several where more is played, or where a chord lasts on it', () => {
    const heard = { ...asChord, loop: { value: true, sure: 0.8 }, onsetsSec: strokes(9, 6) }
    expect(madeSound('Sax E4 Lantern.wav', once(heard)).loop.value).toBe(true)
    const minor = { value: { root: 4, mode: 'minor' }, sure: 0.71 } as const
    const pad = told(madeSound('Warm Pad E3.wav', { seconds: 6, heard: { key: minor } }))
    expect(pad).toMatchObject({ key: 'E minor', note: 52 })
    // A piano that is named for a note plays that and no more.
    const piano = told(madeSound('Slow Piano E3.wav', { seconds: 3, heard: asChord }))
    expect(piano).toMatchObject({ key: null, note: 52 })
  })

  it('may be a chord by a letter alone, so that a key that was heard bears it out', () => {
    const key = (sure: number) =>
      madeSound('Slow Piano E.wav', {
        ...{ seconds: 3, heard: { key: { value: asChord.key.value, sure } } },
      }).key
    expect(key(0.71)?.value).toEqual({ root: 4, mode: 'major' })
    expect(key(0.71)?.sure).toBeGreaterThan(key(0.3)?.sure ?? 1)
  })

  it('is no loop for a guess where it is struck once and nothing says that it goes round', () => {
    const heard = { ...asNote, loop: { value: true, sure: 0.55 } }
    expect(madeSound('Copper Lantern 3.wav', once(heard)).loop.value).toBe(false)
    expect(madeSound('Copper Loops/Lantern 3.wav', once(heard)).loop.value).toBe(true)
    // Nor where that was heard clearly, or where it is several notes.
    // A hiss has one stroke too, and is no note.
    const hiss = { loop: { value: true, sure: 0.55 }, tonal: 0.1 }
    expect(madeSound('Copper Lantern 3.wav', once(hiss)).loop.value).toBe(true)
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
    // By the name of a chord it is one as well.
    expect(key('Copper Pack/Vibes Min7 3.wav')?.value.root).toBe(4)
    expect(key('Copper Pack/Slow Piano 3.wav')?.value.root).toBe(4)
    // And what goes round on one note goes round in its key.
    const round = { seconds: 8, heard: { ...asChord, loop: { value: true, sure: 0.8 } } }
    expect(madeSound('Copper Loops/Slow Bass 3.wav', round).key?.value.root).toBe(4)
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
    // And not as sure as by a note with its octave.
    const written = note('Copper Pack/Bass Hits/XY_QRK_Bass_Hit_F1.wav', making(29.1))?.sure ?? 0
    expect(note(path, making(29.1))?.sure).toBeLessThan(written)
  })

  it('is a letter as any other where another note was heard, or none', () => {
    const path = 'Copper Pack/Bass Hits/XY_QRK_F_Bass_Hit_4.wav'
    expect(note(path, making(32))).toEqual(
      note('Copper Pack/Bass Hits/XY_QRK_Bass_Hit_4.wav', making(32)),
    )
    expect(madeSound(path, { seconds: 1.2 }).note).toBeNull()
    // Nor is it one where a word in front of it says what it counts, or where it is two letters.
    for (const name of ['XY_Part_F_Bass_Hit_4', 'XY_Part_F_4_Bass_Hit', 'XY_AM_Bass_Hit_4']) {
      const root = name.includes('AM') ? 33.1 : 29.1
      const plain = note('Copper Pack/Bass Hits/XY_Bass_Hit_4.wav', making(root))
      expect(note(`Copper Pack/Bass Hits/${name}.wav`, making(root))).toEqual(plain)
    }
  })

  it('makes no key of a hit, and none of what goes round', () => {
    const chord = { key: { value: { root: 5, mode: 'major' }, sure: 0.6 } } as const
    const hit = { seconds: 1.2, heard: { loop: { value: false, sure: 0.9 }, ...chord } }
    expect(madeSound('Copper Pack/Bass Hits/XY_QRK_F_Bass_Hit_4.wav', hit).key).toBeNull()
    const line = {
      ...{ loop: { value: true, sure: 0.8 }, pitch: { value: 29.1, sure: 0.8 } },
      onsetsSec: strokes(12, 8),
    }
    const round = madeSound('Copper Loops/XY_QRK_F_Bass_Lantern_4.wav', { seconds: 8, heard: line })
    expect(round.key).toBeNull()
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
    expect(key('xy_122_C#_lantern_strings', other)).toBe('Db major')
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
