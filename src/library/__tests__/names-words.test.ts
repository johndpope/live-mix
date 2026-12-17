import { describe, expect, it } from 'vitest'
import { readName } from '../names'
import { type SoundFamily } from '../types'
import { cleaned, plain } from '../words'

const family = (path: string): SoundFamily | null => readName(path).family?.value ?? null
const tags = (path: string): readonly string[] => readName(path).tags

describe('words of the table', () => {
  it.each<[path: string, family: SoundFamily, tag?: string]>([
    ['xy_drlp_120_Slow.wav', 'beat'],
    ['xy_124_bs_Slow_Cm.wav', 'bass'],
    ['xy_brs_Slow_Cm.wav', 'brass'],
    ['Tambo Slow.wav', 'percussion', 'tambourine'],
    ['Hammond Slow Cm.wav', 'organ'],
    ['Rhodes Slow Cm.wav', 'keys', 'electric piano'],
    ['Wurli Slow Cm.wav', 'keys', 'electric piano'],
    ['TB Acid 3.wav', 'bass', 'acid'],
    ['Slow TBAcid.wav', 'bass', 'acid'],
    ['Acid 303 Loop.wav', 'bass', 'acid'],
    ['Acid TB 3.wav', 'bass', 'acid'],
    ['Slow TB Square.wav', 'bass', 'square'],
    ['Sticks 3.wav', 'percussion', 'stick'],
    ['Moondrone 3.wav', 'pad', 'drone'],
    ['Dronescape 3.wav', 'pad', 'drone'],
    ['Tallchoir 3.wav', 'choir'],
    ['Tallchoirs 3.wav', 'choir'],
    ['Slow Handshaker.wav', 'shaker'],
    ['xy_voxline_Slow_Cm.wav', 'voice'],
    ['Moonvox 3.wav', 'voice'],
    ['Shekere 3.wav', 'shaker', 'shekere'],
    ['LTOM 3.wav', 'tom', 'low'],
    ['Mtom 3.wav', 'tom', 'mid'],
    ['HTom 3.wav', 'tom', 'high'],
    ['FTom 3.wav', 'tom', 'floor'],
    ['Tomdrum 3.wav', 'tom'],
    ['Anvil 3.wav', 'percussion', 'anvil'],
    ['Brake Drum 3.wav', 'percussion', 'brake drum'],
    ['Congas 3.wav', 'percussion', 'conga'],
    ['Maracas 3.wav', 'shaker', 'maraca'],
    ['Claves 3.wav', 'percussion', 'clave'],
    ['White Noise Rise 3.wav', 'riser'],
    ['Rise White Noise 3.wav', 'riser'],
    ['Drum Roll 3.wav', 'snare', 'roll'],
    ['Slow Snareroll.wav', 'snare', 'roll'],
    ['Lazer 3.wav', 'effect', 'laser'],
    ['Sweeper 3.wav', 'whoosh'],
    ['Grunt 3.wav', 'voice', 'grunt'],
    ['xy_pia_Slow_Cm.wav', 'piano'],
    ['Slow Sing Cedar 3.wav', 'voice', 'singing'],
    ['xy_Sung_Slow_Cm.wav', 'voice', 'singing'],
    ['Piano To Sing Over 90.wav', 'piano', 'singing'],
    ['Drloop 3.wav', 'beat'],
    ['xy Dr Loop Slow.wav', 'beat'],
    ['Snareecho 3.wav', 'snare', 'snareecho'],
    ['SNAREROOM 3.wav', 'snare'],
    ['Nylon String 3.wav', 'guitar', 'nylon'],
    ['Slow Nylon Strings 96 Am.wav', 'guitar', 'nylon'],
    ['Steel String 3.wav', 'guitar', 'steel string'],
    ['Bass Gtr 3.wav', 'bass', 'bass guitar'],
    ['Slow Bs Gtr 3.wav', 'bass', 'bass guitar'],
    ['xy_bgtr_Slow_Cm.wav', 'bass', 'bass guitar'],
    ['Mouth Organ 3.wav', 'winds', 'harmonica'],
    ['Blues Harp 3.wav', 'winds', 'harmonica'],
    ['Heart Beat 3.wav', 'effect', 'heartbeat'],
    ['Heartbeat 3.wav', 'effect', 'heartbeat'],
    ['Water Fall 3.wav', 'ambience', 'waterfall'],
    ['Talking Drum 3.wav', 'percussion', 'talking drum'],
    ['Bird Singing 3.wav', 'ambience', 'bird'],
    ['Birds Singing 3.wav', 'ambience', 'bird'],
    ['Slow Singing Bird 3.wav', 'ambience', 'bird'],
    ['Slow Singing 3.wav', 'voice', 'singing'],
    ['Glass Breaking 3.wav', 'foley', 'glass break'],
    ['Breaking Glass 3.wav', 'foley', 'glass break'],
    ['Window Break 3.wav', 'foley', 'window break'],
    ['Wood Break 3.wav', 'foley', 'wood break'],
    ['Branch Break 3.wav', 'foley', 'branch break'],
    ['Glass Bottle Break 3.wav', 'foley', 'bottle break'],
    ['Wooden Plank Break 3.wav', 'foley', 'plank break'],
    ['Ceramic Plate Break 3.wav', 'foley', 'plate break'],
    ['Slow Ice Break 3.wav', 'foley', 'ice break'],
    ['Twig Break 3.wav', 'foley', 'twig break'],
    ['Twig Snap 3.wav', 'foley', 'twig snap'],
    ['Stick Snap 3.wav', 'foley', 'stick snap'],
    ['Bone Break 3.wav', 'foley', 'bone break'],
    ['Bone Snap 3.wav', 'foley', 'bone snap'],
    // As catalogues of recordings begin a name: with letters for what it is of.
    ['GLASBrk_Cedar Jar_XY.wav', 'foley', 'glass break'],
    ['WOODBrk_Cedar Board_XY.wav', 'foley', 'wood break'],
    ['ICEBrk_Cedar Pond_XY.wav', 'foley', 'ice break'],
    ['CERMBrk_Cedar Cup_XY.wav', 'foley', 'ceramic break'],
    ['PLASBrk_Cedar Box_XY.wav', 'foley', 'plastic break'],
    ['GLASCrsh_Cedar Shelf_XY.wav', 'foley', 'glass crash'],
    ['WOODCrsh_Cedar Shelf_XY.wav', 'foley', 'wood crash'],
    ['ROCKCrsh_Cedar Wall_XY.wav', 'foley', 'rock crash'],
    ['METLCrsh_Cedar Shelf_XY.wav', 'foley', 'metal crash'],
    ['DESTRCrsh_Cedar House_XY.wav', 'foley', 'debris'],
    ['HORNAir_Cedar Long_XY.wav', 'effect', 'air horn'],
    ['VEHHorn_Cedar Short_XY.wav', 'effect', 'car horn'],
    ['Boat Horn 3.wav', 'effect', 'boat horn'],
    ['Ship Horn 3.wav', 'effect', 'ship horn'],
    ['Train Horn 3.wav', 'effect', 'train horn'],
    ['Truck Horn 3.wav', 'effect', 'truck horn'],
    ['Slow Triangle 3.wav', 'percussion', 'triangle'],
    ['Triangle Wave C3.wav', 'synth', 'triangle'],
    ['Slow Chant 3.wav', 'voice', 'chant'],
    ['Kick Speech 3.wav', 'kick', 'speech'],
    ['Laugh Pluck 3.wav', 'pluck', 'laugh'],
    ['Kick Vocoder 3.wav', 'voice', 'vocoder'],
    ['Kettledrum 3.wav', 'percussion', 'timpani'],
    ['Slow Kettle Drums 3.wav', 'percussion', 'timpani'],
    ['Rototom 3.wav', 'tom', 'rototom'],
    ['Roto Toms 3.wav', 'tom', 'rototom'],
    ['Concertina C4.wav', 'keys', 'concertina'],
    ['Bandoneon C4.wav', 'keys', 'bandoneon'],
    ['Balalaika C4.wav', 'guitar', 'balalaika'],
    ['Hurdy Gurdy C4.wav', 'strings', 'hurdy gurdy'],
    ['Bansuri C4.wav', 'winds', 'bansuri'],
    ['Theremin C4.wav', 'synth', 'theremin'],
    ['Darabuka 3.wav', 'percussion', 'darbuka'],
    ['Djemba 3.wav', 'percussion', 'djembe'],
    ['Dholak 3.wav', 'percussion', 'dholak'],
    ['Mridangam 3.wav', 'percussion', 'mridangam'],
    ['Tambora 3.wav', 'percussion', 'tambora'],
    ['Repinique 3.wav', 'percussion', 'repinique'],
    ['Slow Hmond Cm.wav', 'organ'],
    ['Slow Hmnd Cm.wav', 'organ'],
    ['Slow Tonewheel Cm.wav', 'organ', 'tonewheel'],
    ['Slow Tone Wheel Cm.wav', 'organ', 'tonewheel'],
    ['Reversed Cymbal 3.wav', 'riser', 'reverse'],
    ['Cymbal Reverse 3.wav', 'riser', 'reverse'],
    ['Rev Crash 3.wav', 'riser', 'reverse'],
    ['Reverse Cym 3.wav', 'riser', 'reverse'],
    ['Rev Cym 3.wav', 'riser', 'reverse'],
    // What is sung, and no drums.
    ['Copper Vocals/Break It 96.wav', 'voice'],
  ])('%s is %s', (path, says, tag) => {
    expect(family(path)).toBe(says)
    if (tag) expect(tags(path)).toContain(tag)
  })

  it('are no loop of drums where it is a thing that breaks', () => {
    for (const path of ['GLASBrk_Cedar Jar_XY.wav', 'Wood Break 3.wav', 'Slow Ice Break 3.wav']) {
      expect(readName(path).loop, path).toBeNull()
    }
    expect(readName('AMENBrk_Slow.wav')).toMatchObject({
      family: { value: 'beat' },
      loop: { value: true },
    })
  })

  it('say of a loop that it is one, however they are written', () => {
    for (const path of ['xy_drlp_120_Slow.wav', 'xy Dr Loop Slow.wav', 'Drloop 3.wav']) {
      expect(readName(path).loop).toEqual({ value: true, sure: 0.95 })
    }
  })

  it('say less at the end of a longer word than alone, and leave that word to be looked for', () => {
    expect(family('xy_drloop_96_lowbongo.wav')).toBe('beat')
    expect(family('Slow Piano Copperbass.wav')).toBe('piano')
    expect(family('Slow Piano Bass.wav')).toBe('bass')
    expect(tags('Moondrone 3.wav')).toEqual(['moondrone', 'drone'])
    expect(tags('Slow Tallchoir 3.wav')).toEqual(['slow', 'tallchoir'])
  })

  it.each<[path: string, says: SoundFamily, tag: string]>([
    ['xy_lantern_slowshaker.wav', 'shaker', 'slowshaker'],
    ['Copper Loops/Stoneorgan 96 Gm.wav', 'organ', 'stoneorgan'],
    ['Copper Loops/Tenorsax 96 Gm.wav', 'winds', 'saxophone'],
    ['Copper Loops/Altoflute 96 Gm.wav', 'winds', 'flute'],
    ['Copper Loops/Lowtrombone 96 Gm.wav', 'brass', 'trombone'],
    ['Copper Loops/Poporgan 96 Gm.wav', 'organ', 'poporgan'],
    ['Copper/xy_lanterncymbal_3.wav', 'cymbal', 'lanterncymbal'],
    ['Copper/xy_lanternconga_3.wav', 'percussion', 'conga'],
    ['Copper/xy_lanternbongo_3.wav', 'percussion', 'bongo'],
    ['Copper/xy_lanternbass_3.wav', 'bass', 'lanternbass'],
    ['Copper/xy_lanternpiano_3.wav', 'piano', 'lanternpiano'],
    ['Copper/xy_lanternsynth_3.wav', 'synth', 'lanternsynth'],
    ['Copper/xy_lanterntrumpet_3.wav', 'brass', 'trumpet'],
    ['Copper/xy_lanternvocal_3.wav', 'voice', 'lanternvocal'],
    ['Copper/xy_lanterntexture_3.wav', 'texture', 'lanterntexture'],
  ])('say what plays at the end of a longer word: %s is the %s', (path, says, tag) => {
    expect(family(path)).toBe(says)
    expect(tags(path)).toContain(tag)
  })

  it('say that chords are played at the end of a longer word', () => {
    expect(readName('Copper Loops/xy_96_slowchords_Bm.wav')).toMatchObject({ group: 'tuned' })
    expect(tags('Copper Loops/xy_96_slowchords_Bm.wav')).toContain('chord')
  })

  it('say nothing of a family where they are no more than a word', () => {
    expect(readName('Ensemble 3.wav')).toMatchObject({ family: null, tags: ['ensemble'] })
    expect(readName('String Ensemble 3.wav')).toMatchObject({ family: { value: 'strings' } })
    expect(readName('xy_insp_Slow.wav')).toMatchObject({
      family: null,
      tags: ['xy', 'inspiration', 'slow'],
    })
    expect(readName('Hawthorn 3.wav').family).toBeNull()
    expect(readName('Kettle 3.wav').family).toBeNull()
    expect(readName('Zorgan 3.wav').family).toBeNull()
    expect(readName('Cellophane 3.wav').family).toBeNull()
    expect(readName('Limoncello 3.wav')).toMatchObject({ family: null, tags: ['limoncello'] })
    expect(family('Guitar Loops/Bluebell 90 Cm.wav')).toBe('guitar')
    expect(family('Bass Loops/Earthshaker 90 Cm.wav')).toBe('bass')
    expect(family('Synth Loops/Ensnare 90 Cm.wav')).toBe('synth')
    expect(readName('Acid 3.wav').family).toBeNull()
    // Alone it is as often the number of a file.
    expect(readName('Slow 303.wav')).toMatchObject({ family: null, tags: ['slow'] })
    expect(tags('Kick 303.wav')).toEqual([])
  })

  it('do not say of what a phone recorded that it is a voice', () => {
    expect(readName('Voice Memo 12.m4a')).toMatchObject({ family: null, tags: ['voice memo'] })
    expect(readName('Voice Memos/New Recording 3.m4a').family).toBeNull()
    expect(readName('Voice Recorder/New Recording 3.m4a').family).toBeNull()
    expect(family('Voice Memos/Slow Guitar.m4a')).toBe('guitar')
    expect(family('Voice Memos/Voice 3.m4a')).toBe('voice')
  })

  it.each(['xy_mus_Slow.wav', 'xy_melo_Slow.wav', 'Music Loops/xy.wav', 'Song Starter.wav'])(
    '%s is something that plays notes',
    (path) => {
      expect(readName(path)).toMatchObject({ family: null, group: 'tuned' })
    },
  )

  it('have a lick for what any of them plays, drums too', () => {
    expect(family('Conga Licks/Copper Lick 3.wav')).toBe('percussion')
    expect(family('Guitar Licks/Copper Lick 3.wav')).toBe('guitar')
    expect(readName('Copper Lick 3.wav')).toMatchObject({ family: null, group: 'tuned' })
    expect(readName('Snares/Copper Melody 3.wav')).toMatchObject({ family: null, group: 'tuned' })
  })

  it('have drums before a whole loop', () => {
    expect(readName('xy_drm_Slow.wav')).toMatchObject({ family: null, group: 'drums' })
    expect(readName('Moon Full Loop.wav')).toMatchObject({ family: null, group: 'tuned' })
    for (const path of ['Drums Full Loop.wav', 'Drums/Full Loop 3.wav']) {
      expect(readName(path)).toMatchObject({ family: { value: 'beat' } })
    }
    expect(family('Kicks/Full Loop 3.wav')).toBe('kick')
  })

  it('keep the name of no maker', () => {
    for (const path of ['Rhodes Slow.wav', 'Wurlitzer Slow.wav', 'Hammond Slow.wav']) {
      expect(tags(path).join(' ')).not.toMatch(/rhodes|wurli|hammond/)
    }
  })
})

describe('a text of somebody else', () => {
  it('has no more than one space in a row, none at its ends, and no more than it may', () => {
    expect(cleaned('Copper  Lantern   3', 40)).toBe('Copper Lantern 3')
    expect(cleaned('Copper Lantern 3', 7)).toBe('Copper')
    expect(cleaned('Copper Lantern 3', 9)).toBe('Copper La')
    expect(cleaned(' Copper ', 40)).toBe('Copper')
  })

  it('has no signs that cannot be seen, and an accent is one sign with its letter', () => {
    expect(cleaned('Copper\tLantern\n3', 40)).toBe('Copper Lantern 3')
    expect(cleaned('Copper\u200BLantern', 40)).toBe('Copper Lantern')
    expect(cleaned('Lante\u0301rn', 40)).toBe('Lant\u00E9rn')
  })

  it('is compared in small letters without accents', () => {
    expect(plain('Copper LANTERN')).toBe('copper lantern')
    expect(plain('K\u00FBpfer')).toBe('kupfer')
  })
})
