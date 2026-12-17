import { describe, expect, it } from 'vitest'
import { readName } from '../names'
import { type SoundFamily } from '../types'

const family = (path: string): SoundFamily | null => readName(path).family?.value ?? null
/** What a path says of a sound that is played once, and of one that goes round. */
const once = (path: string): SoundFamily | null => readName(path).once.family?.value ?? null
const round = (path: string): SoundFamily | null => readName(path).round.family?.value ?? null

describe('the folders that the sounds of a pack are sorted into', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Copper Pack/Guitars/Loops/Street Lantern 90.wav', 'guitar'],
    ['Copper Pack/Guitars/Loops/96 BPM/Street Lantern 96.wav', 'guitar'],
    ['Copper Pack/Guitars/Loops/Lead 3 96.wav', 'guitar'],
    ['Copper Pack/Live Guitars/Loops/Street Lantern 90.wav', 'guitar'],
    ['Copper Pack/Guitar Loops/Big Hit 90 Am.wav', 'guitar'],
    ['Copper Pack/Guitar Loops/Slow Explosion 90.wav', 'guitar'],
    ['Copper Pack/Bass/One Shots/Paper Boat.wav', 'bass'],
    ['Copper Pack/Kicks/One Shots/Door 3.wav', 'kick'],
    ['Copper Pack/Kick Samples/One Shots/Door 3.wav', 'kick'],
    ['Copper Pack/Kicks/Hits/Door 3.wav', 'kick'],
    ['Copper Pack/Snares/Samples/Vinyl 3.wav', 'snare'],
    ['Copper Pack/Toms/One Shots/Impact 3.wav', 'tom'],
    ['Copper Pack/Sweeps/One Shots/Door 3.wav', 'whoosh'],
    ['Copper Pack/01 Vocals/One Shots/Clap For Cedar.wav', 'voice'],
    ['Copper Pack/Strings/Loops/CP3_90.wav', 'strings'],
  ])('say what %s is, which is of the %s and has a title', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it.each<[path: string, family: SoundFamily]>([
    // These words are no title, or say what the folder says.
    ['Copper Pack/Kicks/One Shots/Snare 3.wav', 'snare'],
    ['Copper Pack/Guitars/One Shots/Piano 3.wav', 'piano'],
    ['Copper Pack/Foley/One Shots/Door 3.wav', 'foley'],
    ['Copper Pack/Impacts/One Shots/Big Hit 3.wav', 'impact'],
    // And these folders have titles of their own.
    ['Copper Vocals/One Shots/Clap 3.wav', 'clap'],
    ['Drone Copper/Samples/Sweep 3.wav', 'whoosh'],
    ['Fall/Door 3.wav', 'foley'],
  ])('leave %s what its name says, of the %s', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it('make a sound no less sure to be what its name says too', () => {
    const sure = (path: string) => readName(path).family?.sure
    expect(sure('Copper Pack/Sweeps/One Shots/Sweep 3.wav')).toBe(sure('Sweep 3.wav'))
    const beats = 'Copper Pack/Drum Loops'
    expect(sure(`${beats}/xy_drm96_tops2.wav`)).toBe(sure(`${beats}/xy_drm96_lantern.wav`))
  })
})

describe('a folder that says only a tempo or a key', () => {
  it.each<[path: string, family: SoundFamily]>([
    ['Paper Breaks/140 BPM/140_LanternHat_Dry.wav', 'beat'],
    ['Paper Breaks/140/Copper Ride 3.wav', 'beat'],
    ['Breaks/Slow/140bpm/Tin Snare 3.wav', 'snare'],
    ['Paper Guitars/96 BPM/Lead 3.wav', 'guitar'],
    ['Paper Guitars/90-99 BPM/Lead 3.wav', 'guitar'],
    ['Paper Cellos/96 Dm/Pad Slow.wav', 'strings'],
    ['Paper Cellos/96/Dm/Pad Slow.wav', 'strings'],
  ])('%s lies in the one above it, so it is of the %s', (path, says) => {
    expect(round(path)).toBe(says)
  })

  it('makes no beat of the loop of one drum in a folder of breaks', () => {
    expect(round('Paper Breaks/xy_140_Hat_Loop_3.wav')).toBe('hat')
    expect(round('Paper Breaks/140 BPM/Copper Snare Loop.wav')).toBe('snare')
    expect(round('Paper Breaks/Copper Kick Snare Loop.wav')).toBe('beat')
  })

  it('makes no beat of the single drums in it, and no folder of one that says loops', () => {
    expect(once('Paper Breaks/140 BPM/Copper Ride 3.wav')).toBe('cymbal')
    expect(round('Paper Breaks/Loops/Copper Ride 3.wav')).toBe('cymbal')
    expect(round('Paper Breaks/140 BPM Hats/Copper 3.wav')).toBe('hat')
    expect(family('Paper Guitars/Takes/Lead 3.wav')).toBe('lead')
  })
})

describe('the word for one drum in the name of a loop', () => {
  it.each<[path: string, family: SoundFamily]>([
    // The folder says that they are drums, and the name which.
    ['Copper Pack/Drum Loops/xy_drm96_rattle5.wav', 'shaker'],
    ['Copper Pack/Drum Loops/96/xy_96_stick.wav', 'percussion'],
    ['Copper Pack/Loops/Drum Beats/xy_96_rattle.wav', 'shaker'],
    // What is put on top of a break is no break.
    ['Nine Old Breaks/Wide Bongo Topper.wav', 'percussion'],
    ['Nine Old Breaks/Copper Shaker Layer.wav', 'shaker'],
    ['Nine Old Breaks/Wide Rattle Topper.wav', 'shaker'],
    ['Nine Old Breaks/Wide CLAPS57 Topper.wav', 'clap'],
    ['Nine Old Breaks/Copper Hat Loops 3.wav', 'hat'],
  ])('says that %s is the %s', (path, says) => {
    expect(round(path)).toBe(says)
  })

  it.each([
    // All that is named here is that they are on top, or there are several.
    'Nine Old Breaks/Wide Lantern Topper.wav',
    'Copper Loops/Wide Lantern Topper.wav',
    'Copper Loops/xy_drm96_lantern_top.wav',
    'Copper Loops/xy_96_lantern_top2.wav',
    'Copper Loops/Drum Top Lantern 96.wav',
    'Nine Old Breaks/Copper Hat 3.wav',
    'Copper Pack/Drum Loops/xy_96_hat_snare.wav',
    'Copper Pack/Drum Loops/xy_96_slow_sizzle.wav',
  ])('leaves %s a beat', (path) => {
    expect(round(path)).toBe('beat')
  })

  it.each([
    // The word is of a title here, or says which side of something.
    ['Copper Loops/Top Of The Lantern 96.wav', null],
    // Nor where a sentence ends in it.
    ['Copper Loops/Lantern on Top 96.wav', null],
    ['Copper Loops/Over the Top 96.wav', null],
    ['Copper Songs/Seen from Lantern Top.wav', null],
    ['Copper Songs/Straight off Lantern Top.wav', null],
    ['Copper Songs/Part of Lantern Top.wav', null],
    ['Copper Songs/The Lantern Top.wav', null],
    ['Copper Songs/Way over Lantern Top.wav', null],
    ['Copper Songs/Ocean from the Cliff Top.wav', 'ambience'],
    ['Copper Loops/Top Lantern Synth 96.wav', 'synth'],
    ['Copper Loops/Lantern Synth Top.wav', 'synth'],
    ['Copper Loops/Snare Top 3.wav', 'snare'],
  ])('is not "top" in %s', (path, says) => {
    expect(round(path)).toBe(says)
  })
})
