// What the name of a file and a folder near it say together is what a sound is,
// whatever one word or one code beside it says.

import { describe, expect, it } from 'vitest'

import { mergeNames, type NamedKind, readName } from '../names'
import { type SoundFamily } from '../types'

const once = (path: string): SoundFamily | null => readName(path).once.family?.value ?? null
const round = (path: string): SoundFamily | null => readName(path).round.family?.value ?? null

describe('the codes of two letters that a machine of drums has', () => {
  it.each<[path: string, family: SoundFamily]>([
    // A second one is the rest of a label.
    ['Copper Kit/Drum Machine/xy CP Lantern MC 07.wav', 'clap'],
    ['Copper Kit/Drum Machine/xy RS Lantern CL 07.wav', 'rim'],
    ['Copper Kit/Drum Machine/xy CB OH 3.wav', 'percussion'],
    // It comes first where what stands before it is no drum, or is one in a word.
    ['Copper Kit/Drum Machine/xy EP CP 3.wav', 'clap'],
    ['Copper Kit/Drum Machine/xy Perc CP 3.wav', 'clap'],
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
    ['Copper Kit/Slow Claps Lantern/Drum Machine/xy CB 3.wav', 'percussion'],
    // A folder of a wider word holds it: a hat is a cymbal, and percussion is whatever is struck.
    ['Copper Kit/Cymbals/xy OH 3.wav', 'hat'],
    ['Copper Kit/Cymbals/Machine/xy CH Lantern 3.wav', 'hat'],
    ['Copper Kit/Percussion/xy CP 3.wav', 'clap'],
    ['Copper Kit/Percussion/Drum Machine/xy HH 3.wav', 'hat'],
    // But what only a kit is labelled with says less than that word.
    ['Copper Kit/Percussion/Drum Machine/xy Lantern PH 3.wav', 'percussion'],
    ['Copper Kit/xy Percussion/Drum Machine/xy Lantern PH 3.wav', 'percussion'],
    ['Copper Kit/Hats/xy CY 3.wav', 'hat'],
    // A word in full is no code.
    ['Copper Kit/xy Claps/Drum Machine/xy Conga 3.wav', 'percussion'],
  ])('%s is a %s', (path, family) => {
    expect(once(path)).toBe(family)
  })

  it.each<[path: string, family: SoundFamily]>([
    // A pack has any two letters in front of its names, and the drum comes after them.
    ['Copper Kit/Drum Hits/MT_CP_3.wav', 'clap'],
    ['Copper Kit/Drum Hits/RS_OH_3.wav', 'hat'],
    ['Copper Kit/Drum Hits/CY_CB_Lantern_3.wav', 'percussion'],
    ['Copper Kit/Drum Hits/MT_CP_RS_3.wav', 'clap'],
    ['Copper Kit/Drum Hits/07_MT_CP_3.wav', 'clap'],
    // They are a drum's where a folder says so, and where only a kit has the letters after them.
    ['Copper Kit/Rims/RS_OH_3.wav', 'rim'],
    ['Copper Kit/Drum Machine/CP_MC_3.wav', 'clap'],
    ['Copper Kit/Drum Machine/CP_3.wav', 'clap'],
  ])('are those of a pack in front of another drum: %s is a %s', (path, family) => {
    expect(once(path)).toBe(family)
  })

  it('are those of a pack in front of a loop of another drum, and of the top of a groove', () => {
    expect(round('Copper Loops/MT_124_OH.wav')).toBe('hat')
    expect(round('Copper Loops/MT_124_Top_3.wav')).toBe('beat')
  })

  it('say with the first of two which hat or which tom it is', () => {
    expect(readName('Copper Kit/Drum Machine/OH_CH_3.wav').tags).toContain('open')
    expect(readName('Copper Kit/Drum Machine/LT_HT_3.wav').tags).toContain('low')
  })

  it('are what they were where they are words of any drummer', () => {
    expect(round('Copper Kit/Drum Machine/xy BD SD 120.wav')).toBe('beat')
  })
})

describe('an instrument that its folder names too', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/brass/stabs/xy_brass_rise_G.wav', 'brass'],
    ['Copper Pack/Brass/xy_brass_rise_3.wav', 'brass'],
    ['Copper Pack/xy Brass/xy_brass_rise_3.wav', 'brass'],
    // The stabs of a brass are no second thing that its folder names.
    ['Copper Pack/Brass Stabs/Stab Rise 3.wav', 'brass'],
    ['Copper Pack/Brass Stabs/Brass Stab Rise 3.wav', 'brass'],
    ['Copper Pack/Strings/String Rise 3.wav', 'strings'],
    ['Copper Pack/Strings/One Shots/String Fall 3.wav', 'strings'],
    ['Copper Pack/Synths/Synth Rise 3.wav', 'synth'],
    ['Copper Pack/Synths/Synth Fall 3.wav', 'synth'],
    ['Copper Pack/Synths/Synth Sweep Down 3.wav', 'synth'],
    ['Copper Pack/Pads/Pad Sweep 3.wav', 'pad'],
    ['Copper Pack/Guitars/Hits/Guitar Fall 3.wav', 'guitar'],
    ['Copper Pack/Vocals/Vocal Rise 3.wav', 'voice'],
    // A folder farther up can say it with other words: nothing named here could play instead.
    ['Copper Pack/Acoustic Guitars/Slides/Guitar Fall 2.wav', 'guitar'],
    ['Copper Pack/Live Brass/Bits/Brass Rise 2.wav', 'brass'],
    // The folder that it lies in says so whatever else that is called.
    ['Copper Pack/Snare Stacks/Snare Clap 3.wav', 'snare'],
    ['Copper Pack/Piano Room/Piano Strings 3.wav', 'piano'],
    // One word for an effect, a place or a creature is no more than what it is like.
    ['Copper Pack/Synths/Laser Synth 3.wav', 'synth'],
    ['Copper Pack/Lantern/Synth Alien 3.wav', 'synth'],
    ['Copper Pack/Bass Hits/Old Robot/Old Robot C1.wav', 'bass'],
    ['Copper Pack/Bass/Old Bass/Lantern Synth Alien/Lantern Synth Alien D1.wav', 'synth'],
    ['Copper Pack/Guitars/Robot Lantern/Robot Lantern E2.wav', 'guitar'],
    ['Copper Pack/Synth Pads/Old Monster/Old Monster A2.wav', 'pad'],
    ['Copper Pack/Basses/Old Laser/Old Laser C1.wav', 'bass'],
    ['Copper Pack/Warm Pads/Night/Monster 3.wav', 'pad'],
    ['Copper Pack/Live Guitars/Night/Laser E2.wav', 'guitar'],
    // A beast is a word of titles, and says nothing of a sound.
    ['Copper Pack/Winds/Cobalt Beast/Cobalt Beast C1.wav', 'winds'],
  ])('is what plays: %s is the %s', (path, family) => {
    expect(once(path)).toBe(family)
  })

  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/FX/Brass Rise 3.wav', 'riser'],
    ['Copper Pack/FX/Strings/String Rise 3.wav', 'riser'],
    ['Copper Pack/Risers/Synth Rise 3.wav', 'riser'],
    ['Copper Pack/Rise/String Rise 3.wav', 'riser'],
    // A word for nothing else is no word of a title.
    ['Copper Pack/Synths/Synth Riser 3.wav', 'riser'],
    ['Copper Pack/Strings/String Downlifter 3.wav', 'fall'],
    ['Copper Pack/Cymbals/Reverse Cymbal 3.wav', 'riser'],
    ['Copper Pack/FX/Synth Alien 3.wav', 'effect'],
    ['Copper Pack/Monster 3.wav', 'effect'],
    ['Copper Pack/FX/Laser C3.wav', 'effect'],
    // Nothing plays it: the title of a pack names no instrument, and a door is none itself.
    ['Copper Synth Pack/Creatures/Monster 3.wav', 'effect'],
    ['Copper Pack/Door C3.wav', 'foley'],
  ])('is what an effect is made of among effects: %s is the %s', (path, family) => {
    expect(once(path)).toBe(family)
  })

  it.each<[path: string, family: SoundFamily]>([
    // The title of a pack stands in all of its names, and says of none of them what plays.
    ['Slow Brass/One Shots/Slow Brass Piano C3.wav', 'piano'],
    ['Slow Brass/Hits/Slow Brass Kick 3.wav', 'kick'],
    ['Copper Guitars/One Shots/Copper Guitars Organ 3.wav', 'organ'],
    ['Slow Strings/Loops/Slow Strings Piano 90 Am.wav', 'piano'],
    // And drums that were made of a guitar are drums.
    ['Copper Pack/Guitar Drums/Guitar Kick 3.wav', 'kick'],
  ])('is none that a title names: %s is the %s', (path, family) => {
    expect(once(path)).toBe(family)
  })
})

describe('a swell', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/Brass/Swells/Swell Dm 3.wav', 'brass'],
    ['Copper Pack/Cymbals/Swells/Swell 3.wav', 'cymbal'],
    ['Copper Pack/Strings/String Swell 3.wav', 'strings'],
    // It is a pad where nothing says what plays it.
    ['Copper Pack/Swells/Swell 3.wav', 'pad'],
  ])('is of what plays it: %s is the %s', (path, family) => {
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
    // A choir sings, and is no other voice for that.
    ['Copper Pack/Voices/Church Choir Singing 3.wav', 'choir'],
    ['Copper Pack/Vocals/Man Singing 3.wav', 'voice'],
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
    ['Copper Pack/Waveforms/Triangle/Lantern_3.wav', 'synth'],
    ['Copper Pack/Single Cycles/Triangle/triangle_03.wav', 'synth'],
    // It is struck, and has no note.
    ['Copper Pack/Waves/Triangle C3.wav', 'synth'],
    // A lead is what a synth plays.
    ['Copper Pack/Synth Leads/Raw/Old Lantern Triangle 3.wav', 'synth'],
    ['Copper Pack/Analog Synths/Raw/Triangle 3.wav', 'synth'],
    // The folder of synths is nearer than the drums that the pack is called after.
    ['Copper Drum Pack/Synths/Triangle 3.wav', 'synth'],
    // A triangle is struck wherever nothing says that it is of a synth.
    ['Copper Pack/Percussion/Triangle 3.wav', 'percussion'],
    ['Copper Pack/One Shots/Triangle 3.wav', 'percussion'],
    ['Copper Pack/Synth Drums/Triangle 3.wav', 'percussion'],
    // Among drums it is that whatever note it is said to have.
    ['Copper Kit/Drum Machine/Triangle C3.wav', 'percussion'],
    ['Copper Pack/Percussion/Triangle/Triangle E7 3.wav', 'percussion'],
    // The title of a pack has the word as well.
    ['Copper Synth Pack/One Shots/Triangle 3.wav', 'percussion'],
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

  it.each<[path: string, family: SoundFamily | null]>([
    // A drum with a frame has the name of the lute, and a road is made of it.
    ['Copper Pack/Percussion/Tar/Tar_Slap_3.wav', 'percussion'],
    ['Copper Percussion/Tar 96.wav', 'percussion'],
    ['Copper Drums/Tar 3.wav', null],
    ['Copper Pack/Kicks/Hot Tar.wav', 'kick'],
    ['Copper Pack/Bass/Tar Lantern F.wav', 'bass'],
    ['Copper Pack/Pads/Black Tar Cm.wav', 'pad'],
    ['Copper Pack/Textures/Tar and Lantern.wav', 'texture'],
    ['Copper Pack/Loops/Tar Lantern 120.wav', null],
    ['Copper Pack/Hits/Tar Lantern 3.wav', 'impact'],
    ['Copper Pack/Drums/Hits/Tar 3.wav', 'impact'],
    // No folder of instruments says that it is another.
    ['Copper Pack/Instruments/Tar/Old Tar 3.wav', 'guitar'],
    ['Copper Pack/Guitars/Tar Lantern 3.wav', 'guitar'],
    // Nor do the letters of a pack, which are short for a snare elsewhere.
    ['Slow Drift/SD_96_Tar.wav', 'guitar'],
    // And a bird is called after one.
    ['Copper Pack/Nature/Lyre Bird 2.wav', 'ambience'],
    ['Copper Pack/Slow Lyre 2.wav', 'pluck'],
  ])('is that where nothing else is named: %s is %s', (path, family) => {
    expect(once(path)).toBe(family)
  })

  it('is the drum with a frame in a loop that has a key too', () => {
    expect(round('Copper Pack/Percussion/Tar/Tar 120 Am.wav')).toBe('percussion')
  })
})

describe('a whole beat', () => {
  const canBe = (path: string): NamedKind['mayBeBeat'] => readName(path).round.mayBeBeat

  it('is no single drum of a kit that is called one', () => {
    const kit = 'KIT_07_-_124bpm_A'
    expect(canBe(`Copper Pack/${kit}/${kit}_Kick_loop.wav`)).toBeUndefined()
    expect(canBe('Copper Pack/Kit 3/Kit 3 Hat 120.wav')).toBeUndefined()
    // One that is called something can play with its ride, and a kick is that of any kit.
    expect(canBe('Copper Pack/Brush Kit Ride 120.wav')).toBe(true)
    expect(canBe('Copper Pack/Copper Kit Hat 120.wav')).toBe(true)
    expect(canBe('Copper Pack/Brush Kit Kick 120.wav')).toBeUndefined()
    expect(canBe('Copper Pack/Brush Kit Snare 120.wav')).toBeUndefined()
    // "Drum kit" is a word for all of it, and "full" is another.
    expect(canBe('Copper Pack/Drum Kit Ride 120.wav')).toBe(true)
    expect(canBe('Copper Pack/Drums Ride 120.wav')).toBe(true)
    expect(canBe('Copper Pack/Kick Full 120.wav')).toBe(true)
    // One of a machine is one of its drums.
    expect(canBe('Copper Pack/Drum Machine Hat 120.wav')).toBeUndefined()
  })
})

describe('two names of one sound', () => {
  const [plain, coded, rising] = [
    readName('Copper Lantern 3.wav'),
    readName('Copper Pack/XY_QRK_F_Bass_Hit_4.wav'),
    readName('Copper Pack/One Shots/Horn Rise 3.wav'),
  ]

  it('keep the letters that either has, for what is heard to choose from', () => {
    const letters = [{ pitchClass: 5, midi: null }]
    expect(coded.letters).toEqual(letters)
    expect(mergeNames([plain, coded]).letters).toEqual(letters)
    expect(mergeNames([coded, plain]).letters).toEqual(letters)
    // A name that says its note has no letter besides.
    expect(readName('Copper Pack/XY_QRK_F_Bass_C2.wav').letters).toEqual([])
  })

  it('keep what the sound is if it does not bear the first out', () => {
    expect(rising.once.otherwise?.family?.value).toBe('brass')
    expect(mergeNames([plain, rising]).once.otherwise?.family?.value).toBe('brass')
  })
})
