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
