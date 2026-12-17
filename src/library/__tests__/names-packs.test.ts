import { describe, expect, it } from 'vitest'
import { readName } from '../names'
import { type SoundFamily } from '../types'

const family = (path: string): SoundFamily | null => readName(path).family?.value ?? null

describe('two letters at the head of a name', () => {
  it.each<[path: string, family: SoundFamily]>([
    // A folder says what it is.
    ['Copper Shouts/COPPER_VOCALS/MALE/BS_96_A_PaperLantern.wav', 'voice'],
    ['Copper Shouts/COPPER_VOCALS/MALE/BS7_96_A_PaperLantern_3.wav', 'voice'],
    ['Copper Pack/Guitars/BS_96_Lantern.wav', 'guitar'],
    ['Copper Pack/Winds/EP_90_Lantern.wav', 'winds'],
    ['Copper Pack/Bells/FM_90_Lantern.wav', 'bell'],
    ['Copper Pack/Pads/EP_90_Am_Lantern.wav', 'pad'],
    ['Copper Pack/Guitars/LD_90_Lantern.wav', 'guitar'],
    // The pack is called by them, or by words that begin with them.
    ['Slow Drift/Vocals/SD_90_Lantern.wav', 'voice'],
    ['Slow Drift/Strings/SD_90_Lantern.wav', 'strings'],
    ['Slow Drums/Vocals/SD_90_Lantern.wav', 'voice'],
  ])('are the initials of a pack in %s, which is of the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it.each<[path: string, family: SoundFamily]>([
    // The folder of loops begins with them too, and goes on to say what is in it.
    ['Copper Heron/CH_DRUM_LOOPS/CH_96_Lantern.wav', 'beat'],
    ['Slow Drift/SD_Drum_Loops/SD_96_Lantern.wav', 'beat'],
    ['Velvet Orchard/VO_Synths/VO_96_Dm_Lead.wav', 'lead'],
    ['Birch Dawn/BD_Synths/BD_Pad_Cm.wav', 'pad'],
    ['Birch Dawn/Melodies/BD_Bell_Cm.wav', 'bell'],
    ['Slow Drift/01 SD_Drum_Loops/SD_96_Lantern.wav', 'beat'],
    ['Copper Arc/SD_Textures/SD_96_3.wav', 'texture'],
    ['Copper Arc/SD_Drums/SD_96_Slow_Loop.wav', 'beat'],
    ['Copper Arc/RS_Drums/RS_96_Slow_Loop.wav', 'beat'],
    ['SD - Slow Drums/SD_96_Lantern_Loop.wav', 'beat'],
    // As it is where the file does not begin with them.
    ['Copper Arc/BD_Synths/Lantern_96_Cm.wav', 'synth'],
    ['Copper Arc/SD_Drum_Loops/Lantern_96.wav', 'beat'],
    // Another drum is what the folder is of.
    ['Copper Planet/Kicks/CP_04.wav', 'kick'],
    ['Slow Drift/Hats/SD_04.wav', 'hat'],
    // Three letters are the first of a word as often as they are of three.
    ['Amber Birch/AMB_Drum_Loops/AMB_96_3.wav', 'beat'],
    ['Copper Arc/PRC_Keys/PRC_96_Dm_Slow.wav', 'keys'],
    ['Copper Arc/PRC_Shaker_Loops/PRC_96_Slow.wav', 'shaker'],
    ['Slow Yard Nights/SYN_Basses/SYN_96_Dm_3.wav', 'bass'],
    ['Copper Birch/AMB_Vocals/AMB_96_3.wav', 'voice'],
    ['Copper Arc/PRC_Vocals/PRC_96_3.wav', 'voice'],
  ])('are those of its pack where its folder says so: %s is the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it.each([
    'Slow Drift/SD_96_Lantern.wav',
    'Slow Drift Vol. 2/SD_96_Lantern.wav',
    '02 Slow Drift/01 SD_96_Lantern.wav',
    'Slow Drift/SD_Loops/Lantern_96.wav',
    // With the letters beside the words that they are the first of.
    'SD - Slow Drift/SD_96_Lantern.wav',
    'SD01 - Slow Drift/SD_96_Lantern.wav',
    'Slow Drift (SD)/SD_96_Lantern.wav',
    // And there alone.
    'Slow Drift SD/Lantern_96.wav',
    'Slow Drift (SD)/Loops/Lantern_96.wav',
    'Open Heath/OH_96_Lantern.wav',
    'Birch Dawn/BD_96_Am_Lantern.wav',
    // Nothing that has a tempo and a key in full is a drum that two letters stand for.
    'Copper Loops/BD_96_Am_Lantern.wav',
    'Copper Loops/HH_80_Fm_Lantern.wav',
  ])('say nothing of a sound that nothing else names: %s', (path) => {
    expect(readName(path).family).toBeNull()
    expect(readName(path).tags).not.toContain('closed')
  })

  it('leave a sound the key of its name', () => {
    expect(readName('Birch Dawn/BD_96_Am_Lantern.wav').key?.sure).toBeGreaterThan(0.85)
  })

  it.each<[path: string, family: SoundFamily]>([
    // What the folder is called says what they are short for.
    ['Bass Drums/BD_Lantern_3.wav', 'kick'],
    ['Side Snares/SS_SN_Lantern_3.wav', 'snare'],
    ['Hollow Hats/HH_Lantern_3.wav', 'hat'],
    ['HAT_Loops/HAT_96_Lantern.wav', 'hat'],
    ['TOM_Fills/TOM_96_3.wav', 'tom'],
    ['VOX_Effects/VOX_Lantern_3.wav', 'voice'],
    ['HH_Grooves/HH_96_3.wav', 'hat'],
    ['PAD_KEYS/PAD_96_Am.wav', 'pad'],
    ['SAX_STRINGS/SAX_96_Am.wav', 'winds'],
    // Behind the title of the pack they are no letters of it.
    ['Slow Drift/Slow Drift SD 3.wav', 'snare'],
    // Among drums they are a drum's.
    ['Brook Drums/BD_Lantern_3.wav', 'kick'],
    ['Slow Drift/Drums/SD_3.wav', 'snare'],
    ['Copper Drums/BD_96_Am_Lantern.wav', 'kick'],
    ['Copper Loops/BD_Am_Lantern.wav', 'kick'],
    // A folder that is called by them and nothing else holds what they are short for.
    ['Slow Drift/SD/SD_3.wav', 'snare'],
    ['Slow Drift/SD/Lantern_3.wav', 'snare'],
    // The words of the pack do not begin with them, or it is another folder that says so.
    ['Warm Slow Days/SD_3.wav', 'snare'],
    ['Copper Bells/SD_Loops/SD_96_3.wav', 'snare'],
    // In small letters, or behind other words, they are how a drum is written.
    ['Copper Loops/bd_96_Am_lantern.wav', 'kick'],
    ['Copper Loops/Lantern_SN_80_Fm.wav', 'snare'],
  ])('are a drum all the same in %s, the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it('are several drums where a folder lists them so', () => {
    expect(family('Copper Loops/BD_SD_Loops/BD_SD_96.wav')).toBe('beat')
    // The first is the pack, and the last a snare.
    expect(family('Slow Drift/Loops/SD_96_BD_SD.wav')).toBe('beat')
  })

  it.each<[path: string, family: SoundFamily]>([
    ['GTR & BASS LOOPS/GTR_96_Am.wav', 'guitar'],
    ['SYN, BASS, KEYS/SYN_96_Am.wav', 'synth'],
    ['HH & Perc Loops/HH_96.wav', 'hat'],
    ['BD and Snare Loops/BD_96.wav', 'kick'],
    // Not in capitals they are short for a word.
    ['Gtr Bass Loops/Gtr_96_Am.wav', 'guitar'],
    // A folder alone does not tell the letters of a pack from a drum beside another.
    ['Copper Arc/HH_Perc/Lantern_3.wav', 'hat'],
  ])('are the first of what a folder lists in %s, the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it('leave open which of two drums it is in the title of a folder alone', () => {
    const { family, among } = readName('Copper Arc/HH Shaker Loops/Lantern_96.wav')
    expect(family).toBeNull()
    expect(among).toEqual(['hat', 'shaker'])
  })

  it('say how a piano is made where there are three of them in the title of a folder', () => {
    const { family, tags } = readName('Copper Arc/SYN_PIANOS/Lantern_96_Dm.wav')
    expect(family?.value).toBe('piano')
    expect(tags).toContain('synth')
  })

  it('make a sound surer that its folder names in full', () => {
    const sure = (path: string) => readName(path).family?.sure ?? 0
    expect(sure('Copper Kicks/BD_96_Am_Lantern.wav')).toBeGreaterThan(
      sure('Copper Kicks/Lantern_96_Am.wav'),
    )
  })

  it('are no word where a folder begins with them and nothing says what it is', () => {
    expect(family('Fine Meadow/Loops/FM_90_Lantern.wav')).toBeNull()
    expect(family('EP_Meadow/Loops/EP_90_Lantern.wav')).toBeNull()
    // Nor where a folder says no more than what sort of sounds it holds.
    expect(readName('Copper Pack/Melodies/BS_96_Lantern.wav')).toMatchObject({
      ...{ family: null, group: 'tuned' },
    })
  })

  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/Loops/BS Lantern 100.wav', 'bass'],
    ['Copper Pack/Basses/BS_96_Lantern.wav', 'bass'],
    ['Copper Pack/Bass Shots/BS_96_Lantern.wav', 'bass'],
    ['Copper Pack/Synths/BS_96_Lantern.wav', 'bass'],
    ['Copper Pack/Electric Pianos/EP_96_Lantern.wav', 'keys'],
    ['Copper Pack/Keys/EP_96_Lantern.wav', 'keys'],
    ['Copper Pack/Synths/EP_Loops/EP_96_Cm.wav', 'keys'],
    ['Copper Pack/Melodic Loops/Lantern_BS_90_Cm.wav', 'bass'],
    ['Copper Pack/Loops/FM_96_Lantern.wav', 'synth'],
    ['Copper Pack/Vocals/Bass 3.wav', 'bass'],
    // The plural of the letters themselves is no two words that begin with them.
    ['Harp/HHs/HH_Lantern_01.wav', 'hat'],
    ['Copper Pack/Loops/FX_96_Lantern.wav', 'effect'],
    ['FX_Loops/FX_96_Lantern.wav', 'effect'],
    ['SYN_Loops/SYN_96_Dm_Lantern.wav', 'synth'],
    ['Copper Melody Loops/cml_mus96_lantern_bs_Am.wav', 'bass'],
  ])('are what they are short for in %s, the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })
})
