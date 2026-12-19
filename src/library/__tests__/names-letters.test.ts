import { describe, expect, it } from 'vitest'
import { readName } from '../names'

const note = (path: string) => readName(path).note?.value ?? null
/** A letter alone, as it is read: with no octave. */
const letter = (pitchClass: number) => ({ pitchClass, midi: null })

describe('the code of a pack that looks like a note', () => {
  it('is none where a folder begins with it and goes on in another way', () => {
    expect(note('Tin Moon/DS6_Wav/DS6_Bass/DS6_104_C_Slow_Bass.wav')).toEqual(letter(0))
    expect(note('DS6_Drums/DS6_Kick_01.wav')).toBeNull()
    expect(note('DS6_Wav/DS6_Slow_Drums.wav')).toBeNull()
    expect(note('DS6 - Tin Moon/DS6 Slow Bass.wav')).toBeNull()
    expect(note('Tin Moon/DS6_Synth/DS6_Slow_Synth.wav')).toBeNull()
    expect(note('DS6_Wav/DS6_Slow_Bass_C3.wav')).toEqual({ pitchClass: 0, midi: 48 })
    // Then the numbers of its name are none of an instrument either.
    const { numbers } = readName('DS6_Keys/DS6_104_Slow_Keys.wav')
    expect(numbers.map(({ value }) => value)).toEqual([104])
  })

  it('is the note where the folder is called by it alone, or by the same words', () => {
    expect(note('Tin Upright/D3/D3_v1.wav')).toEqual({ pitchClass: 2, midi: 50 })
    expect(note('Tin Upright/D3_soft/D3_soft_rr1.wav')).toEqual({ pitchClass: 2, midi: 50 })
    expect(note('Tin Upright/D3_soft/D4_soft_rr1.wav')).toEqual({ pitchClass: 2, midi: 62 })
    expect(note('Tin Upright/Upright_D3.wav')).toEqual({ pitchClass: 2, midi: 50 })
    expect(note('C7 Grand/C7_soft_v2.wav')).toEqual({ pitchClass: 0, midi: 96 })
    expect(note('C7 Grand Soft/C7 Grand Loud.wav')).toEqual({ pitchClass: 0, midi: 96 })
    // Nor is one letter with a number, which is a note wherever the folder goes on.
    expect(note('Tin Cello/A2 Long/A2_Cello_Long_1.wav')).toEqual({ pitchClass: 9, midi: 45 })
    expect(note('Tin Upright/D3 Takes/D3_Piano_v1.wav')).toEqual({ pitchClass: 2, midi: 50 })
    // A key that a folder has as well is no code either.
    expect(readName('DB Minor Loops/DB Minor Bass.wav').key).toEqual({
      value: { root: 1, mode: 'minor' },
      sure: 0.92,
    })
  })

  it('is none where a folder has its number, and words that begin with its letters', () => {
    expect(note('Drift Basin Vol 2/Basses/DB2_Slow_Bass_96_F.wav')).toEqual(letter(5))
    expect(note('Drift Basin Vol 2/DB2_Slow_Bass.wav')).toBeNull()
    expect(note('Drift Basin Vol 3/DB2_Slow_Bass.wav')).toEqual({ pitchClass: 1, midi: 37 })
    expect(note('Deep Cello 2/DS2_Cello_Long.wav')).toEqual({ pitchClass: 3, midi: 39 })
    expect(note('Slow Deep Strings 2/DS2_Cello_Long.wav')).toEqual({ pitchClass: 3, midi: 39 })
  })

  it.each([
    'Tin Cello/CS2/CS2_Cello_Long_1.wav',
    'Tin Cello/CS2 Cello Long/CS2_Cello_Short_1.wav',
    'Tin Cello/CS2 Long/CS2_Cello_Long_1.wav',
    'Tin Cello/CS2 Swell/CS2_Cello_Swell_1.wav',
    'Tin Cello/CS2 Takes/CS2_v1.wav',
  ])('is the note in %s, where nothing says that a pack is called so', (path) => {
    expect(note(path)).toEqual({ pitchClass: 1, midi: 37 })
  })

  it('gives way to a letter beside a tempo, whatever the folder is called', () => {
    expect(note('Basses/DS6_104_C_Slow_Bass.wav')).toEqual(letter(0))
    expect(note('Basses/DS6_C_104_Slow_Bass.wav')).toEqual(letter(0))
    expect(note('Basses/DS6_Slow_Bass_C.wav')).toEqual({ pitchClass: 3, midi: 87 })
    // Of a note that is no code the number says how hard it was played, and the letter which take it is.
    expect(note('Basses/C3_104_A.wav')).toEqual({ pitchClass: 0, midi: 48 })
    expect(note('Basses/Slow_C3_104_A_Bass.wav')).toEqual({ pitchClass: 0, midi: 48 })
    // With no octave it is no code: the letter at the end tells two of them apart.
    expect(note('Basses/F#_Slow_Bass_Loop_104_A.wav')).toEqual(letter(6))
    expect(note('C_104_Kit/C_104_Slow_Bass.wav')).toEqual(letter(0))
  })
})

describe('a word of one letter with an accent', () => {
  it.each(['Basse à 90 bpm', 'Basso è 90 bpm', 'Basse À 90 bpm'])('is no note in %s', (name) => {
    expect([note(`${name}.wav`), readName(`${name}.wav`).key]).toEqual([null, null])
  })
})

describe('a letter in a folder that says that its sounds are tuned', () => {
  it('is the note of one wherever it stands, unless it labels a take or is a word', () => {
    expect(note('Tin Scenes/Tuned_Bowls/xy_B_Slow_1.wav')).toEqual(letter(11))
    expect(note('Tin Scenes/Keyed Falls/Slow/xy_G_Slow_34.wav')).toEqual(letter(7))
    expect(note('Tin Scenes/Tuned Bowls/Side B Slow 1.wav')).toBeNull()
    expect(note('Tin Scenes/Tuned Bowls/What a Slow Day.wav')).toBeNull()
    expect(note('Tin Scenes/Tuned Snares/xy_B_Snare_1.wav')).toBeNull()
  })

  it('is no more than a letter in any other', () => {
    expect(note('Tin Scenes/Bowls/xy_B_Slow_1.wav')).toBeNull()
    expect(note('Tin Scenes/Untuned Bowls/xy_B_Slow_1.wav')).toBeNull()
  })
})

describe('an "Em" or an "Am" between other words', () => {
  const key = (path: string) => readName(path).key?.value ?? null

  it('is a word where it is joined to both, as no key is', () => {
    expect(key('90_LetEmWalk_Dry.wav')).toBeNull()
    expect(key('SoAmYours_90.wav')).toBeNull()
  })

  it('is the key where a sign or a number is on one side of it, and any other letter is one', () => {
    const beside = ['Slow_EmCopper', 'SlowCopperEm_Lantern', '90Em_SlowCopper', 'SlowCopperEm90']
    for (const name of [...beside, 'SlowCopperEm_90']) {
      expect(key(`${name}.wav`)).toEqual({ root: 4, mode: 'minor' })
    }
    expect(key('SlowGmCopper.wav')).toEqual({ root: 7, mode: 'minor' })
  })
})

describe('a letter beside a tempo', () => {
  const tempo = (name: string) => readName(`${name}.wav`).tempo?.value ?? null

  it.each([
    ...['R&B 94 Lantern', 'RnB 94 Lantern', "94 R'n'B Lantern", '174 D&B Lantern'],
    ...['94 G Funk Lantern', '124_G_House_Lantern'],
  ])('is none of "%s", which names a style', (name) => {
    expect(note(`Copper Loops/${name}.wav`)).toBeNull()
  })

  it.each(['100 E-Guitar Lantern', '96_B-Side_Lantern', 'Lantern Loop 124 G-House'])(
    'is none of "%s", where a hyphen makes it a part of a word',
    (name) => {
      expect(note(`Copper Loops/${name}.wav`)).toBeNull()
    },
  )

  it.each(['Lantern_90_B_Part', '90 A Section Lantern', '96 B Side'])(
    'is none of "%s", which says where in a song it is from',
    (name) => {
      expect(note(`Copper Loops/${name}.wav`)).toBeNull()
    },
  )

  it('is the key in any other name, also before a part with a number of its own', () => {
    const names = ['94_B_Lantern', '94-B-Lantern', 'Lantern-94-B', '94_B_Verse', '94_B_Part_2']
    for (const name of names) {
      expect(note(`Copper Loops/${name}.wav`)).toEqual(letter(11))
      expect(tempo(name)).toBe(94)
    }
  })
})
