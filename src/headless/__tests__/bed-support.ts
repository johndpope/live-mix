// A library to try the search on: about six hundred sounds that were made up, named in
// the ways that packs are. They lie in folders, their names have a tempo and a key, they
// are cut short, and many are takes of one series. Beside each stands what it is, in a
// few plain words that no program reads, and beside each of sixty requests what a maker
// would take for it. What was heard of a sound is made up as well: roughly what one of
// its kind measures like.

import { seededRandom } from '../../core/clips/chance'
import { madeId } from '../../library/__tests__/made-sounds'
import {
  type HeardSound,
  type LibraryEntry,
  type LibraryInstrument,
  type SoundFamily,
} from '../../library/types'
import { type Disk, type Filed, type FiledInstrument, kitOf, listed } from './tools-support'

// --- What each kind measures like ----------------------------------------------------------------

type Like = Partial<HeardSound> & { readonly seconds: number }

const LIKE = {
  kick: { brightnessHz: 300, shares: [0.8, 0.15, 0.04, 0.01], tailSec: 0.3, seconds: 0.5 },
  snare: { brightnessHz: 2800, shares: [0.1, 0.45, 0.3, 0.15], tailSec: 0.2, seconds: 0.4 },
  clap: { brightnessHz: 3200, shares: [0.02, 0.4, 0.4, 0.18], tailSec: 0.2, seconds: 0.4 },
  rim: { brightnessHz: 2600, shares: [0.02, 0.6, 0.3, 0.08], tailSec: 0.06, seconds: 0.12 },
  hat: { brightnessHz: 9000, shares: [0, 0.05, 0.35, 0.6], tailSec: 0.08, seconds: 0.15 },
  open: { brightnessHz: 8500, shares: [0, 0.05, 0.4, 0.55], tailSec: 0.7, seconds: 0.9 },
  cymbal: { brightnessHz: 7000, shares: [0, 0.1, 0.45, 0.45], tailSec: 2, seconds: 3 },
  tom: { brightnessHz: 400, shares: [0.6, 0.35, 0.04, 0.01], tailSec: 0.4, seconds: 0.6 },
  perc: { brightnessHz: 2000, shares: [0.05, 0.55, 0.3, 0.1], tailSec: 0.15, seconds: 0.3 },
  shaker: { brightnessHz: 8000, shares: [0, 0.05, 0.45, 0.5], tailSec: 0.1, seconds: 0.3 },
  beat: { brightnessHz: 2500, shares: [0.4, 0.3, 0.2, 0.1], tailSec: 1, seconds: 8 },
  bass: { brightnessHz: 250, shares: [0.75, 0.22, 0.02, 0.01], tonal: 0.9, seconds: 1.5 },
  sub: { brightnessHz: 60, shares: [0.97, 0.02, 0.01, 0], tonal: 0.95, seconds: 2 },
  guitar: { brightnessHz: 1500, shares: [0.08, 0.7, 0.18, 0.04], tonal: 0.85, seconds: 3 },
  keys: { brightnessHz: 1400, shares: [0.1, 0.7, 0.17, 0.03], tonal: 0.9, seconds: 3 },
  piano: { brightnessHz: 1100, shares: [0.12, 0.7, 0.15, 0.03], tonal: 0.9, seconds: 4 },
  organ: { brightnessHz: 1300, shares: [0.1, 0.7, 0.17, 0.03], tonal: 0.9, seconds: 1 },
  strings: { brightnessHz: 1500, shares: [0.1, 0.65, 0.2, 0.05], tonal: 0.85, seconds: 4 },
  brass: { brightnessHz: 1700, shares: [0.06, 0.66, 0.24, 0.04], tonal: 0.85, seconds: 1.5 },
  winds: { brightnessHz: 1600, shares: [0.02, 0.75, 0.2, 0.03], tonal: 0.9, seconds: 3 },
  pad: { brightnessHz: 1200, shares: [0.2, 0.6, 0.15, 0.05], tonal: 0.8, seconds: 9 },
  lead: { brightnessHz: 2600, shares: [0.03, 0.6, 0.3, 0.07], tonal: 0.85, seconds: 2 },
  synth: { brightnessHz: 1800, shares: [0.1, 0.6, 0.24, 0.06], tonal: 0.8, seconds: 1.5 },
  voice: { brightnessHz: 1800, shares: [0.05, 0.65, 0.25, 0.05], tonal: 0.7, seconds: 1.5 },
  choir: { brightnessHz: 1500, shares: [0.05, 0.7, 0.2, 0.05], tonal: 0.8, seconds: 5 },
  riser: { brightnessHz: 4000, shares: [0.05, 0.3, 0.4, 0.25], tonal: 0.2, seconds: 8 },
  impact: { brightnessHz: 220, shares: [0.7, 0.2, 0.07, 0.03], tailSec: 4, seconds: 5 },
  texture: { brightnessHz: 5000, shares: [0.02, 0.2, 0.4, 0.38], tonal: 0.05, seconds: 12 },
  world: { brightnessHz: 2500, shares: [0.2, 0.4, 0.25, 0.15], tonal: 0.1, seconds: 60 },
  foley: { brightnessHz: 2200, shares: [0.1, 0.4, 0.35, 0.15], tonal: 0.2, seconds: 1.5 },
  effect: { brightnessHz: 3000, shares: [0.1, 0.4, 0.3, 0.2], tonal: 0.3, seconds: 1.5 },
} as const satisfies Readonly<Record<string, Like>>
type Kind = keyof typeof LIKE

/** What a word of the truth does to what is heard. */
const HEARD_SO: Readonly<Record<string, { bright?: number; tail?: number; seconds?: number }>> = {
  dusty: { bright: 0.7 },
  dark: { bright: 0.5 },
  bright: { bright: 2 },
  deep: { bright: 0.6 },
  low: { bright: 0.6 },
  warm: { bright: 0.6 },
  room: { tail: 4, seconds: 2.5 },
  long: { tail: 3, seconds: 3 },
}

// --- What lies in the library --------------------------------------------------------------------

type Row = readonly [folder: string, names: string, truth: string, kind: Kind, seconds?: number]

const HITS = 'Copper Yard Vol 2/CPYD_Drum_Hits'
const ORGANIC = 'Moss Lane - Organic Drums/ML_one_shots'
const MACHINE = 'Quiet Drum Machine/QTM_One_Shots'
const HOUSE = 'Alder House/AHS_WAV_Loops'
const BREAKS = 'North Attic Breaks'
const STRINGS = 'Pale Orchard Strings'
const BAND = 'Ember Row Sessions'
const TONES = 'Tall Grass Synths/TGS_One_Shots'
const LINES = 'Tall Grass Synths/TGS_124_Loops'
const LOW = 'Low Meadow Bass'
const PAPER = 'Soft Paper Lofi'
const VOICES = 'Saltbox Vocals'
const FIELD = 'Fern Field Recordings'
const FOLEY = 'Fern Foley'

/** Names with `{a,b}` for one of several words and `{1-4}` for a number of a series. */
const SHELF: readonly Row[] = [
  // Single drums.
  [`${HITS}/Kicks`, 'CPYD_Kick_{Dusty,Dirty,Lofi}_{01-03}', 'kick once dusty', 'kick'],
  [`${HITS}/Kicks`, 'CPYD_Kick_{Sub,Punch,Clean,Tight,Round}_{01-02}', 'kick once', 'kick'],
  [`${MACHINE}/Kick`, 'QTM_BD_{01-04}', 'kick once', 'kick'],
  [`${HITS}/Snares`, 'CPYD_Snare_{Crack,Tight,Short,Dry,Fat}_{01-02}', 'snare once', 'snare'],
  [`${HITS}/Snares`, 'CPYD_Snare_{Verb,Wet}_{01-03}', 'snare once room', 'snare'],
  [
    `${ORGANIC}/snares`,
    'ML_snare_one_shot_{mid,low}_{soft,hollow,snap,crunch}_{fen,moor}',
    'snare once',
    'snare',
  ],
  [
    `${ORGANIC}/snares`,
    'ML_snare_one_shot_{mid,low}_{wet,reverb}_{fen,moor}',
    'snare once room',
    'snare',
  ],
  [`${ORGANIC}/snares`, 'ML_snare_one_shot_mid_brush_{fen,moor}', 'snare once brush', 'snare'],
  [`${HITS}/Claps`, 'CPYD_Clap_{Wide,Tight,Crisp}_{01-02}', 'clap once', 'clap'],
  [`${HITS}/Claps`, 'CPYD_Clap_Build_01', 'clap build', 'clap', 8],
  [`${HITS}/Snaps`, 'CPYD_Snap_{01-03}', 'snap clap once', 'clap'],
  [`${HITS}/Rims`, 'CPYD_Rim_{01-03}', 'rim once', 'rim'],
  [`${ORGANIC}/rims`, 'ML_side_stick_{low,high}', 'rim once', 'rim'],
  [`${HITS}/Hats`, 'CPYD_Hat_Closed_{01-06}', 'hat once closed', 'hat'],
  [`${MACHINE}/Hats`, 'QTM_CH_{01-04}', 'hat once closed', 'hat'],
  [`${HITS}/Hats`, 'CPYD_Hat_Open_{01-05}', 'hat once open', 'open'],
  [`${MACHINE}/Hats`, 'QTM_OH_{01-03}', 'hat once open', 'open'],
  [`${ORGANIC}/hats`, 'ML_hat_one_shot_{high,mid}_{soft,crisp}_{fen,moor}', 'hat once', 'hat'],
  [`${HITS}/Cymbals`, 'CPYD_Crash_{01-03}', 'cymbal crash once', 'cymbal'],
  [`${ORGANIC}/cymbals`, 'ML_cymbal_one_shot_crash_{wide,dark}', 'cymbal crash once', 'cymbal'],
  [`${HITS}/Cymbals`, 'CPYD_Ride_{01-03}', 'cymbal once', 'cymbal'],
  [
    `${ORGANIC}/cymbals`,
    'ML_cymbal_one_shot_high_{bell,scrape,splash}_{01-02}',
    'cymbal once',
    'cymbal',
  ],
  [`${HITS}/Cymbals`, 'CPYD_Rev_Cym_{01-03}', 'cymbal reverse', 'cymbal'],
  [`${HITS}/Toms`, 'CPYD_Tom_Low_{01-03}', 'tom once low', 'tom'],
  [`${HITS}/Toms`, 'CPYD_Tom_{Mid,High}_{01-03}', 'tom once', 'tom'],
  [`${ORGANIC}/toms`, 'ML_tom_one_shot_floor_{fen,moor}', 'tom once low', 'tom'],
  [
    `${ORGANIC}/percussion`,
    'ML_percussion_one_shot_woodblock_{low,mid,high}_{01-02}',
    'percussion once wood',
    'perc',
  ],
  [
    `${ORGANIC}/percussion`,
    'ML_percussion_one_shot_{claves,stick,wood}_{fen,moor}',
    'percussion once wood',
    'perc',
  ],
  [
    `${ORGANIC}/percussion`,
    'ML_percussion_one_shot_{metal,tin,glass,skin}_{fen,moor}',
    'percussion once',
    'perc',
  ],
  [`${HITS}/Percussion`, 'CPYD_Perc_{01-06}', 'percussion once', 'perc'],
  [`${MACHINE}/Perc`, 'QTM_Cowbell_{01-02}', 'percussion once cowbell', 'perc'],
  [`${HITS}/Percussion`, 'CPYD_Cowbell_{01-03}', 'percussion once cowbell', 'perc'],
  [`${HITS}/Percussion`, 'CPYD_Conga_{Open,Slap}_{01-02}', 'percussion once conga', 'perc'],
  [`${HITS}/Percussion`, 'CPYD_Tamb_{01-03}', 'percussion once tambourine', 'shaker'],
  [`${HITS}/Percussion`, 'CPYD_Shaker_{01-04}', 'percussion once shaker', 'shaker'],
  [
    `${ORGANIC}/percussion`,
    'ML_shaker_one_shot_{tight,long}_{fen,moor}',
    'percussion once shaker',
    'shaker',
  ],

  // Loops of drums: whole ones, and what is only a part of one.
  [`${HOUSE}/AHS_Drum_Loops`, 'AHS_124_Drum_Loop_{01-10}_Full', 'beat loop whole house', 'beat'],
  [`${HOUSE}/AHS_Drum_Loops`, 'AHS_124_Drum_Loop_{01-10}_Top', 'beat loop top part', 'hat'],
  [`${HOUSE}/AHS_Drum_Loops`, 'AHS_124_Drum_Loop_{01-06}_NoKick', 'beat loop top part', 'snare'],
  [`${HOUSE}/AHS_Drum_Loops`, 'AHS_124_Drum_Loop_{01-06}_Kick', 'kick loop part', 'kick'],
  [`${HOUSE}/AHS_Drum_Loops`, 'AHS_124_Drum_Fill_{01-04}', 'beat loop fill part', 'beat', 1.94],
  [`${HOUSE}/AHS_Perc_Loops`, 'AHS_124_Perc_Loop_{01-08}', 'percussion loop', 'perc'],
  [`${HOUSE}/AHS_Perc_Loops`, 'AHS_124_Perc_Loop_Shuffle_{01-03}', 'percussion loop swing', 'perc'],
  [`${HOUSE}/AHS_Perc_Loops`, 'AHS_122_Congas_{01-04}', 'percussion loop conga', 'perc'],
  [`${HOUSE}/AHS_Perc_Loops`, 'AHS_124_Shaker_Loop_{01-05}', 'percussion loop shaker', 'shaker'],
  [`${HOUSE}/AHS_Perc_Loops`, 'AHS_124_Tamb_Loop_{01-03}', 'percussion loop tambourine', 'shaker'],
  [
    `${BREAKS}/Jungle/165 BPM`,
    '165_{Stepper,Hopper,Stomper,Sprinter,Tumbler,Skipper}_{Plain,Dirty}',
    'beat loop break jungle',
    'beat',
  ],
  [
    `${BREAKS}/Jungle/165 BPM`,
    '165_{Stepper,Hopper,Stomper}Hat_{Plain,Dirty}',
    'hat loop break jungle part',
    'hat',
  ],
  [`${BREAKS}/Funk Breaks`, '95_Break_{01-08}', 'beat loop break', 'beat'],
  [`${BREAKS}/Brushes`, '90_Brushes_Loop_{01-04}', 'beat loop brush', 'snare'],
  ['Copper Yard Vol 2/CPYD_Drum_Loops', 'CPYD_88_Drum_Loop_{01-08}', 'beat loop whole', 'beat'],

  // Basses.
  [`${HOUSE}/AHS_Bass_Loops`, 'AHS_124_Bassline_{01-08}_Am', 'bass loop house', 'bass'],
  [`${LOW}/LMB_Loops`, 'LMB_140_Reese_Loop_{01-04}_Fm', 'bass loop', 'bass'],
  [`${LOW}/LMB_Loops`, 'LMB_128_Acid_Line_{01-04}_Am', 'bass loop acid', 'bass'],
  [`${LOW}/LMB_Loops`, 'LMB_96_Upright_Bass_Walk_{01-03}_Dm', 'bass loop upright', 'bass'],
  [`${LOW}/LMB_One_Shots`, 'LMB_Sub_{C1,D1,E1,F1,G1}', 'bass once sub', 'sub'],
  [`${LOW}/LMB_One_Shots`, 'LMB_808_Long_{C,D,F}', 'bass once sub', 'sub'],
  [`${LOW}/LMB_One_Shots`, 'LMB_Bass_Hit_{01-05}_E', 'bass once', 'bass'],

  // Guitars and keys.
  [`${BAND}/Guitars`, 'EMR_100_Guitar_Funk_{01-05}_Em', 'guitar loop electric funk', 'guitar'],
  [
    `${BAND}/Guitars`,
    'EMR_100_Guitar_Clean_Arp_{01-03}_Am',
    'guitar loop electric clean',
    'guitar',
  ],
  [`${BAND}/Guitars`, 'EMR_120_Guitar_Dist_Riff_{01-04}_E', 'guitar loop electric', 'guitar'],
  [
    `${BAND}/Guitars`,
    'EMR_90_Acoustic_Gtr_Picked_{01-04}_C',
    'guitar loop acoustic picked',
    'guitar',
  ],
  [`${BAND}/Guitars`, 'EMR_90_Acoustic_Gtr_Strum_{01-04}_G', 'guitar loop acoustic', 'guitar'],
  [`${BAND}/Guitars`, 'EMR_Guitar_Mute_{A,D,E}', 'guitar once', 'guitar', 0.4],
  [`${BAND}/Keys`, 'EMR_82_EP_Chords_{01-05}_Dm', 'keys loop ep chords', 'keys'],
  [`${BAND}/Keys`, 'EMR_82_Electric_Piano_{01-03}_Gm', 'keys loop ep', 'keys'],
  [`${BAND}/Keys`, 'EMR_75_Piano_{Slow,Quiet,Dark}_{01-03}_Cm', 'piano loop', 'piano'],
  [`${BAND}/Keys`, 'EMR_124_Clav_{01-02}_Em', 'keys loop', 'keys'],
  [`${BAND}/Organ`, 'EMR_Organ_Stab_{C,Dm,F,G}', 'organ once stab chords', 'organ'],
  [`${BAND}/Organ`, 'EMR_124_Organ_Loop_{01-03}_Am', 'organ loop', 'organ'],

  // Chords.
  [`${HOUSE}/AHS_Chord_Loops`, 'AHS_124_Chords_{01-06}_Am', 'synth loop chords house', 'synth'],
  [
    'Alder House/AHS_Stabs',
    'AHS_Chord_Stab_{01-08}_Am',
    'synth once chords stab house',
    'synth',
    0.8,
  ],
  ['Alder House/AHS_Songs', 'CHORDS Full Idea Am', 'synth idea', 'synth', 67],
  [PAPER, 'SPL_82_Vinyl_Chords_{01-03}_Fm', 'keys loop chords vinyl', 'keys'],
  [PAPER, 'SPL_82_Dusty_Chords_{01-03}_Fm', 'keys loop chords dusty', 'keys'],
  [PAPER, 'SPL_Vinyl_Crackle_{01-06}', 'texture crackle', 'texture'],
  [PAPER, 'SPL_Tape_Hiss_{01-02}', 'texture', 'texture'],

  // What plays in an orchestra.
  [
    `${STRINGS}/PLO_loops/violin`,
    'PLO_100_violin_loop_{dusk,field,ash}_{1-3}_Em',
    'strings loop violin',
    'strings',
  ],
  [
    `${STRINGS}/PLO_loops/ensemble`,
    'PLO_100_strings_pizz_loop_{1-4}_Em',
    'strings loop pizz',
    'strings',
  ],
  [
    `${STRINGS}/PLO_one_shots/violin`,
    'PLO_vln_pizz_{A4,D4,E5}',
    'strings once violin pizz',
    'strings',
    1,
  ],
  [
    `${STRINGS}/PLO_one_shots/cello`,
    'PLO_cello_pizzicato_{C2,D2,G2}',
    'strings once cello pizz',
    'strings',
    1,
  ],
  [
    `${STRINGS}/PLO_loops/cello`,
    'PLO_100_cello_melody_{dusk,ash}_{1-2}_Gm',
    'strings loop cello gm',
    'strings',
  ],
  [
    `${STRINGS}/PLO_loops/cello`,
    'PLO_110_cello_melody_{field,stone}_{1-2}_Am',
    'strings loop cello',
    'strings',
  ],
  [
    `${STRINGS}/PLO_loops/cello`,
    'PLO_110_cello_chord_{1-3}_Gm',
    'strings loop cello gm chords',
    'strings',
  ],
  [
    `${STRINGS}/PLO_one_shots/cello`,
    'PLO_cello_{sustain,held}_{C2,D2,G2}',
    'strings once cello long',
    'strings',
  ],
  [
    `${STRINGS}/PLO_one_shots/cello`,
    'PLO_cello_staccato_{C2,D2,G2}',
    'strings once cello',
    'strings',
    0.4,
  ],
  [
    `${STRINGS}/PLO_one_shots/cello`,
    'PLO_cello_gliss_{up,down}',
    'strings once cello gliss',
    'strings',
  ],
  [
    `${STRINGS}/PLO_loops/ensemble`,
    'PLO_90_string_ensemble_{slow,wide,low}_{1-2}_Cm',
    'strings loop section',
    'strings',
  ],
  [
    `${STRINGS}/PLO_loops/ensemble`,
    'PLO_90_quartet_{swell,slow}_{1-2}_Cm',
    'strings loop section',
    'strings',
  ],
  [
    `${STRINGS}/PLO_one_shots/ensemble`,
    'PLO_tutti_strings_{Cm,Fm}',
    'strings once section',
    'strings',
  ],
  [`${BAND}/Brass`, 'EMR_96_Trumpet_Lick_{01-06}_Dm', 'brass loop trumpet', 'brass'],
  [`${BAND}/Brass`, 'EMR_96_Trumpet_Harmon_Mute_{01-02}_Dm', 'brass loop trumpet muted', 'brass'],
  [`${BAND}/Brass`, 'EMR_Brass_Stab_{01-08}_C', 'brass once stab', 'brass', 0.7],
  [`${BAND}/Brass`, 'EMR_96_Brass_Section_{01-04}_Dm', 'brass loop', 'brass'],
  [`${BAND}/Brass`, 'EMR_French_Horn_Swell_{C,F,G}', 'brass once horn swell', 'brass', 5],
  [`${BAND}/Brass`, 'EMR_Trombone_Note_{01-03}', 'brass once', 'brass'],
  [`${BAND}/Winds`, 'EMR_96_Flute_Solo_Take_{1-5}_Am', 'winds loop flute solo', 'winds'],
  [`${BAND}/Winds`, 'EMR_Flutes_Cluster_{01-02}', 'winds once flute', 'winds'],
  [`${BAND}/Winds`, 'EMR_96_Sax_Lick_{01-04}_Dm', 'winds loop', 'winds'],
  [`${BAND}/Winds`, 'EMR_Clarinet_Low_{01-03}', 'winds once', 'winds'],

  // Synths.
  [`${TONES}/Pads`, 'TGS_Pad_{Warm,Analog}_{01-03}_Am', 'pad once warm', 'pad'],
  [`${TONES}/Pads`, 'TGS_Pad_{Cold,Glass,Air}_{01-03}_Cm', 'pad once', 'pad'],
  [`${TONES}/Drones`, 'TGS_Drone_{Dark,Low,Night}_{01-02}_D', 'drone once dark', 'pad', 30],
  [`${TONES}/Plucks`, 'TGS_Pluck_{Short,Wood,Soft}_{C4,E4}', 'pluck once', 'synth', 0.6],
  [`${TONES}/Hits`, 'TGS_Synth_Hit_{01-05}_C', 'synth once', 'synth'],
  [LINES, 'TGS_124_Lead_{Bright,Sharp}_{01-02}_Am', 'lead loop bright', 'lead'],
  [LINES, 'TGS_124_Lead_{Soft,Round}_{01-02}_Am', 'lead loop', 'lead'],
  [LINES, 'TGS_124_Arp_Pluck_{01-04}_Am', 'arp loop pluck', 'synth'],
  [LINES, 'TGS_124_Arp_{Wide,Slow}_{01-02}_Cm', 'arp loop', 'synth'],
  [LINES, 'TGS_124_Synth_Loop_{01-06}_Am', 'synth loop', 'synth'],

  // Voices.
  [`${VOICES}/Chops`, 'SBX_Female_Chop_{01-05}_Am', 'voice once female chop', 'voice', 0.6],
  [`${VOICES}/Chops`, 'SBX_Male_Chop_{01-03}_Am', 'voice once male chop', 'voice', 0.6],
  [`${VOICES}/Hooks`, 'SBX_100_Vox_Hook_{01-04}_Am', 'voice loop', 'voice'],
  [`${VOICES}/Notes`, 'SBX_Male_Sustain_{A2,C3,D3}', 'voice once male long', 'voice', 5],
  [`${VOICES}/Notes`, 'SBX_Female_Ahh_{A4,C5}', 'voice once female long', 'voice', 4],
  [`${VOICES}/Words`, 'SBX_Spoken_{01-03}', 'voice once spoken', 'voice', 4],
  [`${VOICES}/Words`, 'SBX_Speech_{Letter,Lesson}', 'voice once spoken', 'voice', 6],
  [`${VOICES}/Words`, 'SBX_Whisper_{01-02}', 'voice once whisper', 'voice', 3],
  [`${VOICES}/Breaths`, 'SBX_Breath_{In,Out}_{01-02}', 'voice once breath', 'voice', 1],
  [`${VOICES}/Choir`, 'SBX_Choir_Aah_{C4,F4,G4}', 'choir once aah', 'choir'],
  [`${VOICES}/Choir`, 'SBX_Choir_Ooh_{C4,F4,G4}', 'choir once ooh', 'choir'],
  [`${VOICES}/Choir`, 'SBX_90_Choir_Phrase_{01-02}_Cm', 'choir loop', 'choir'],

  // The world, and what is made to be taken for it.
  [FIELD, 'City_Crossing_{Morning,Evening}', 'world street', 'world'],
  [FIELD, 'Traffic_{Slow,Bridge}', 'world street', 'world'],
  [FIELD, 'Market_Crowd_{01-02}', 'world street', 'world'],
  [FIELD, 'Forest_Birds_{01-02}', 'world', 'world'],
  [FIELD, 'Creek_Small', 'world water', 'world'],
  [FIELD, 'Rain_{Tent,Gutter,Roof}', 'world rain', 'world'],
  [FIELD, 'Storm_Distant', 'world water', 'world'],
  [FIELD, 'Room_Tone_Kitchen', 'world', 'world'],
  [FOLEY, 'Steps_{Gravel,Stairs,Snow}_{01-02}', 'foley steps', 'foley', 6],
  [FOLEY, 'Door_{Wood,Heavy}_{Close,Open}', 'foley door', 'foley'],
  [FOLEY, '{Paper_Fold,Cup_Table,Coins_Drop}_{01-02}', 'foley', 'foley'],

  // Effects.
  ['Alder House/AHS_FX', 'AHS_124_Riser_8_Bars_{01-04}', 'riser long', 'riser', 15.48],
  ['Alder House/AHS_FX', 'AHS_124_Riser_2_Bars_{01-03}', 'riser', 'riser', 3.87],
  ['Alder House/AHS_FX', 'AHS_Uplifter_{01-03}', 'riser', 'riser', 6],
  ['Alder House/AHS_FX', 'AHS_Downlifter_{01-03}', 'fall', 'riser', 6],
  ['Alder House/AHS_FX', 'AHS_Impact_Deep_{01-03}', 'impact once deep', 'impact'],
  ['Alder House/AHS_FX', 'AHS_Impact_{Short,Bright}_{01-03}', 'impact once', 'impact', 2],
  ['Alder House/AHS_FX', 'AHS_Boom_Sub_{01-02}', 'impact once deep', 'impact'],
  [`${TONES}/FX`, 'TGS_Glitch_{01-06}', 'effect once glitch', 'effect'],
  [`${TONES}/FX`, 'TGS_Zap_{01-03}', 'effect once', 'effect'],
]

/** Instruments, each with the recordings that it plays. */
const PLAYED: readonly (readonly [name: string, family: SoundFamily, truth: string, kind: Kind])[] =
  [
    ['French Horn Legato', 'brass', 'brass horn', 'brass'],
    ['Flute Vibrato', 'winds', 'winds flute solo', 'winds'],
    ['Upright Bass', 'bass', 'bass upright', 'bass'],
    ['Grand Piano', 'piano', 'piano', 'piano'],
    ['Strings Ensemble', 'strings', 'strings section', 'strings'],
    ['Drawbar Organ', 'organ', 'organ', 'organ'],
  ]
const NOTES = ['C2', 'C3', 'C4', 'C5']

/** All the names that a text with braces stands for. */
function* namesOf(text: string): Generator<string> {
  const found = /\{([^}]*)\}/.exec(text)
  if (!found) {
    yield text
    return
  }
  const [from, to] = found[1].split('-')
  const isRange = /^\d+-\d+$/.test(found[1])
  const all = isRange
    ? Array.from({ length: Number(to) - Number(from) + 1 }, (_, i) =>
        String(Number(from) + i).padStart(from.length, '0'),
      )
    : found[1].split(',')
  for (const each of all) yield* namesOf(text.replace(found[0], each))
}

const BEATS = 16
/** The tempo that a name or its folders say, where it goes round. */
const tempoOf = (path: string): number => Number(/(?<!\d)(\d{2,3})(?!\d)/.exec(path)?.[1])

export interface Bed {
  readonly disk: Disk
  /** What an entry is. An instrument that the library found by itself is what its recordings are. */
  readonly truthOf: (entry: LibraryEntry | undefined) => string
}

/** The library, and what is true of all that lies in it. */
export function bedOf(root = '/home/me/Sounds'): Bed {
  const random = seededRandom(7)
  const truth = new Map<string, string>()
  const files: (Filed | FiledInstrument)[] = []
  let number = 0
  const put = (path: string, what: string, kind: Kind, seconds?: number): number => {
    const { seconds: usual, ...like }: Like = LIKE[kind]
    const words = what.split(' ')
    const isLoop = words.includes('loop')
    const about = words.map((word) => HEARD_SO[word] ?? {})
    const times = (by: 'bright' | 'tail' | 'seconds') =>
      about.reduce((all, one) => all * (one[by] ?? 1), 0.8 + 0.4 * random())
    const name = path.slice(path.lastIndexOf('/') + 1)
    const lasts = seconds ?? (isLoop ? (BEATS * 60) / tempoOf(name) : usual * times('seconds'))
    const strikes = isLoop ? 2 * BEATS : words.includes('steps') ? 9 : 1
    number += 1
    truth.set(madeId(number), what)
    files.push(
      listed(`${path}.wav`, {
        ...{ number, seconds: lasts },
        heard: {
          ...like,
          brightnessHz: (like.brightnessHz ?? 1000) * times('bright'),
          tailSec: (like.tailSec ?? 0.5) * times('tail'),
          onsetsSec: Array.from({ length: strikes }, (_, i) => (i * lasts) / strikes),
          loop: { value: isLoop, sure: 0.75 },
        },
      }),
    )
    return number
  }
  for (const [folder, names, what, kind, seconds] of SHELF) {
    for (const name of namesOf(names)) put(`${folder}/${name}`, what, kind, seconds)
  }
  for (const [name, family, what, kind] of PLAYED) {
    const keys = NOTES.map((note, i): [number, number] => [
      36 + 12 * i,
      put(`Instruments/${name} samples/${name} ${note}`, `${what} once`, kind),
    ])
    const { path, instrument } = kitOf(`Instruments/${name}.sfz`, keys)
    const its: LibraryInstrument = {
      ...instrument,
      family: { value: family, from: 'name', sure: 0.9 },
    }
    truth.set(its.id, `${what} instrument`)
    files.push({ path, instrument: its })
  }
  return {
    disk: { [root]: files },
    truthOf: (entry) => {
      const known = truth.get(entry?.id ?? '')
      if (known !== undefined || entry?.type !== 'instrument') return known ?? ''
      return `${truth.get(entry.zones.at(0)?.sound ?? '') ?? ''} instrument`
    },
  }
}

// --- What is asked of it -------------------------------------------------------------------------

export interface Asked {
  readonly text: string
  /** What a maker would take for it: all the words of one of these. */
  readonly yes: string
  /** What is of the right family and is not that. */
  readonly half: string
}

const asked = (text: string, yes: string, half: string): Asked => ({ text, yes, half })

/** The sixty requests. A `|` stands between the ways of being right. */
export const ASKED: readonly Asked[] = [
  asked('dusty kick', 'kick once dusty', 'kick'),
  asked('closed hat', 'hat once closed', 'hat'),
  asked('open hat that rings', 'hat once open', 'hat'),
  asked('snare with a short room', 'snare once room', 'snare'),
  asked('clap for a house track', 'clap once', 'clap|snare once'),
  asked('rimshot', 'rim once', 'rim|snare once'),
  asked('cowbell of a drum machine', 'cowbell', 'percussion'),
  asked('wooden percussion hit', 'percussion once wood', 'percussion'),
  asked('shaker', 'shaker', 'percussion'),
  asked('crash', 'cymbal crash', 'cymbal'),
  asked('low tom', 'tom once low', 'tom'),
  asked('finger snap', 'snap once', 'clap'),
  asked('shaker loop', 'shaker loop', 'percussion'),
  asked('conga loop', 'conga loop', 'percussion'),
  asked('breakbeat with ghost notes', 'beat loop break', 'beat loop'),
  asked('top loop without a kick', 'beat loop top', 'beat loop|hat loop|percussion loop'),
  asked('house drum loop at 124', 'beat loop whole house', 'beat loop'),
  asked('jungle break', 'beat loop break jungle', 'beat loop|break'),
  asked('brushed drums', 'brush loop', 'brush|beat loop'),
  asked('tambourine loop', 'tambourine loop', 'percussion'),
  asked('bassline for deep house', 'bass loop house', 'bass'),
  asked('funky guitar loop', 'guitar loop funk', 'guitar'),
  asked('chord stabs for a house track', 'chords stab|chords loop house', 'chords|stab'),
  asked('percussion loop with swing', 'percussion loop swing', 'percussion loop'),
  asked('cello long note', 'cello once long', 'cello'),
  asked('a cello phrase in G minor', 'cello loop gm', 'cello'),
  asked('string section chords', 'strings section', 'strings'),
  asked('plucked violin', 'violin pizz|strings pizz', 'violin'),
  asked('solo flute', 'flute solo', 'winds'),
  asked('muted trumpet', 'trumpet muted', 'brass'),
  asked('trumpet stab', 'brass stab', 'brass'),
  asked('French horn swell', 'horn swell', 'brass'),
  asked('upright bass', 'bass upright', 'bass'),
  asked('clean electric guitar arpeggio', 'guitar electric clean', 'guitar'),
  asked('acoustic guitar picking', 'guitar acoustic picked', 'guitar'),
  asked('felt piano', 'felt', 'piano'),
  asked('electric piano chords', 'keys ep chords', 'keys|piano'),
  asked('harp glissando', 'harp', 'gliss'),
  asked('warm analog pad', 'pad warm', 'pad'),
  asked('sub bass one shot', 'bass once sub', 'bass'),
  asked('acid bass', 'bass acid', 'bass'),
  asked('plucky arp', 'arp pluck', 'arp|pluck'),
  asked('dark drone', 'drone dark', 'drone|pad'),
  asked('organ chord stab', 'organ stab', 'organ|stab'),
  asked('bright lead', 'lead bright', 'lead'),
  asked('vinyl chords with a filter', 'chords vinyl|chords dusty', 'chords'),
  asked('female vocal chop', 'voice chop female', 'voice'),
  asked('choir aah', 'choir aah', 'choir'),
  asked('spoken phrase', 'voice spoken', 'voice'),
  asked('breath', 'voice breath', 'voice'),
  asked('male long note', 'voice male long', 'voice'),
  asked('rain on a window', 'rain', 'water'),
  asked('footsteps', 'steps', 'foley'),
  asked('a door closing', 'door', 'foley'),
  asked('riser of eight bars', 'riser long', 'riser'),
  asked('deep impact', 'impact deep', 'impact'),
  asked('vinyl crackle', 'crackle', 'texture'),
  asked('reverse cymbal', 'cymbal reverse', 'cymbal|riser'),
  asked('glitch hit', 'glitch once', 'effect'),
  asked('street ambience', 'street', 'world'),
]

/** What a maker would say of an entry that was found: whether it is what was asked for, half of it, or none. */
export function markOf({ yes, half }: Asked, truth: string): 'yes' | 'half' | 'no' {
  const words = truth.split(' ')
  const isOne = (ways: string): boolean =>
    ways.split('|').some((way) => way.split(' ').every((word) => words.includes(word)))
  return isOne(yes) ? 'yes' : isOne(half) ? 'half' : 'no'
}
