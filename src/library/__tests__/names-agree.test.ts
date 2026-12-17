// What the name of a file and a folder near it say together is what a sound is,
// whatever one word or one code beside it says.

import { describe, expect, it } from 'vitest'

import { type NamedKind, readName } from '../names'
import { type SoundFamily } from '../types'

const once = (path: string): SoundFamily | null => readName(path).once.family?.value ?? null
const round = (path: string): SoundFamily | null => readName(path).round.family?.value ?? null

describe('the codes of two letters that a machine of drums has', () => {
  it.each<[path: string, family: SoundFamily]>([
    // A second one is the rest of a label.
    ['Copper Kit/Drum Machine/xy CP Lantern MC 07.wav', 'clap'],
    ['Copper Kit/Drum Machine/xy RS Lantern CL 07.wav', 'rim'],
    ['Copper Kit/Drum Machine/xy CB OH 3.wav', 'percussion'],
    // And none stands against a folder that names another drum.
    ['Copper Kit/xy Claps/Drum Machine/xy CP Lantern MC 07.wav', 'clap'],
    ['Copper Kit/xy Claps/Drum Machine/xy Lantern MC 07.wav', 'clap'],
    ['Copper Kit/Snares/Drum Machine/xy Lantern LC 3.wav', 'snare'],
    ['Copper Kit/xy Kicks/xy Lantern CP 3.wav', 'kick'],
    ['Copper Kit/Toms/xy CB 3.wav', 'tom'],
    // It does where it says which of them it is, and where the folder is a title.
    ['Copper Kit/Snares/xy RS 3.wav', 'rim'],
    ['Copper Kit/Snares/xy Snare Rimshot 3.wav', 'rim'],
    ['Copper Kit/Percussion/Drum Machine/xy MA 3.wav', 'shaker'],
    ['Slow Clap/Drum Machine/xy CB 3.wav', 'percussion'],
    // A word in full is no code.
    ['Copper Kit/xy Claps/Drum Machine/xy Conga 3.wav', 'percussion'],
  ])('%s is a %s', (path, family) => {
    expect(once(path)).toBe(family)
  })

  it('are what they were where they are words of any drummer', () => {
    expect(round('Copper Kit/Drum Machine/xy BD SD 120.wav')).toBe('beat')
  })
})

describe('an instrument that its folder names too', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/brass/stabs/xy_brass_rise_G.wav', 'brass'],
    ['Copper Pack/Brass/xy_brass_rise_3.wav', 'brass'],
    ['Copper Pack/Strings/String Rise 3.wav', 'strings'],
    ['Copper Pack/Strings/One Shots/String Fall 3.wav', 'strings'],
    ['Copper Pack/Synths/Synth Rise 3.wav', 'synth'],
    ['Copper Pack/Synths/Synth Fall 3.wav', 'synth'],
    ['Copper Pack/Synths/Synth Sweep Down 3.wav', 'synth'],
    ['Copper Pack/Pads/Pad Sweep 3.wav', 'pad'],
    ['Copper Pack/Guitars/Hits/Guitar Fall 3.wav', 'guitar'],
    ['Copper Pack/Vocals/Vocal Rise 3.wav', 'voice'],
    // One word for an effect, a place or a creature is no more than what it is like.
    ['Copper Pack/Synths/Laser Synth 3.wav', 'synth'],
    ['Copper Pack/Bass/Old Bass/Lantern Synth Alien/Lantern Synth Alien D1.wav', 'synth'],
    ['Copper Pack/Guitars/Robot Lantern/Robot Lantern E2.wav', 'guitar'],
    ['Copper Pack/Synth Pads/Old Monster/Old Monster A2.wav', 'pad'],
    ['Copper Pack/Basses/Old Laser/Old Laser C1.wav', 'bass'],
  ])('is what plays: %s is the %s', (path, family) => {
    expect(once(path)).toBe(family)
  })

  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/FX/Brass Rise 3.wav', 'riser'],
    ['Copper Pack/FX/Strings/String Rise 3.wav', 'riser'],
    ['Copper Pack/Risers/Synth Rise 3.wav', 'riser'],
    // A word for nothing else is no word of a title.
    ['Copper Pack/Synths/Synth Riser 3.wav', 'riser'],
    ['Copper Pack/Strings/String Downlifter 3.wav', 'fall'],
    ['Copper Pack/Cymbals/Reverse Cymbal 3.wav', 'riser'],
    ['Copper Pack/FX/Synth Alien 3.wav', 'effect'],
    ['Copper Pack/Monster 3.wav', 'effect'],
    ['Copper Pack/FX/Laser C3.wav', 'effect'],
  ])('is what an effect is made of among effects: %s is the %s', (path, family) => {
    expect(once(path)).toBe(family)
  })
})

describe('what is sung', () => {
  it.each<[path: string, family: SoundFamily]>([
    // Somebody sings of a guitar, or like one.
    ['Copper Pack/VOCAL_HITS/xy_Vox_QR_12_Guit.wav', 'voice'],
    ['Copper Pack/Vocals/Vocal Shout Piano 3.wav', 'voice'],
    ['Copper Pack/Vocals/One Shots/Vocal Trumpet 3.wav', 'voice'],
    // A drum in a folder of voices is a drum that a mouth makes, and one word alone is not both.
    ['Copper Pack/Vocals/Vocal Kick 3.wav', 'kick'],
    ['Copper Pack/Vocals/Guitar 3.wav', 'guitar'],
    ['Copper Pack/Vocal Guitar 3.wav', 'guitar'],
    // A chant, a shout and who it is that sings are words of titles too.
    ['Copper Chant/xy_96_Clap_Lantern.wav', 'clap'],
    ['Copper Pack/Loops/xy_96_Clap_Chant_3.wav', 'clap'],
    ['Copper Pack/Loops/xy_96_Gm_Sax_Chant_3.wav', 'winds'],
    ['Kit 3 - Copper Voice/Gtr_3_Gm_96BPM_Male.wav', 'guitar'],
    ['Kit 3 - Copper Speech/xy_Shout_Lantern_Organ_96_Gm.wav', 'organ'],
    ['Copper Pack/Vocals/xy_Chant_3.wav', 'voice'],
  ])('%s is the %s', (path, family) => {
    expect(once(path)).toBe(family)
    expect(round(path)).toBe(family)
  })
})

describe('the waves of a synth', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/Synth/Analog/Slow Triangle/Slow Triangle E2.wav', 'synth'],
    ['Copper Pack/Synths/Triangle 3.wav', 'synth'],
    ['Copper Pack/Synth Triangle A3.wav', 'synth'],
    // A triangle is struck wherever nothing says that it is of a synth.
    ['Copper Pack/Percussion/Triangle 3.wav', 'percussion'],
    ['Copper Pack/One Shots/Triangle 3.wav', 'percussion'],
    ['Copper Pack/Synth Drums/Triangle 3.wav', 'percussion'],
  ])('%s is the %s', (path, family) => {
    expect(once(path)).toBe(family)
  })
})

describe('an instrument of percussion that plays notes', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/drum_hits/percussion/xy_percussion_one_shot_high_tin_glock.wav', 'mallet'],
    ['Copper Pack/Percussion/Perc Marimba 3.wav', 'mallet'],
    ['Copper Pack/Percussion/Perc Conga 3.wav', 'percussion'],
    // "Mallet" alone is what a drum is struck with.
    ['Copper Pack/Percussion/Perc Mallet 3.wav', 'percussion'],
  ])('is that one among percussion: %s is the %s', (path, family) => {
    expect(once(path)).toBe(family)
  })
})

describe('instruments of the world', () => {
  it.each<[name: string, family: SoundFamily]>([
    ['Copper Station Tar 3', 'guitar'],
    ['Slow River Saz 3', 'guitar'],
    ['Copper Baglama D', 'guitar'],
    ['Night Kemenche 2', 'strings'],
    ['Copper Sarangi 2', 'strings'],
    ['Copper Guzheng 2', 'pluck'],
    ['Copper Ney 2', 'winds'],
    // It is another word as well, and gives way to any other instrument.
    ['Hot Tar Bass 3', 'bass'],
    ['Tar Kick 3', 'kick'],
  ])('%s is the %s', (name, family) => {
    expect(once(`Copper Loops/${name}.wav`)).toBe(family)
  })
})

describe('a whole beat', () => {
  const canBe = (path: string): NamedKind['mayBeBeat'] => readName(path).round.mayBeBeat

  it('is no single drum of a kit that is called one', () => {
    const kit = 'KIT_07_-_124bpm_A'
    expect(canBe(`Copper Pack/${kit}/${kit}_Kick_loop.wav`)).toBeUndefined()
    expect(canBe('Copper Pack/Kit 3/Kit 3 Hat 120.wav')).toBeUndefined()
    // "Drum kit" is a word for all of it, and "full" is another.
    expect(canBe('Copper Pack/Drum Kit Ride 120.wav')).toBe(true)
    expect(canBe('Copper Pack/Drums Ride 120.wav')).toBe(true)
    expect(canBe('Copper Pack/Kick Full 120.wav')).toBe(true)
  })
})
