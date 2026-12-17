import { describe, expect, it } from 'vitest'
import { mergeNames, readName, readWords } from '../names'
import { type SoundFamily } from '../types'

const family = (path: string): SoundFamily | null => readName(path).family?.value ?? null
const tags = (path: string): readonly string[] => readName(path).tags
/** What a name says of a sound that is played once, and of one that goes round. */
const once = (path: string): SoundFamily | null => readName(path).once.family?.value ?? null
const round = (path: string): SoundFamily | null => readName(path).round.family?.value ?? null

type Case = [path: string, family: SoundFamily | null, tag?: string]

describe('an instrument and what it does', () => {
  it.each<Case>([
    ['Nylon Guitar Lead 3.wav', 'guitar', 'lead'],
    ['Slow_String_Lead_96_Gm.wav', 'strings', 'lead'],
    ['Mandolin Pluck Cedar.wav', 'guitar', 'pluck'],
    ['Amber Loops/amber_mandolin_loop_pluck_3_96_Am.wav', 'guitar', 'pluck'],
    ['Copper Kit/Lantern_stab_D_slow_horn.wav', 'brass', 'stab'],
    ['Piano Stab Gm.wav', 'piano', 'stab'],
    ['Guitar Pad.wav', 'guitar', 'pad'],
    ['Flute Arp 100.wav', 'winds', 'arp'],
    ['Vocal Pad Cm.wav', 'voice', 'pad'],
    ['Slow Kick Stab.wav', 'kick', 'stab'],
    ['Guitars/Lead 04.wav', 'guitar', 'lead'],
    ['Cellos/Pad Slow.wav', 'strings', 'pad'],
    ['Guitar Loops/96 BPM/Pluck 2.wav', 'guitar', 'pluck'],
    ['Guitar Loops/96 BPM/Synth 2.wav', 'guitar', 'synth'],
    ['Marimba Pluck 2.wav', 'mallet', 'pluck'],
    ['Basses/Pluck 2.wav', 'bass', 'pluck'],
    ['Bass Synth 3.wav', 'bass', 'synth'],
    // In the name of its folder as well.
    ['Guitar Pads/3.wav', 'guitar', 'pad'],
    ['Guitar Ambience/Lead 2.wav', 'guitar', 'lead'],
    ['Guitar FX/Lead 5.wav', 'guitar', 'lead'],
    ['String Pads/Lead 3.wav', 'strings', 'lead'],
    ['Horn Stabs/Lead 3.wav', 'brass', 'lead'],
  ])('%s is of the %s, and keeps the other as a tag', (path, says, tag) => {
    expect(family(path)).toBe(says)
    expect(tags(path)).toContain(tag)
  })

  it.each<Case>([
    // The later of two instruments, as ever.
    ['Trumpet Bass Cedar.wav', 'bass'],
    // A word that is as often what a tone is like makes no instrument of it.
    ['Bell Pad Slow.wav', 'pad', 'bell'],
    ['Growl Lead.wav', 'lead', 'growl'],
    ['Scream Lead 4.wav', 'lead', 'scream'],
    // A title farther up, or a folder of both, says nothing of which it is.
    ['Guitar Dreams/Loops/Pluck 2.wav', 'pluck'],
    ['Guitars & Leads/Lead 1.wav', 'lead'],
    ['Lead Synth 3.wav', 'lead', 'synth'],
    // A beat is no instrument, and these drums only were one.
    ['Beats/Lead 1.wav', 'lead'],
    ['Piano Drums/Stab 2.wav', 'stab'],
  ])('%s is %s', (path, says, tag) => {
    expect(family(path)).toBe(says)
    if (tag) expect(tags(path)).toContain(tag)
  })
})

describe('what is sung', () => {
  it.each<Case>([
    ['Moon Vocals/Clap Along 124bpm.wav', 'voice', 'clap'],
    ['Female Vocals/Ride Slow.wav', 'voice', 'ride'],
    ['Vocals/Slow Sweep.wav', 'voice', 'sweep'],
    ['Vocal Pack/Slow Drop Two.wav', 'voice', 'drop'],
    ['Vocal Pack/Cedar Bass Drop Two.wav', 'voice', 'drop'],
    ['Vocal Pack/One More Beat.wav', 'voice', 'beat'],
    ['Acapellas/Takes/Slow/Paper Lantern Lead.wav', 'voice', 'lead'],
    ['Vox Long Break.wav', 'voice', 'break'],
    ['Vocals/Ohh 3.wav', 'voice', 'open'],
    ['Vox Ohh 3.wav', 'voice', 'open'],
    ['Choirs/Fall Slow.wav', 'choir', 'fall'],
  ])('%s is of the %s', (path, says, tag) => {
    expect(family(path)).toBe(says)
    expect(tags(path)).toContain(tag)
  })

  it.each<Case>([
    ['Vocals/Drums/Clap 2.wav', 'clap'],
    // A style of music.
    ['Vocal Trance/Loops/Beat 2.wav', 'beat'],
    ['Vocals & Beats/Beat 2.wav', 'beat'],
    // Nobody sings of these, and a mouth can make them.
    ['Vocal Pack/Kick 3.wav', 'kick'],
    ['Vocal Snare 3.wav', 'snare'],
    ['Vocals/Snare 2.wav', 'snare'],
    ['Vocals/Hat 2.wav', 'hat'],
    ['Vocals/Riser 2.wav', 'riser'],
    ['Vocals/Vocal Whoosh 2.wav', 'whoosh'],
    ['Choirs/Choir Impact 2.wav', 'impact'],
    ['Beatbox/HH 2.wav', 'hat'],
    ['Vocal Open Hat 2.wav', 'hat'],
    ['Vox Clap 3.wav', 'clap'],
    ['Beatbox/Beatbox Kick 3.wav', 'kick'],
    ['Vocals/Vocal Choir 3.wav', 'choir'],
    ['Kick Hey 3.wav', 'kick'],
    ['Vocals/Guitar 1.wav', 'guitar'],
    // Titles are made of some words for voices too.
    ['Hey Cedar/Clap 3.wav', 'clap'],
  ])('%s is %s, and not sung', (path, says) => {
    expect(family(path)).toBe(says)
  })
})

describe('what was recorded in a place', () => {
  it.each<Case>([
    ['Field Recordings/Ferry Ride.wav', 'ambience', 'ride'],
    ['Field Recordings/Cities/Upper Falls.wav', 'ambience', 'fall'],
    ['Ambience/Glass Crash.wav', 'ambience', 'crash'],
    ['Field Recording Ski Lift Ride 3.wav', 'ambience', 'ride'],
    ['Traffic Crash 3.wav', 'ambience', 'crash'],
  ])('%s is of the %s, and keeps what happens there as a tag', (path, says, tag) => {
    expect(family(path)).toBe(says)
    expect(tags(path)).toContain(tag)
  })

  it.each<Case>([
    ['Field Recordings/Kick 3.wav', 'kick'],
    ['Field Recordings/Drums/Crash 3.wav', 'cymbal'],
    ['Field Recordings/Percussion/Crash 3.wav', 'cymbal'],
    ['Field Recordings/Bell 3.wav', 'bell'],
    ['Ambience/Riser 3.wav', 'riser'],
    // The title of a pack, and no place that was recorded.
    ['City Loops/Ride 3.wav', 'cymbal'],
  ])('%s is %s, as the name says', (path, says) => {
    expect(family(path)).toBe(says)
  })
})

describe('words for places, moods and things', () => {
  it('add up, so that several of them beat one that comes later', () => {
    expect(family('Rain Street Night City Texture.wav')).toBe('texture')
    expect(family('Rain Street Night City Rumble.wav')).toBe('ambience')
    expect(family('Night Rumble.wav')).toBe('texture')
    const sure = (path: string) => readName(path).family?.sure ?? 0
    expect(sure('Rain Street Night.wav')).toBeGreaterThan(sure('Rain.wav'))
  })

  it.each<Case>([
    ['Guitar Texture Slow.wav', 'guitar', 'texture'],
    ['Vocal Texture Slow.wav', 'voice', 'texture'],
    ['Cello Whispers.wav', 'strings', 'whisper'],
    ['Organ Winds Cedar 96.wav', 'organ', 'winds'],
    ['Synth Scrape Cedar 3.wav', 'synth', 'scrape'],
    ['Boom 808 Cedar.wav', 'bass', 'boom'],
    ['808 Slow Boom G.wav', 'bass', 'boom'],
    ['Kick Impact.wav', 'kick', 'impact'],
    ['Kicks/Deep Explosion.wav', 'kick', 'explosion'],
    ['Kick Grooves/Deep Explosion.wav', 'kick', 'explosion'],
    ['Shaker Loop Small Bells.wav', 'shaker', 'bell'],
    ['Storm Chords.wav', 'stab', 'storm'],
    ['Slow Chords Atmos.wav', 'stab', 'atmosphere'],
    ['Synth Uplift 3.wav', 'synth', 'uplift'],
    ['Drum Loops/Subway 120.wav', 'beat', 'subway'],
    ['Drum Loop Foley 3.wav', 'beat', 'foley'],
    ['Guitar Loops/96/Harbor 3.wav', 'guitar', 'harbour'],
    ['Guitar Noise 3.wav', 'guitar', 'noise'],
    ['Guitars/Fall 3.wav', 'guitar', 'fall'],
    ['Pads/Sweep 3.wav', 'pad', 'sweep'],
    ['Synths/Slow Drop 3.wav', 'synth', 'drop'],
    ['Synths/Rain 3.wav', 'synth', 'rain'],
    ['Percussion/Paper 3.wav', 'percussion', 'paper'],
    ['Paper Perc 3.wav', 'percussion', 'paper'],
    ['Slow Percussion Door 96.wav', 'percussion', 'door'],
    ['Foley Percussion/07.wav', 'percussion', 'foley'],
    ['Chords/Rain 3.wav', 'stab', 'rain'],
    ['Impacts/Door 3.wav', 'impact', 'door'],
    ['Whooshes/Paper 3.wav', 'whoosh', 'paper'],
  ])('%s is %s, and they say what it is like', (path, says, tag) => {
    expect(family(path)).toBe(says)
    expect(tags(path)).toContain(tag)
  })

  it.each<Case>([
    ['City Traffic Horns.wav', 'ambience'],
    ['Whisper Texture Eerie.wav', 'texture'],
    ['Winds/C4.wav', 'winds'],
    ['808 Kick Boom.wav', 'kick'],
    ['Drum Loops/Vinyl Crackle.wav', 'texture'],
    ['Drums/FX 3.wav', 'effect'],
    ['Drums/Explosion 3.wav', 'impact'],
    // In a folder of music it is a title only of what goes round.
    ['Drums/Laser 2.wav', 'effect'],
    ['Metal Scrape 3.wav', 'foley'],
    ['Paper Stomp 3.wav', 'foley'],
    ['Uplift 3.wav', 'riser'],
    ['Subway 3.wav', 'ambience'],
    // "Rain" and "forest" are places wherever they stand, "night" and "water" only near by.
    ['Rain/Heavy/Long/07.wav', 'ambience'],
    ['Water/07.wav', 'ambience'],
    ['FX/Slow/3.wav', 'effect'],
    ['FX/fx_07.wav', 'effect'],
    ['FX/fx_drop_01.wav', 'impact'],
    ['FX/fx_transition_01.wav', 'whoosh'],
    ['FX/FX Vinyl 3.wav', 'texture'],
    ['Drum FX 3.wav', 'effect'],
    ['Tonal Scrape 3.wav', 'foley'],
    ['Guitars/Foley 3.wav', 'foley'],
    ['Guitars/Riser 3.wav', 'riser'],
    ['Stabs/Sub Drop 3.wav', 'fall'],
    ['Noise/Door 3.wav', 'foley'],
    // A folder can be called after autumn, too.
    ['Fall/Door 3.wav', 'foley'],
    ['Chord Riser 3.wav', 'riser'],
    ['Guitar Impact 3.wav', 'impact'],
    ['Kick Dreams/Slow/Impact 3.wav', 'impact'],
    ['808 Impact 3.wav', 'impact'],
    ['808 Bell 3.wav', 'bell'],
  ])('%s is %s as it was', (path, says) => {
    expect(family(path)).toBe(says)
  })

  it('are a title beside a melody, or far above the sound', () => {
    expect(readName('Melody Loop Cedar Rain 96.wav')).toMatchObject({
      family: null,
      group: 'tuned',
    })
    expect(readName('Night River Pack/Melody 3.wav')).toMatchObject({
      family: null,
      group: 'tuned',
    })
    expect(readName('Melodies/Rain 3.wav')).toMatchObject({ family: null, group: 'tuned' })
    expect(readName('Night Water Sessions/Loops/xy 07.wav').family).toBeNull()
    expect(readName('Radio Dreams/Loops/xy 07.wav').family).toBeNull()
    expect(readName('Toy Robot Drums 3.wav')).toMatchObject({ family: null, group: 'drums' })
    expect(tags('Toy Robot Drums 3.wav')).toContain('robot')
  })

  it.each<Case>([
    ['Guitars/Paper Lantern 2.wav', 'guitar', 'paper'],
    ['Guitars/Low Hum 2.wav', 'guitar', 'hum'],
    ['Stabs/Creak 3.wav', 'stab', 'creak'],
    // What a snare was made of.
    ['Snares/Door Slam 3.wav', 'snare', 'door slam'],
  ])('%s is %s, as its folder says, and they are its title', (path, says, tag) => {
    expect(once(path)).toBe(says)
    expect(round(path)).toBe(says)
    expect(tags(path)).toContain(tag)
  })

  it('are the title of a loop that has a key', () => {
    const lantern = readName('Loops/Paper Lantern 90 Cm.wav')
    expect(lantern).toMatchObject({ family: null, group: 'tuned' })
    expect(lantern.tags).toContain('paper')
    expect(family('Synth Loops/Rain 90 Cm.wav')).toBe('synth')
    expect(readName('Forest/Loops/xy 90 Cm.wav')).toMatchObject({ family: null, group: 'tuned' })
    expect(readName('Loops/Rise 90 Cm.wav')).toMatchObject({ family: null, group: 'tuned' })
    // Nothing is called a hiss, and a texture in a key is one.
    expect(family('Loops/White Noise 90 Cm.wav')).toBe('noise')
    expect(family('Loops/Paper Texture 90 Cm.wav')).toBe('texture')
    // Without a key and a tempo, or played once, nobody knows that it is music.
    expect(family('Loops/Paper Lantern 3.wav')).toBe('foley')
    expect(once('Loops/Paper Lantern 90 Cm.wav')).toBe('foley')
    expect(family('Field Recordings/Door 3.wav')).toBe('foley')
  })
})

describe('two words for a group', () => {
  it('mean the later of them', () => {
    expect(readName('Drum Melody 3.wav')).toMatchObject({ family: null, group: 'tuned' })
    expect(readName('Melody Drums 3.wav')).toMatchObject({ family: null, group: 'drums' })
  })
})

describe('two words that say as much', () => {
  it.each<Case>([
    ['Flute Bass 3.wav', 'bass', 'flute'],
    ['Kick Bass 3.wav', 'bass', 'kick'],
    // But for the one that the folder says too, where the other is no riser that it plays.
    ['Snares/Snare Clap 3.wav', 'snare', 'clap'],
    ['Guitars/Guitar Riser 3.wav', 'riser', 'guitar'],
  ])('mean the later of them: %s is %s', (path, says, tag) => {
    expect(once(path)).toBe(says)
    expect(tags(path)).toContain(tag)
  })
})

describe('a nearer folder of drums or melodies', () => {
  it('says more than the title of the pack', () => {
    for (const pack of ['Guitar Pack', 'Vocals', 'Forest', 'FX', 'Impacts']) {
      const { once: single, round: loop } = readName(`${pack}/Drums/07.wav`)
      expect(single).toMatchObject({ family: null, group: 'drums' })
      expect(loop).toMatchObject({ family: { value: 'beat' } })
    }
    for (const pack of ['Forest', 'FX', 'Impacts']) {
      expect(readName(`${pack}/Melodies/07.wav`)).toMatchObject({ family: null, group: 'tuned' })
    }
    expect(readName('Drum Loops/Melodies/07.wav')).toMatchObject({ family: null, group: 'tuned' })
    expect(readName('Copper Drums/Melodic/07.wav')).toMatchObject({ family: null, group: 'tuned' })
    // A guitar can play them.
    expect(family('Guitar Pack/Melodies/07.wav')).toBe('guitar')
  })

  it('says no more than what they are like where it is called melodic', () => {
    expect(family('Kicks/Melodic/07.wav')).toBe('kick')
    expect(family('Textures/Melodic/07.wav')).toBe('texture')
    expect(family('Risers/Melodic/07.wav')).toBe('riser')
    for (const path of ['Drum Loops/Melodic 3.wav', 'Kicks/Melody 3.wav', 'Melodic/07.wav']) {
      expect(readName(path)).toMatchObject({ family: null, group: 'tuned' })
    }
  })
})

describe('a folder that lists several families', () => {
  it('decides none of them', () => {
    expect(readName('Snares & Claps/07.wav')).toMatchObject({
      family: null,
      group: 'drums',
      among: ['snare', 'clap'],
    })
    for (const folder of ['bells_and_brass', 'Bells, Brass', 'BELLS___BRASS']) {
      expect(readName(`${folder}/Lanternlight.wav`)).toMatchObject({
        family: null,
        group: 'tuned',
        among: ['bell', 'brass'],
      })
    }
    expect(readName('Pads + Vocals/07.wav')).toMatchObject({
      family: null,
      group: null,
      among: ['pad', 'voice'],
    })
  })

  it('needs no mark between several different drums', () => {
    expect(readName('Kicks Snares Hats/07.wav')).toMatchObject({
      family: null,
      group: 'drums',
      among: ['kick', 'snare', 'hat'],
    })
    // A rim shot is played on a snare, so this is one folder of one thing.
    expect(family('Snare Rimshots/07.wav')).toBe('rim')
  })

  it('is no phrase that is read over the mark between two words', () => {
    expect(readName('Bass & Guitars/07.wav')).toMatchObject({
      ...{ family: null, group: 'tuned', among: ['bass', 'guitar'] },
    })
    expect(readName('Bass, Drums/07.wav')).toMatchObject({ family: null, group: null, among: [] })
    expect(family('Bass & Guitar Loop 3.wav')).toBe('bass')
    expect(family('Bass Guitar Loop 3.wav')).toBe('bass')
    // Nor are the drums made of the guitar.
    expect(family('Guitar & Drums Loop 3.wav')).toBe('guitar')
    expect(family('Guitar Drums Loop 3.wav')).toBe('beat')
    // Two lines are only a gap. Three are what an "&" becomes.
    expect(family('Deep__Synth__Bass/07.wav')).toBe('bass')
    // This is a style, and names nothing.
    expect(tags('Drum & Bass/Snare 3.wav')).toEqual(['drum and bass'])
  })

  it('has its mark between two of them, and not before the first', () => {
    expect(family('Moon & Bass Arp/3.wav')).toBe('bass')
    expect(family('Vol 1, Guitar Chords/3.wav')).toBe('guitar')
  })

  it('names none of the drums where it says "drums"', () => {
    expect(readName('Synths & Drums/07.wav')).toMatchObject({
      family: null,
      group: null,
      among: [],
    })
    expect(readName('Drums & Percussion/07.wav')).toMatchObject({
      family: null,
      group: 'drums',
      among: [],
    })
    for (const path of ['Drums & Melodies/07.wav', 'Guitar Pack/Drums & Melodies/07.wav']) {
      expect(readName(path)).toMatchObject({ family: null, group: null, among: [] })
    }
    // Two words for the same are no list.
    expect(family('Guitar Pack/Music & Melodies/07.wav')).toBe('guitar')
  })

  it('has chords among them where it names chords', () => {
    expect(readName('Chords & Pads/07.wav').round).toMatchObject({
      family: null,
      among: ['stab', 'pad'],
    })
  })

  it('leaves it to the name of the file, or to a folder above it, to say which', () => {
    expect(family('Kicks + Hats/Hat 3.wav')).toBe('hat')
    expect(family('Percussion Pack/Shakers & Congas/07.wav')).toBe('percussion')
    expect(family('Guitar Pack/Shakers & Congas/07.wav')).toBeNull()
    // The first letters of one of them.
    expect(readName('Toms & Claps/CL 4.wav').family).toEqual({ value: 'clap', sure: 0.75 })
    expect(family('Toms & Snares/SN4.wav')).toBe('snare')
    expect(family('Claps & Claves/CL 4.wav')).toBeNull()
    // Not one letter, not a number and not a key.
    expect(family('Snares & Claps/S 4.wav')).toBeNull()
    expect(family('808s & Claps/80.wav')).toBeNull()
    expect(family('Ambiences & Pads/Am 4.wav')).toBeNull()
  })

  it('keeps them as words to be found by, where nothing else says which', () => {
    expect(tags('Snares & Claps/Dusty 07.wav')).toEqual(['dusty', 'snare', 'clap'])
    expect(tags('Guitar Pack/Shakers & Congas/07.wav')).toEqual(['shaker', 'conga'])
    expect(tags('Synths & Drums/07.wav')).toEqual(['synth'])
    expect(tags('Kicks + Hats/Hat 3.wav')).toEqual([])
  })

  it('is none where one word says what the other is like, or where both are one family', () => {
    expect(readName('Laser Vocal Loops/07.wav')).toMatchObject({ family: { value: 'voice' } })
    expect(readName('Violin FX/07.wav')).toMatchObject({ family: { value: 'strings' } })
    expect(readName('Rain & Thunder/07.wav')).toMatchObject({ family: { value: 'ambience' } })
  })
})

describe('a code', () => {
  it('that begins the name of a file and of its folder is the code of the pack', () => {
    expect(readName('CP3_Slow_Strings/CP3_90_Dm_04.wav')).toMatchObject({
      family: { value: 'strings' },
    })
    expect(tags('CP3_Slow_Strings/CP3_90_Dm_04.wav')).not.toContain('clap')
    expect(family('SD_Strings/SD_90_Dm_04.wav')).toBe('strings')
    expect(family('hh_slow_bass/hh_90_04.wav')).toBe('bass')
    // In a folder that does not begin with them they are a drum.
    expect(family('Slow Bass/HH_90_04.wav')).toBe('hat')
    expect(family('Moon HH Bass/HH_90_04.wav')).toBe('hat')
    expect(family('CH_Samples/CH_04.wav')).toBe('hat')
    expect(family('RS/RS_04.wav')).toBe('rim')
    expect(family('Pocket Kit/RS9.wav')).toBe('rim')
  })

  it('is no word in full, and leaves the other words of the name', () => {
    expect(family('CP3_Slow_Strings/CP3_90_Flute_04.wav')).toBe('winds')
    expect(family('SNARE_Moon_Strings/SNARE_90_04.wav')).toBe('snare')
    expect(family('Hat Moon Strings/Hat 04.wav')).toBe('hat')
    expect(family('Slow Sub2 Cm.wav')).toBe('bass')
    expect(family('Deep Kicks2/07.wav')).toBe('kick')
    expect(family('VOX_Strings/VOX_04.wav')).toBe('voice')
    expect(family('808s/808 Noise 3.wav')).toBe('bass')
  })

  it('is the drum in a folder of several drums that begins with the same one', () => {
    expect(family('BD SD/BD 12.wav')).toBe('kick')
    expect(family('KIK SNR/KIK 12.wav')).toBe('kick')
    expect(family('HAT_TOM_PRC/HAT_01.wav')).toBe('hat')
  })

  it.each<Case>([
    ['FX03_Slow_Moon.wav', 'effect'],
    ['Arp3 Slow 120 Cm.wav', 'synth', 'arp'],
    ['SUB3_90_CM.wav', 'bass', 'sub'],
    ['Hey3 Slow.wav', 'voice', 'hey'],
    ['Cat3 Slow.wav', 'effect', 'cat'],
    ['bs3_slow_Cm.wav', 'bass'],
    ['Arp2 Slow/07.wav', 'synth', 'arp'],
    ['FX2 Slow/07.wav', 'effect'],
    // These are no words, and stand for a drum nowhere.
    ['BS4_96_Slow.wav', null],
    ['EP3_90_Slow.wav', null],
    ['BS3 Slow/07.wav', null],
    ['BS3.wav', 'bass'],
    ['EP 3 Slow.wav', 'keys', 'electric piano'],
    ['Slow EP3.wav', 'keys', 'electric piano'],
    ['FM_Slow_3.wav', 'synth', 'fm'],
  ])('is no short word with a number joined to it: %s is %s', (path, says, tag) => {
    expect(family(path)).toBe(says)
    if (tag) expect(tags(path)).toContain(tag)
  })

  it('is no drum in a folder of an instrument or of voices, or beside a key', () => {
    expect(family('Flutes/RS8_90_04.wav')).toBe('winds')
    expect(tags('Flutes/RS8_90_04.wav')).toEqual(['flute'])
    expect(family('Vocals/OH 3.wav')).toBe('voice')
    expect(readName('RS8_90_Dm_04.wav')).toMatchObject({ family: null, group: 'tuned' })
    // A drum machine has these.
    expect(family('RS8_90_04.wav')).toBe('rim')
    expect(family('RS8_90_Slow.wav')).toBe('rim')
    expect(family('Percussion/CB 3.wav')).toBe('percussion')
    expect(family('FX/OH 3.wav')).toBe('hat')
    expect(family('Drums/OH/Slow 90 Cm.wav')).toBe('hat')
    expect(family('Synths & Drums/OH 3.wav')).toBe('hat')
    expect(family('Moon Strings/One Shots/OH 3.wav')).toBe('hat')
  })

  it('is not looked for in a name of signs alone, whose folder says what it is', () => {
    expect(family('Kicks/--.wav')).toBe('kick')
    expect(family('Kicks/().wav')).toBe('kick')
    expect(family('--.wav')).toBeNull()
  })

  it('says nothing in the title of a folder', () => {
    expect(family('Long Tapes EP/Slow 3.wav')).toBeNull()
    expect(family('Nowhere FM/Slow 3.wav')).toBeNull()
    expect(family('BS28 Deep Loops/Slow 3.wav')).toBeNull()
    expect(family('Drums/OH/04.wav')).toBe('hat')
  })
})

describe('what stands before "drums" or "kit"', () => {
  it('says what they are made of', () => {
    for (const path of ['Synth Drums 02.wav', 'Piano Drums/02.wav', 'Vinyl Drums 02.wav']) {
      expect(readName(path)).toMatchObject({ family: null, group: 'drums' })
    }
    expect(tags('Synth Drums 02.wav')).toEqual(['synth'])
    for (const path of ['Vinyl Kit/02.wav', 'Noise Kit/02.wav', 'Synth Kit/02.wav']) {
      expect(readName(path)).toMatchObject({ family: null, group: null })
    }
    expect(family('Guitar Kit/02.wav')).toBe('guitar')
    expect(family('Deep Perc Kit/02.wav')).toBe('percussion')
    expect(family('Snare Drums/02.wav')).toBe('snare')
    expect(family('Steel Drums/02.wav')).toBe('mallet')
    expect(family('Piano Loop With Drums.wav')).toBe('piano')
  })

  it('says so before a drum loop too, but for a voice, which is what beats it', () => {
    expect(readName('Piano Drum Loop 90.wav')).toMatchObject({
      family: { value: 'beat' },
      tags: ['piano'],
    })
    expect(family('Guitar Drum Loops/02.wav')).toBe('beat')
    expect(family('Vocal Drum Loop 90.wav')).toBe('voice')
    // These are two things, and the piano is heard over the drums.
    expect(family('Piano + Drum Loop 90.wav')).toBe('piano')
    // A groove and a drone are what the guitar plays.
    expect(family('Guitar Groove 90.wav')).toBe('guitar')
    expect(family('Guitar Drone 02.wav')).toBe('guitar')
  })

  it('is no hit of an impact in a folder of drum hits', () => {
    for (const path of ['Drum Hits/02.wav', 'Drum One Shots/02.wav', 'Drum Hit 02.wav']) {
      expect(readName(path)).toMatchObject({
        family: null,
        group: 'drums',
        loop: { value: false },
      })
    }
  })

  it('is hardly more than a guess in a folder that only says hits', () => {
    const hit = readName('Hits/02.wav')
    expect(hit.family?.value).toBe('impact')
    expect(hit.family?.sure).toBeLessThan(0.5)
    expect(hit.tags).toContain('hit')
    // With a key it is one of chords, and what goes round is no hit.
    expect(family('Hits/02 Cm.wav')).toBe('stab')
    expect(hit.round.family).toBeNull()
    // What else the folder says decides.
    expect(family('Moon Hits/Kicks/02.wav')).toBe('kick')
    expect(family('Foley Hits/02.wav')).toBe('foley')
    expect(readName('Snares & Hits/02.wav')).toMatchObject({
      family: null,
      among: ['snare', 'impact'],
    })
  })
})

describe('what a name says of a sound that goes round', () => {
  it.each<readonly [path: string, once: SoundFamily | null, round: SoundFamily | null]>([
    ['Kick Snare 7.wav', 'snare', 'beat'],
    ['Drums Kick Hat 7.wav', 'hat', 'beat'],
    // Of a break and a drum in it once it is the drum.
    ['Breaks/Break 3 Snare.wav', 'snare', 'beat'],
    ['Breaks/Break 3 Hits/Break 3 Kick.wav', 'kick', 'beat'],
    ['Drums/Laser 2.wav', 'effect', 'beat'],
    ['Synth Riser 3.wav', 'riser', 'riser'],
    // Both are in the hands of one player, and a rim shot is played on a snare.
    ['Shaker Conga 3.wav', 'percussion', 'percussion'],
    ['Snare Rimshot 3.wav', 'rim', 'rim'],
    ['Percussion Shaker 3.wav', 'shaker', 'shaker'],
    ['Breaks/Hat 9.wav', 'hat', 'beat'],
    ['Breaks/One Two/Street 9.wav', 'ambience', 'beat'],
    ['Breaks/Piano 9.wav', 'piano', 'piano'],
    ['Breaks/Hat Loops/Hat 9.wav', 'hat', 'hat'],
    // The title of a pack, where only the sound can tell whether more plays than the hat.
    ['Dusty Breaks/Loops/Hat 9.wav', 'hat', 'hat'],
    ['Drum Break Slow Hat.wav', 'hat', 'beat'],
    ['Full Drums 7.wav', null, 'beat'],
    ['Bongo Buildup 3.wav', 'riser', 'percussion'],
    ['Buildup 3.wav', 'riser', 'riser'],
    ['Snare Riser 3.wav', 'riser', 'riser'],
    ['Break Whoosh 3.wav', 'whoosh', 'whoosh'],
    ['Hit Parade 3.wav', 'impact', null],
    ['Kick Hit 3.wav', 'kick', 'kick'],
    ['Drum Loop Hat 3.wav', 'hat', 'hat'],
    ['Amen Slow Hat.wav', 'hat', 'beat'],
    ['Breaks/Texture 9.wav', 'texture', 'beat'],
    ['Breaks/Melody 9.wav', null, null],
    // "Chords" says more than a folder of effects or a title far above, and less than one of risers.
    ['FX/Slow Chords 3.wav', 'stab', 'synth'],
    ['Copper Impact/Loops/Slow Chords 3.wav', 'stab', 'synth'],
    ['Beats/Slow Chords 3.wav', 'stab', 'synth'],
    ['Textures/Slow Chords 3.wav', 'texture', 'texture'],
    ['Risers/Slow Chords 3.wav', 'riser', 'riser'],
    // What lies in a folder of one drum is that drum.
    ['Kicks/Chord 3.wav', 'kick', 'kick'],
    ['Kick Loops/Moon/Chord 3.wav', 'kick', 'kick'],
    ['Kick Dreams/Loops/Chord 3.wav', 'stab', 'synth'],
    // No beat is played once, and a guitar can be.
    ['Breaks/One Shots/Laser 3.wav', 'effect', 'beat'],
    ['Beats/Rain 3.wav', 'ambience', 'beat'],
    ['Guitar Loops/One Shots/Paper 3.wav', 'guitar', 'guitar'],
    ['Vocals/Clap Along Ride 3.wav', 'voice', 'voice'],
  ])('%s is %s once and %s round', (path, whenOnce, whenRound) => {
    expect(once(path)).toBe(whenOnce)
    expect(round(path)).toBe(whenRound)
    // A break goes round by its name.
    expect(family(path)).toBe(readName(path).loop?.value ? whenRound : whenOnce)
  })

  it('is as sure of a break as its word is, and less of several drums', () => {
    const sure = (path: string) => readName(path).round.family?.sure
    expect(sure('Drum Break Slow Hat.wav')).toBe(0.92)
    expect(sure('Breaks/Hat 9.wav')).toBe(0.85)
    expect(sure('Kick Snare 7.wav')).toBe(0.8)
    // A top is as sure to be of drums as the word for them beside it, and one drum is no surer for it.
    expect(sure('Copper Loops/xy_drm_120_lantern_top.wav')).toBe(0.8)
    expect(sure('Copper Loops/xy_120_lantern_top.wav')).toBeLessThan(0.7)
    expect(sure('Copper CP Drums 3.wav')).toBe(sure('Copper CP 3.wav'))
  })

  it('is no stab of chords, but something that plays them', () => {
    const chords = { family: { value: 'synth', sure: 0.4 }, group: 'tuned' }
    expect(readName('Slow Chords 3.wav')).toMatchObject({
      family: { value: 'stab' },
      once: { family: { value: 'stab' } },
      round: chords,
    })
    expect(readName('Chord Loop 96 F major.wav')).toMatchObject(chords)
    expect(readName('Chords/96/xy 4.wav').round).toMatchObject(chords)
    expect(round('Chord Stab Loop.wav')).toBe('stab')
    expect(round('Guitar Chords 3.wav')).toBe('guitar')
  })

  it('is what a folder holds, whatever chords are in the title above it', () => {
    const drums = readName('Chord Dreams/Drums/07.wav')
    expect(drums).toMatchObject({ family: null, group: 'drums', among: [] })
    expect(drums.round.family?.value).toBe('beat')
    expect(readName('Chord Dreams/Pads & Leads/07.wav')).toMatchObject({
      ...{ family: null, group: 'tuned', among: ['pad', 'lead'] },
    })
  })

  it('is read so at once where the name says that it does', () => {
    expect(family('Kick Snare Loop 7.wav')).toBe('beat')
    expect(family('Loops/Kick Snare 7.wav')).toBe('beat')
    expect(family('Breaks/Loops/Hat 9.wav')).toBe('hat')
    expect(family('Breaks/90/Hat 9 90bpm Loop.wav')).toBe('beat')
    expect(family('Hit Parade Loop.wav')).toBeNull()
  })
})

describe('a key in full', () => {
  it('is that of something that plays notes, where no word says what', () => {
    expect(readName('xy 90 Cm.wav')).toMatchObject({ family: null, group: 'tuned' })
    expect(readName('xy 90 Fmaj.wav')).toMatchObject({ family: null, group: 'tuned' })
    expect(readName('Drums 90 Cm.wav')).toMatchObject({ group: null, family: { value: 'beat' } })
    // A letter counts the takes as often, and the key of a folder is that of its drums as well.
    expect(readName('xy 90 C.wav').group).toBeNull()
    expect(readName('Kit 90 Cm/xy 2.wav').group).toBeNull()
  })

  it('makes a chord surer that the name or its folder speaks of, and nothing else', () => {
    const sure = (path: string) => readName(path).once.family?.sure ?? 0
    expect(sure('xy_slow_chord_Cm.wav')).toBeGreaterThan(sure('xy_slow_chord.wav'))
    expect(sure('Chords/xy_slow_Cm.wav')).toBeGreaterThan(sure('Chords/xy_slow.wav'))
    expect(sure('xy_synth_slow_Cm.wav')).toBe(sure('xy_synth_slow.wav'))
  })
})

describe('a hit in a key', () => {
  it('is a chord that is struck, and no impact', () => {
    expect(family('xy_76_Ebmin_Moon_Hit_7.wav')).toBe('stab')
    expect(family('xy_94_F_Moon_Hit_7.wav')).toBe('stab')
    expect(family('Moon Hit 3.wav')).toBe('impact')
    expect(family('Trailer Hit Cm.wav')).toBe('impact')
  })
})

describe('several names of one sound', () => {
  it('have what the surest of them says of both ways to play it', () => {
    const merged = mergeNames([readName('xy 07.wav'), readName('Kick Snare 7.wav')])
    expect(merged.once.family?.value).toBe('snare')
    expect(merged.round.family?.value).toBe('beat')
    const [plain, list] = [readName('xy 07.wav'), readName('Snares & Claps/07.wav')]
    for (const listed of [mergeNames([plain, list]), mergeNames([list, plain])]) {
      expect(listed).toMatchObject({ among: ['snare', 'clap'], group: 'drums' })
    }
  })

  it('may be of a whole beat where the surest of them may', () => {
    const [plain, tops] = [readName('xy 07.wav'), readName('Copper Tops/Hat Tops 3.wav')]
    expect(tops.once.mayBeBeat).toBe(true)
    for (const merged of [mergeNames([plain, tops]), mergeNames([tops, plain])]) {
      expect(merged.once).toMatchObject({ family: { value: 'hat' }, mayBeBeat: true })
    }
  })
})

describe('a request', () => {
  const asked = (text: string) => readWords(text).families.map((each) => each.family)

  it('names the voice or the instrument before what it is like', () => {
    expect(asked('dusty vocal texture')).toEqual(['voice', 'texture'])
    expect(asked('a guitar with some crackle')).toEqual(['guitar', 'texture'])
    expect(readWords('dusty vocal texture').words).toEqual(['dusty', 'texture'])
    expect(asked('bass, drums')).toEqual(['bass'])
    // And before the way that it is played, whichever comes first.
    expect(asked('guitar pad')).toEqual(['guitar', 'pad'])
    expect(asked('a pad of guitars')).toEqual(['guitar', 'pad'])
    expect(asked('a guitar pad with some crackle')).toEqual(['guitar', 'pad', 'texture'])
    // "Keys" are what plays, though a name can mean another thing by them. "Sub" is how deep it is.
    expect(asked('a stab of keys')).toEqual(['keys', 'stab'])
    expect(asked('a pluck with sub')).toEqual(['pluck', 'bass'])
    // Of two of a kind the later is asked for.
    expect(asked('piano guitar')).toEqual(['guitar', 'piano'])
  })

  it('is of a beat where it asks for a loop of drums and says no more', () => {
    expect(asked('a loop of drums')).toEqual(['beat'])
    expect(asked('drums, a snare loop')).toEqual(['snare'])
    expect(asked('a warm loop')).toEqual([])
  })

  it('is of what plays above the kick by a "top", and not where a place is called one', () => {
    expect(asked('a dusty top')).toEqual(['beat'])
    expect(asked('ocean from the cliff top')).toEqual(['ambience'])
    expect(asked('roll off the top')).toEqual([])
  })

  it('is for something that goes on where one of its words says so, whatever another says', () => {
    expect(readWords('a stab riff in F minor').loop).toBe(true)
    expect(readWords('something for the bass line').loop).toBe(true)
    expect(readWords('a stab in F minor').loop).toBe(false)
    expect(readWords('one soft piano note').loop).toBe(false)
    // What strikes something out in the world goes on for as long as that does.
    for (const text of ['the rain hits the window', 'a door hits the wall']) {
      expect(readWords(text).loop, text).toBeNull()
    }
    expect(readWords('a loop of the rain that hits the window').loop).toBe(true)
    for (const text of ['foley hits', 'a brass hit', 'metal hits', 'a crackle hit']) {
      expect(readWords(text).loop, text).toBe(false)
    }
    for (const text of ['hats in 16th notes', '16th note hats', 'an eighth-note bass, 1/8 note']) {
      expect(readWords(text).loop, text).toBeNull()
    }
  })

  it('says which kind of it is meant only where that is a thing of its own', () => {
    expect(readWords('a cello').families).toEqual([
      { family: 'strings', weight: 1, word: 'cello', kind: 'cello' },
    ])
    for (const text of ['a drum loop', 'a bassline', 'a string quartet', 'white noise']) {
      expect(readWords(text).families[0], text).not.toHaveProperty('kind')
    }
  })

  it('leaves the words that say more than its first family does', () => {
    // Of a bass "bassline" says no more than that it goes on, and "groove" is a word beside a tabla.
    expect(readWords('a bassline').words).toEqual([])
    expect(readWords('tabla groove').words).toEqual(['tabla', 'groove'])
    // What it is made of is one of them, and what it does is told by its family.
    expect(readWords('a swoosh for a logo').words).toEqual(['logo'])
    expect(readWords('sub drop').words).toEqual(['drop', 'sub'])
    // And what is done with a break is no voice.
    expect(readWords('something dusty to chop')).toMatchObject({ families: [], words: ['dusty'] })
  })
})
