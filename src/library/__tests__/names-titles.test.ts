import { describe, expect, it } from 'vitest'
import { readName } from '../names'
import { type SoundFamily } from '../types'

const family = (path: string): SoundFamily | null => readName(path).family?.value ?? null

describe('a ride or a crash beside what plays notes', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Songs/Ride The Lantern Pad 90.wav', 'pad'],
    ['Crash Lantern Pad Cm.wav', 'pad'],
    // It is the cymbal where the other word only says how it is made, and beside no other.
    ['Synth Ride 3.wav', 'cymbal'],
    ['Copper Ride 3.wav', 'cymbal'],
    // What is always a drum has a lead or a stab of its own.
    ['Slow Snare Stab.wav', 'snare'],
  ])('%s is the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })
})

describe('drums in a name that has a title too', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Loops/Organ Lantern Drums 90.wav', 'beat'],
    ['Copper Loops/Drums Shout Lantern 90.wav', 'beat'],
    ['Copper Loops/Laser Lantern Drums 90.wav', 'beat'],
    // Which of the drums it is says more.
    ['Copper Loops/Drums Ride 3.wav', 'cymbal'],
    // "Drum" says what an organ is like.
    ['Copper Loops/Drum Organ 90.wav', 'organ'],
    // What is listed with them, or has a key, plays along, and an effect or a riser is played on them.
    ['Copper Loops/Bass & Drums 90.wav', 'bass'],
    ['Copper Loops/Keys with Drums 90.wav', 'keys'],
    ['Copper Loops/Drums Am Keys 90.wav', 'keys'],
    ['Copper Loops/Drums F# Keys 90.wav', 'keys'],
    ['Copper Loops/Drums FX 3.wav', 'effect'],
    ['Copper Loops/Drums Riser 3.wav', 'riser'],
    ['Copper Loops/Drums Impact 3.wav', 'impact'],
    ['Copper Loops/Guitar No Drums 90.wav', 'guitar'],
    // Drums are made of a synth or of a guitar, and not of chords.
    ['Copper Loops/xy_Chords_Drum Meadow_96.wav', 'synth'],
  ])('%s is the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it('are drums where nobody knows whether they go round', () => {
    expect(readName('Copper Stems/Piano Lantern - Drums.wav')).toMatchObject({
      family: null,
      group: 'drums',
    })
    expect(readName('Copper Loops/Bass & Drums 3.wav').once.family?.value).toBe('bass')
  })
})

describe('a thing or a place in the name of a synth or an 808', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Synth Door 3.wav', 'synth'],
    ['Arp_Rain_F#.wav', 'synth'],
    ['808 Thunder 3.wav', 'bass'],
    ['808 Robot C1.wav', 'bass'],
    // It is the sound where its folder says so, or where the 8 bits are those of the file.
    ['Foley/Synth Door 3.wav', 'foley'],
    ['Rain 8 Bit.wav', 'ambience'],
    // An effect that a synth makes is an effect.
    ['Synth Zap 3.wav', 'effect'],
  ])('%s is %s', (path, says) => {
    expect(family(path)).toBe(says)
  })
})

describe('beats that are counted in a name', () => {
  it('are no tempo, where the number could be one', () => {
    const tempo = (name: string) => readName(`Copper Loops/${name}.wav`).tempo?.value ?? null
    expect(tempo('Drum Loop 64 Beats 128')).toBe(128)
    expect(tempo('Drum Loop 128 Beats')).toBe(128)
    expect(tempo('Drum Loop 64 Beats')).toBeNull()
    expect(tempo('Drum Loop 96 Beat 3')).toBe(96)
  })
})

describe('a pack that is called after a thing', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Cedar Planes/808 (G#).wav', 'bass'],
    ['Cedar Planes/Copper Groove 92.5bpm.wav', 'beat'],
    ['Rain Season/808_Copper_C1.wav', 'bass'],
    ['Boom Button/Copper Synth 3.wav', 'synth'],
    ['Boom Button/Low Boom 3.wav', 'impact'],
    // What is called after a thing itself is one, and so is what nothing else is said of.
    ['Cedar Planes/Copper Door 3.wav', 'foley'],
    ['Rain Season/Heavy Hit 3.wav', 'ambience'],
    ['Rain Season/Copper 3.wav', 'ambience'],
  ])('%s is the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })
})

describe('a pack that is called after somebody whose first name is a drum', () => {
  it('says nothing of what lies in it', () => {
    const pack = 'Tom Winter - Slow Copper 1/TW_QR_03/Loops'
    expect(readName(`${pack}/TW_QL03_Drums_Full.wav`).round.family?.value).toBe('beat')
    expect(readName(`${pack}/TW_QL03_Drums_HH.wav`).round.family?.value).toBe('hat')
    expect(readName(`${pack}/TW_QL03_Lantern.wav`).round.family).toBeNull()
    expect(family('Tom Winter/One Shots/Lantern 3.wav')).toBeNull()
    // Any other is what the pack is of.
    expect(family('Piano Winter/One Shots/Lantern 3.wav')).toBe('piano')
  })

  it.each([
    'Toms/One Shots/Lantern 3.wav',
    'Copper Tom/One Shots/Lantern 3.wav',
    'Tom Hits/Copper/Lantern 3.wav',
    'Tom Fills/Copper/Lantern 3.wav',
    'Tom Samples/Copper/Lantern 3.wav',
    'Tom Dark/Copper/Lantern 3.wav',
    'Tom 01/Copper/Lantern 3.wav',
    // Right in the folder it is what the folder is called.
    'Tom Winter/Lantern 3.wav',
  ])('is one of toms where no name follows: %s', (path) => {
    expect(family(path)).toBe('tom')
  })
})

describe('what a name and its folder both say', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/Snare Loops/xy_170_Snare_Snap_Lantern.wav', 'snare'],
    ['Copper Pack/Loops/Kicks/xy_90_Kick_Hat.wav', 'kick'],
    ['Copper Pack/Piano Loops/Piano 01 Am 150bpm Speech.wav', 'piano'],
    ['Copper Pack/Violin_Loops/Violin_Cm_166_Tiger_Shout.wav', 'strings'],
    ['Copper Pack/Impacts/Impact Snap 3.wav', 'impact'],
    ['Copper Pack/Keys/Keys Boom 3.wav', 'keys'],
    ['Copper Pack/Percussion/Perc Horn 3.wav', 'percussion'],
    ['Live Guitars/Copper Takes/Rain 3.wav', 'guitar'],
    // A word for a whole group of them, or for what a sound does, leaves the other to say which.
    ['Copper Pack/Keys/Keys Piano 3.wav', 'piano'],
    ['Copper Pack/Percussion/Perc Shaker 3.wav', 'shaker'],
    ['Copper Pack/Percussion/xy_percussion_one_shot_impact_low.wav', 'impact'],
    ['Copper Pack/xy_percussion_one_shot_bell_high.wav', 'bell'],
    ['Copper Pack/FX/Vocal FX 3.wav', 'voice'],
    ['Copper Pack/Synths/Synth Bass 3.wav', 'bass'],
    ['Copper Pack/Leads/Lead Vocal 3.wav', 'voice'],
    ['Copper Pack/Bells/Bell Speech 3.wav', 'bell'],
    ['Copper Pack/808/Moon808 Low Tom.wav', 'tom'],
    ['Rise/Low Rise Piano 3.wav', 'piano'],
    ['Copper Pack/Vocals/Vocal Kick 3.wav', 'kick'],
  ])('%s is the %s, and the rest is its title', (path, says) => {
    expect(family(path)).toBe(says)
  })
})

describe('a loop that has a key', () => {
  const round = (path: string) => readName(path).round.family?.value ?? null

  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/xy_Crash_Home_Lead_124_Cm.wav', 'lead'],
    ['Copper Pack/Bell Break 124 Bb.wav', 'bell'],
    ['Ride Season/90 BPM/Pluck_02_90_B_Minor.wav', 'pluck'],
    ['Top Hat/Lantern Synth 80 F#m.wav', 'synth'],
    ['Copper Pack/Bass Loops/xy_Slow Tom_96_C#.wav', 'bass'],
    ['Copper Pack/Live Vocals/xy_Kick Lantern_96_Gm.wav', 'voice'],
    ['Copper Pack/Synth Loops/xy_Slow Tom_96_C#.wav', 'synth'],
    ['Copper Pack/Keys/xy_Kick Lantern_96_Gm.wav', 'keys'],
    ['Copper Pack/Pads/xy_Kick Lantern_96_Gm.wav', 'pad'],
  ])('%s is the %s that its name or its folder says, and no drum', (path, says) => {
    expect(round(path)).toBe(says)
  })

  it('is something that plays notes in a folder of melodies, and leaves open what', () => {
    for (const folder of ['Melody Loops', 'Melodies', 'Music Loops']) {
      const { round: going } = readName(`Copper Pack/${folder}/xy_Slow Tom_96_C#.wav`)
      expect(going).toEqual({ family: null, group: 'tuned', among: [] })
    }
  })

  it('is one where nothing in its name plays notes, and so is what is hit once', () => {
    expect(round('Copper Pack/Kick Snare 124 Cm.wav')).toBe('beat')
    expect(round('Copper Pack/Synth Drums 124 Cm.wav')).toBe('beat')
    expect(round('Copper Pack/Drum Loop Synth 96 G#.wav')).toBe('beat')
    expect(round('Copper Hats/Lantern 124 Cm.wav')).toBe('hat')
    expect(round('Copper Pack/Crash Lead 124.wav')).toBe('cymbal')
    expect(round('Copper Pack/Bass Loops/Slow Tom 96.wav')).toBe('tom')
    // A pack that has an instrument in its title holds drums too, and drums can have a tone.
    expect(round('Harp Season/Snare Lantern 96 Gm.wav')).toBe('snare')
    expect(round('Slow Bell/Snare Lantern 96 Gm.wav')).toBe('snare')
    expect(round('Copper Harp/Second Set/Snare Lantern 96 Gm.wav')).toBe('snare')
    expect(round('Copper Pack/Tonal Loops/Snare Lantern 96 Gm.wav')).toBe('snare')
    expect(round('Copper Pack/Synth Tom C3.wav')).toBe('tom')
    expect(readName('Copper Pack/808 Kick Cm.wav').once.family?.value).toBe('kick')
  })
})

describe('a thing or a place at a tempo, or in a kit that is called after it', () => {
  const round = (path: string) => readName(path).round.family?.value ?? null

  it('is a word of a title', () => {
    expect(round('Paper Kite 96 BPM.wav')).toBeNull()
    expect(round('Paper Pack/Kite 96 BPM.wav')).toBeNull()
    // Where the number is its tempo by the word for a loop, or by a folder.
    for (const path of [
      'Paper Kite Loop 96.wav',
      'Loops/Paper Kite 96.wav',
      '96/Paper Kite 96.wav',
    ]) {
      expect(round(path)).toBeNull()
    }
    expect(round('Rain Songs/Rain 96 BPM.wav')).toBeNull()
    for (const path of ['Paper Kite - Full.wav', 'Kite 3.wav']) {
      const { once, round: going } = readName(`Kit 4 - Paper Kite (96 BPM, Gm)/${path}`)
      expect([once.family, going.family]).toEqual([null, null])
    }
  })

  it('is what sounds where it is played once, or where more is said of it', () => {
    expect(family('Paper Kite 96 BPM.wav')).toBe('foley')
    for (const path of ['Paper Kite 3.wav', 'Paper Kite 96.wav', 'Loops/Paper Kite 3.wav']) {
      expect(round(path)).toBe('foley')
    }
    for (const path of [
      'Rain Loops/Rain 96 BPM.wav',
      'Rain Loops/Rain 96.wav',
      'Rain/Rain 96 BPM.wav',
    ]) {
      expect(round(path)).toBe('ambience')
    }
    expect(round('Noise Loops/Door 96.wav')).toBe('noise')
    expect(round('Foley Loop 96 BPM.wav')).toBe('foley')
    expect(round('Kit 4 - Paper Kite (96 BPM, Gm)/Rain.wav')).toBe('ambience')
    expect(round('Kit 4 - Paper Kite (96 BPM, Gm)/Door.wav')).toBe('foley')
  })
})

describe('drums in a pack that is called after a voice', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Voice/xy_113_Drum_Loop.wav', 'beat'],
    ['Copper Voice/113 BPM/xy_113_Drum_Break_2.wav', 'beat'],
    ['Copper Voice/One Shots/Clap 3.wav', 'clap'],
    // Right in a folder of voices the word is out of a song.
    ['Copper Voices/Clap For Cedar.wav', 'voice'],
    ['Copper Voices/Break The Lantern.wav', 'voice'],
  ])('%s is %s', (path, says) => {
    expect(family(path)).toBe(says)
  })
})

describe('a break that its name says is played on something else than drums', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/Guitar Break 3.wav', 'guitar'],
    ['Copper Pack/Whoosh Sand Break.wav', 'whoosh'],
    ['Copper Pack/Break Piano Low.wav', 'piano'],
    ['Copper Pack/Synth Fill 3.wav', 'synth'],
    ['Copper Pack/Synth Groove 90.wav', 'synth'],
    // An 808 has a groove of its own.
    ['Copper Pack/808 Groove 90.wav', 'beat'],
    // In a folder of breaks the other word is a title, or what plays along.
    ['Copper Breaks/Guitar Break 3.wav', 'beat'],
    ['Copper Breaks/Synth Fill 3.wav', 'beat'],
    ['Copper Pack/Lantern Break 3.wav', 'beat'],
    ['Copper Pack/Snare Break 3.wav', 'beat'],
    ['Copper Pack/Lead Lantern Beat.wav', 'beat'],
    ['Copper Pack/Horn Drum Break 3.wav', 'beat'],
  ])('%s is %s', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it('is none where the title says to break it', () => {
    expect(family('Copper Pack/Break It Down 90.wav')).toBeNull()
  })
})
