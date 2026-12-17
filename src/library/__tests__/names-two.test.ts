import { describe, expect, it } from 'vitest'
import { readName } from '../names'
import { type SoundFamily } from '../types'

const family = (path: string): SoundFamily | null => readName(path).family?.value ?? null
const once = (path: string): SoundFamily | null => readName(path).once.family?.value ?? null
const round = (path: string): SoundFamily | null => readName(path).round.family?.value ?? null
const tags = (path: string): readonly string[] => readName(path).tags

describe('two families that are joined in the name of a file', () => {
  it.each<[path: string, first: SoundFamily, other: SoundFamily]>([
    ['Copper Drums/SNARES/xy Snares & Claps - 012.wav', 'snare', 'clap'],
    ['Copper/Snares and Claps 12.wav', 'snare', 'clap'],
    ['Copper/Snare+Clap 12.wav', 'snare', 'clap'],
    // A slash is kept so in the name of a file, or as another sign that looks like one.
    ['Copper/Snare:Clap 12.wav', 'snare', 'clap'],
    ['Copper/Snare\u2044Clap 12.wav', 'snare', 'clap'],
    ['Copper/Snare\u2215Clap 12.wav', 'snare', 'clap'],
    ['Copper/Snare\uFF0FClap 12.wav', 'snare', 'clap'],
    ['Copper/Kicks n Snares 12.wav', 'kick', 'snare'],
    ['Copper/Hats, Shakers 12.wav', 'hat', 'shaker'],
    ['Copper/Bass & Guitar 3.wav', 'bass', 'guitar'],
    ['Copper/Pads___Vocals 3.wav', 'pad', 'voice'],
  ])('leave open which of them %s is', (path, first, other) => {
    const { family: named, among } = readName(path).once
    expect(named?.value).toBe(first)
    expect(named?.sure).toBeLessThanOrEqual(0.55)
    expect(among).toEqual([first, other])
    // It can be found by the other too.
    expect(tags(path)).toContain(other)
  })

  it('are a beat where several drums go round', () => {
    expect(round('Copper/Snares & Claps 96.wav')).toBe('beat')
    expect(round('Copper/Drums & Percussion Loop 96.wav')).toBe('beat')
    expect(round('Copper/Hats + Perc Loop 96.wav')).toBe('beat')
  })

  it('are no more than what is joined, and where it is played once no drums', () => {
    const once = (path: string) => readName(path).once.among
    expect(once('Copper/Kick & Snare Groove 95.wav')).toEqual(['kick', 'snare'])
    expect(once('Copper/Bass, Keys & Drums 3.wav')).toEqual(['bass', 'keys'])
    // A melody is no drum.
    expect(readName('Copper/Bass & Melody Loop 96.wav').round.among).toEqual([])
  })

  it('are the first where one player has both', () => {
    for (const [path, first] of [
      ['Copper/Shaker Loops/Shaker & Tamb 96.wav', 'shaker'],
      ['Copper/Snare Loops/Snare + Rim 96.wav', 'snare'],
    ]) {
      expect(readName(path).round.family).toMatchObject({ value: first })
      expect(readName(path).round.among).toHaveLength(2)
    }
    expect(round('Copper/Shaker Loops/Shaker, Tamb & Clap 96.wav')).toBe('beat')
  })

  it('are the one that plays notes in a loop with a key', () => {
    expect(readName('Copper Kit/Tom And Pluck Loop 96 Fm.wav').round).toMatchObject({
      family: { value: 'pluck' },
      among: [],
    })
    expect(round('Copper Kit/Beat And Pad 96 Fm.wav')).toBe('pad')
    expect(round('Copper Kit/Drums And Pad 96 Fm.wav')).toBe('pad')
  })

  it('are one where the other says what it is like, or what it is played with', () => {
    expect(readName('Copper/Guitar & Texture 3.wav').family).toEqual({
      value: 'guitar',
      sure: 0.92,
    })
    expect(family('Copper/Keys with Drums 96.wav')).toBe('keys')
    expect(readName('Copper/Snare Clap 3.wav').once.among).toEqual([])
  })
})

describe('two instruments in one word', () => {
  it.each([
    ['Copper Pack/synth loops/xy_syn96_fluteguitar_Gm.wav', ['flute', 'guitar']],
    ['Copper Pack/synth loops/xy_96_pianobell_Gm.wav', ['piano', 'bell']],
    ['Copper Pack/Synths/xy_flutebass_3.wav', ['flute', 'bass']],
    ['Copper Pack/synth loops/xy_96_guitarflute_Gm.wav', ['guitar', 'flute']],
  ])('are what a synth is like in a folder of synths: %s', (path, parts) => {
    expect(family(path)).toBe('synth')
    for (const part of parts) expect(tags(path)).toContain(part)
  })

  it('are one instrument where the first says how low the other plays', () => {
    expect(family('Copper Pack/synth loops/xy_syn96_bassclarinet_Gm.wav')).toBe('winds')
    expect(family('Copper Pack/synth loops/xy_syn96_basstrombone_Gm.wav')).toBe('brass')
    expect(tags('Copper Pack/synth loops/xy_syn96_bassclarinet_Gm.wav')).toContain('clarinet')
  })

  it.each([
    ['Copper/xy_saxpiano_3.wav', ['saxophone']],
    ['Copper/xy_subsynth_3.wav', ['sub']],
    ['Copper/xy_grandpiano_3.wav', ['grand']],
    ['Copper/xy_oohaah_3.wav', ['ooh', 'aah']],
    ['Copper/xy_voxpad_3.wav', ['voice']],
  ])('are both among the words of %s', (path, parts) => {
    for (const part of parts) expect(tags(path)).toContain(part)
  })

  it('are none in a word that only begins and ends so', () => {
    for (const drum of ['tom', 'cat']) expect(tags('Copper/Tomcat 3.wav')).not.toContain(drum)
    expect(tags('Copper/Rainforest 3.wav')).not.toContain('rain')
  })

  it('are one where the word has a line of its own in the table', () => {
    expect(family('Copper Pack/synth loops/xy_syn96_bassguitar_Gm.wav')).toBe('bass')
  })

  it('are the last of them in any other, and one in a folder of synths is what it is', () => {
    expect(family('Copper Pack/guitar loops/xy_96_fluteguitar_Gm.wav')).toBe('guitar')
    expect(family('Copper Pack/xy_fluteguitar_3.wav')).toBe('guitar')
    expect(family('Copper Pack/synth loops/xy_syn96_guitar_Gm.wav')).toBe('guitar')
    expect(family('Copper Pack/synth loops/xy_syn96_copperguitar_Gm.wav')).toBe('guitar')
    // The first can also be how the other is played.
    expect(family('Copper Pack/synth loops/xy_syn96_leadguitar_Gm.wav')).toBe('guitar')
  })
})

describe('what a sound does', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/EFX/xy_STRING_RISE7_96bpm_G.wav', 'riser'],
    ['Copper Pack/Strings/String Rise 3.wav', 'riser'],
    ['Copper Pack/Synths/Synth Rise 3.wav', 'riser'],
    ['Copper Pack/FX/Vocal Riser 3.wav', 'riser'],
    ['Copper Pack/Riser Vocal 3.wav', 'riser'],
    ['Copper Pack/Synth Sweep 3.wav', 'whoosh'],
    ['Copper Pack/Pads/Pad Sweep 3.wav', 'whoosh'],
    ['Copper Pack/Guitar Whoosh 3.wav', 'whoosh'],
    ['Copper Pack/Synths/Synth Sweep Down 3.wav', 'fall'],
    ['Copper Pack/Synths/Synth Fall 3.wav', 'fall'],
    ['Copper Pack/Cymbals/Reverse Cymbal 3.wav', 'riser'],
    ['Copper Pack/Reversed Crash 3.wav', 'riser'],
    ['Copper Pack/FX/Rev Cymbal 3.wav', 'riser'],
    ['Copper Pack/FX/Crash Reverse 3.wav', 'riser'],
    ['Copper Pack/Vocals/Reverse Cymbal 3.wav', 'riser'],
    ['Copper Pack/Sax Rise 3.wav', 'riser'],
    ['Copper Pack/Bell Rise 3.wav', 'riser'],
    ['Copper Pack/Cymbal Rise 3.wav', 'riser'],
    // What follows says which one it is, or how it sounds, and is no title.
    ['Copper Pack/Guitar Rise B.wav', 'riser'],
    ['Copper Pack/String Rise Dark.wav', 'riser'],
    ['Copper Pack/String Rise Sample.wav', 'riser'],
    ['Copper Pack/String Rise One Shot.wav', 'riser'],
    ['Copper Pack/String Rise FX.wav', 'riser'],
    ['Copper Pack/String Rise Glitch 3.wav', 'riser'],
  ])('says more than what it is made of: %s is the %s', (path, says) => {
    expect(once(path)).toBe(says)
  })

  it('is a word of a title before an instrument, or in a folder of one', () => {
    expect(once('Copper Pack/Strings/Rise Of The Lantern 3.wav')).toBe('strings')
    expect(once('Copper Pack/Low Rise Piano 3.wav')).toBe('piano')
    expect(once('Copper Pack/Piano Lantern Rise 3.wav')).toBe('piano')
    expect(once('Copper Pack/Guitars/Grand Rise 3.wav')).toBe('guitar')
    expect(once('Copper Pack/Vocal Fall In Love 3.wav')).toBe('voice')
    expect(once('Copper Pack/Vocals/Clap Rise 3.wav')).toBe('voice')
    // "Drop" is one more often than it says what a sound does.
    expect(once('Copper Pack/Bass Shots/Reese Drop F.wav')).toBe('bass')
    expect(round('Copper Pack/Cello Rise 96 Gm.wav')).toBe('strings')
    // Players of these call the end of a note a fall.
    expect(once('Copper Pack/Trumpet Fall 3.wav')).toBe('brass')
    expect(once('Copper Pack/Reverse Guitar 3.wav')).toBe('guitar')
    // A long bass of a drum machine falls by itself, and a note with its octave goes nowhere.
    expect(once('Copper Pack/808s/808 Fall 3.wav')).toBe('bass')
    expect(once('Copper Pack/808 Bass Fall 3.wav')).toBe('bass')
    expect(once('Copper Pack/Piano Fall 2 A#4.wav')).toBe('piano')
  })

  it('is a word of the title of a loop, but where a folder is of effects', () => {
    expect(round('Copper Pack/Loops/Organ/xy_90_Organ_Rise.wav')).toBe('organ')
    expect(round('Copper Pack/Loops/xy_90_Gtr_Fall_Beat.wav')).toBe('guitar')
    expect(round('Copper Pack/String Sweeps 96 Am.wav')).toBe('strings')
    expect(round('Copper Pack/Bass Loops/Bass Fall D# Minor.wav')).toBe('bass')
    expect(once('Copper Pack/Bass Loops/Bass Fall D# Minor.wav')).toBe('fall')
    // A pack that is called after a hiss or a siren is none of effects.
    expect(round('Copper Static/Loops/xy_90_Flute_Rise_Gm.wav')).toBe('winds')
    expect(round('Siren Lantern/Sax Loops/Sax_Rise_Bb_minor_96.wav')).toBe('winds')
    expect(round('Copper Dogs/Loops/xy_90_Flute_Rise_Gm.wav')).toBe('winds')
    expect(round('Big Sweep/Loops/xy_90_Gtr_Fall_Beat.wav')).toBe('guitar')
    expect(round('Copper Pack/FX Loops/xy_90_Synth_Rise.wav')).toBe('riser')
    expect(round('Copper Pack/EFX/xy_STRING_RISE7_96bpm_G.wav')).toBe('riser')
    expect(round('Copper Risers/Take Two/String_Rise_96_Am.wav')).toBe('riser')
    // Or where the name says so itself.
    expect(round('Copper Pack/Loops/xy_fx_string_rise_96_Am.wav')).toBe('riser')
    expect(round('Copper Pack/Loops/Vocal Riser 90.wav')).toBe('riser')
  })

  it('is no fall where it goes round among basses', () => {
    expect(round('Copper Kit/Bass Loops/Bass Drop 96 Fm.wav')).toBe('bass')
    expect(round('Copper Kit/Bass Loops/Sweep Down 96.wav')).toBe('fall')
    expect(round('Copper Kit/FX Loops/Sub Drop 96.wav')).toBe('fall')
  })

  it.each([
    'Copper Kit/xy SFX/FX Sub Bangs/xy FX Sub 3.wav',
    'Copper Kit/FX/Sub 3.wav',
    'Copper Kit/FX/Drop 3.wav',
    'Copper Kit/FX/fx_boom_01.wav',
    'Copper Kit/FX/Bang 3.wav',
    'Copper Kit/Impacts/Sub 3.wav',
    'Copper Kit/Impacts/Sub Drop 3.wav',
    'Copper Kit/xy FX Sub 3.wav',
    'Copper Kit/Hits/xy_Sub_Drop_Impact_Boom.wav',
    'Copper Kit/FX/Subs/Sub 3.wav',
    'Copper Kit/Impacts/Sub Drops/Drop 3.wav',
    'Copper Kit/FX/Sub Hits/Lantern 3.wav',
    'Copper Kit/FX/Sub Hits/Sub Hit 3.wav',
    'Copper Kit/Risers & Impacts/One Shots/Sub 3.wav',
    'Copper Kit/FX/One Shots/Sub 3.wav',
    'Copper Kit/fx/xy_fx_lowboom.wav',
    'Copper Kit/fx/xy_fx_boomer.wav',
  ])('is an impact where a deep one is among effects: %s', (path) => {
    expect(once(path)).toBe('impact')
  })

  it.each<[path: string, family: SoundFamily]>([
    ['Copper Kit/Sub 3.wav', 'bass'],
    ['Copper Kit/Bass/Sub 3.wav', 'bass'],
    ['Copper Kit/Sub Hit 3.wav', 'bass'],
    // "Radio" is the title of a pack.
    ['Copper Radio/Sub 3.wav', 'bass'],
    ['Copper Kit/FX/Sub Bass 3.wav', 'bass'],
    ['Copper Kit/FX/Sub Drop 3.wav', 'fall'],
    ['Copper Kit/808s/Sub Boom 3.wav', 'bass'],
    ['Copper Kit/808s/Subs/Sub 3.wav', 'bass'],
    ['Copper Kit/Bass Loops/Subs/Sub 3.wav', 'bass'],
    ['Copper FX/Bass Loops/Subs/Sub 3.wav', 'bass'],
    ['Copper Kit/Bass Shots/Bass Drop 3.wav', 'fall'],
  ])('is none in any other: %s is the %s', (path, says) => {
    expect(once(path)).toBe(says)
  })
})
