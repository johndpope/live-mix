import { describe, expect, it } from 'vitest'
import { mergeNames, readName, readWords, type NamedFacts } from '../names'
import { SOUND_FAMILIES, type SoundFamily } from '../types'

// What each name says was written down before the reader was first run on it.
// A fact that is not listed is one the name does not give.

interface Says {
  family?: SoundFamily
  loop?: boolean
  /** With the number of an octave, C4 being 60, or without one. */
  note?: string
  key?: string
  tempo?: number
  /** The number of a layer or a velocity, or 1 for ppp to 8 for fff. */
  velocity?: number
  take?: number
  /** Only where it is the point of the row. */
  tags?: string[]
}

const CLASSES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']

function noteText(note: NamedFacts['note']): string | undefined {
  if (!note) return undefined
  const { pitchClass, midi } = note.value
  return midi === null
    ? CLASSES[pitchClass]
    : `${CLASSES[midi % 12]}${String(Math.floor(midi / 12) - 1)}`
}

/** What was read, in the words of the table. */
function said(facts: NamedFacts, withTags: boolean): Says {
  const key = facts.key?.value
  const all: Says = {
    family: facts.family?.value,
    loop: facts.loop?.value,
    note: noteText(facts.note),
    key: key && `${CLASSES[key.root]} ${key.mode}`,
    tempo: facts.tempo?.value,
    velocity: facts.velocity?.value,
    take: facts.take?.value,
    tags: withTags ? [...facts.tags] : undefined,
  }
  return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== undefined))
}

const NAMES: [path: string, says: Says][] = [
  // Drums, hit once.
  ['Kick_Deep_01.wav', { family: 'kick', tags: ['deep'] }],
  ['KICK 04.wav', { family: 'kick', tags: [] }],
  ['Kik-Punchy-03.wav', { family: 'kick', tags: ['punchy'] }],
  ['BD_Sub_12.wav', { family: 'kick', tags: ['sub'] }],
  ['bassdrum_long.wav', { family: 'kick', tags: ['long'] }],
  ['Bass Drum 2.wav', { family: 'kick' }],
  ['808 Kick Long C.wav', { family: 'kick', note: 'C' }],
  ['Kick 808 Clean.wav', { family: 'kick', tags: ['808', 'clean'] }],
  ['Kick 100.wav', { family: 'kick' }],
  ['Snares/Dusty 07.wav', { family: 'snare', tags: ['dusty'] }],
  ['SNR_tight_02.wav', { family: 'snare' }],
  ['SnareDrum-Brush-pp-rr3.wav', { family: 'snare', velocity: 2, take: 3 }],
  ['Snare Roll Loop 140.wav', { family: 'snare', loop: true, tempo: 140 }],
  ['Clap_Big_Room.wav', { family: 'clap' }],
  ['CLP Layered 01.wav', { family: 'clap' }],
  ['Finger Snap Dry.wav', { family: 'clap' }],
  ['RimShot_Vel100.wav', { family: 'rim', velocity: 100 }],
  ['Side Stick 3.wav', { family: 'rim' }],
  ['HH Closed 01.wav', { family: 'hat', tags: ['closed'] }],
  ['Closed_Hat_Crisp.wav', { family: 'hat', tags: ['closed', 'crisp'] }],
  ['OHH 12.wav', { family: 'hat', tags: ['open'] }],
  ['ClosedHiHat05.wav', { family: 'hat' }],
  ['HiHat Open Long.wav', { family: 'hat' }],
  ['Crash-Dark-02.aif', { family: 'cymbal' }],
  ['Ride Bell 1.wav', { family: 'cymbal' }],
  ['Low Tom 2.wav', { family: 'tom', tags: ['low'] }],
  ['Tom-Tom Hi 02.wav', { family: 'tom' }],
  ['Conga High Open.wav', { family: 'percussion' }],
  ['Cowbell.wav', { family: 'percussion' }],
  ['Kit 3/Perc 2.wav', { family: 'percussion' }],
  ['Timpani_F2_mf.wav', { family: 'percussion', note: 'F2', velocity: 5 }],
  ['GM Drums Vol 2/Kit A/Snare 3.wav', { family: 'snare' }],
  ['Future Bass Kick 7.wav', { family: 'kick' }],
  // Drums that go round.
  ['DUSTY_hat-loop_92bpm.wav', { family: 'hat', loop: true, tempo: 92, tags: ['dusty'] }],
  ['Drum Loops/Kick Loop 01.wav', { family: 'kick', loop: true }],
  ['Kick_Loop_120BPM_(Dry).wav', { family: 'kick', loop: true, tempo: 120 }],
  ['Full_Drum_Loop_092bpm_Dusty.wav', { family: 'beat', loop: true, tempo: 92 }],
  ['DRUMS_TOPLOOP_174.wav', { family: 'beat', loop: true, tempo: 174 }],
  ['Amen_Break_165bpm.wav', { family: 'beat', loop: true, tempo: 165 }],
  ['DnB_Drumloop_174bpm.wav', { family: 'beat', loop: true, tempo: 174 }],
  ['Drum Fill 96 BPM 7.wav', { family: 'beat', tempo: 96 }],
  ['HipHop_Drums_90_BPM.wav', { family: 'beat', tempo: 90 }],
  ['Shaker Loop 124bpm.wav', { family: 'shaker', loop: true, tempo: 124 }],
  ['Perc_Loop_128_Bongos.wav', { family: 'percussion', loop: true, tempo: 128 }],
  ['Tamb 16ths 110 BPM.wav', { family: 'percussion', tempo: 110 }],
  ['Drum and Bass Loops/174/Break 03.wav', { family: 'beat', loop: true, tempo: 174 }],
  ['Loops & One Shots/Hats/hat 9.wav', { family: 'hat' }],
  // Bass.
  ['Bass D.wav', { family: 'bass', note: 'D' }],
  ['Bass_Loop_Fm_126.wav', { family: 'bass', loop: true, key: 'F minor', tempo: 126 }],
  ['SubBass C1.wav', { family: 'bass', note: 'C1' }],
  ['sub-bass_long_F#.wav', { family: 'bass', note: 'F#', tags: ['sub', 'long'] }],
  ['Reese 174 Gm.wav', { family: 'bass', key: 'G minor', tempo: 174 }],
  ['808_Distorted_G#.wav', { family: 'bass', note: 'Ab' }],
  ['Upright Bass Walk 90bpm Bb.wav', { family: 'bass', note: 'Bb', tempo: 90 }],
  ['Acid Bassline 132 A min.wav', { family: 'bass', key: 'A minor', tempo: 132 }],
  ['Bass Guitar Slap E2 v3.wav', { family: 'bass', note: 'E2', velocity: 3 }],
  ['Construction Kit 120bpm Am/Bass.wav', { family: 'bass', key: 'A minor', tempo: 120 }],
  // Keys, strings and what is blown or struck.
  ['E-Piano Soft C4.wav', { family: 'keys', note: 'C4' }],
  ['Electric Piano Loop 85 Dm7.wav', { family: 'keys', loop: true, key: 'D minor', tempo: 85 }],
  ['Felt Piano/A#3_mf_rr2.wav', { family: 'piano', note: 'Bb3', velocity: 5, take: 2 }],
  ['GrandPiano_v12_Fs5.wav', { family: 'piano', note: 'F#5', velocity: 12 }],
  ['Piano-C3.wav', { family: 'piano', note: 'C3' }],
  ['piano_c3.wav', { family: 'piano', note: 'C3' }],
  [
    'Organ Chords Loop 100bpm Cmaj.wav',
    { family: 'organ', loop: true, key: 'C major', tempo: 100 },
  ],
  ['Harpsichord Phrase Eb major.wav', { family: 'keys', key: 'Eb major' }],
  ['Nylon Guitar Riff 78 BPM F#m.wav', { family: 'guitar', key: 'F# minor', tempo: 78 }],
  ['gtr_strum_Am7_92.wav', { family: 'guitar', key: 'A minor', tempo: 92 }],
  ['Strings Legato G3.wav', { family: 'strings', note: 'G3' }],
  ['Cello/C3.wav', { family: 'strings', note: 'C3' }],
  ['Cello_Sus_C#3_pp.wav', { family: 'strings', note: 'C#3', velocity: 2 }],
  ['Violin Pizz Db5.wav', { family: 'strings', note: 'C#5' }],
  ['Loops/Cm/Strings 84.wav', { family: 'strings', loop: true, key: 'C minor', tempo: 84 }],
  ['Trumpet Lick 110 Ebm.wav', { family: 'brass', key: 'Eb minor', tempo: 110 }],
  ['Alto Sax Loop 95 BPM D minor.wav', { family: 'winds', loop: true, key: 'D minor', tempo: 95 }],
  ['Flute_Breathy_A5.wav', { family: 'winds', note: 'A5' }],
  ['Marimba C5 Take 2.wav', { family: 'mallet', note: 'C5', take: 2 }],
  ['Kalimba Loop A Major 80.wav', { family: 'mallet', loop: true, key: 'A major', tempo: 80 }],
  ['Church Bell Far.wav', { family: 'bell' }],
  ['Wind Chimes.wav', { family: 'bell' }],
  ['FM Bell E4.wav', { family: 'bell', note: 'E4' }],
  ['Melodic Loops/85_Emin_SadKeys.wav', { family: 'keys', loop: true, key: 'E minor', tempo: 85 }],
  // Electronic tones.
  ['Pad Warm Am 120.wav', { family: 'pad', key: 'A minor', tempo: 120, tags: ['warm'] }],
  ['Evolving_Pad_Cmin_70bpm.wav', { family: 'pad', key: 'C minor', tempo: 70 }],
  ['Guitar Pad.wav', { family: 'guitar', tags: ['pad'] }],
  ['Dark Drone in D.wav', { family: 'pad', note: 'D' }],
  ['Lead_Screamer_128_Emin.wav', { family: 'lead', key: 'E minor', tempo: 128 }],
  ['SynthLead120Gm.wav', { family: 'lead', key: 'G minor', tempo: 120 }],
  ['Pluck 05 - Glassy.wav', { family: 'pluck', tags: ['glassy'] }],
  ['120_Cm_PluckLoop.wav', { family: 'pluck', loop: true, key: 'C minor', tempo: 120 }],
  ['Synth Loop 128 C.wav', { family: 'synth', loop: true, note: 'C', tempo: 128 }],
  ['One Shots/Synth/Juicy A.wav', { family: 'synth', loop: false, note: 'A' }],
  ['Chord Stab Gmaj7.wav', { family: 'stab', key: 'G major' }],
  ['Brass Stab Hard.wav', { family: 'brass' }],
  ['Arp 140bpm Bbm.wav', { family: 'synth', key: 'Bb minor', tempo: 140 }],
  // Voices.
  ['vox chop C#min.wav', { family: 'voice', key: 'C# minor', tags: ['chop'] }],
  ['Female Vocal Phrase 100bpm Abm.wav', { family: 'voice', key: 'Ab minor', tempo: 100 }],
  ['Acapella_Verse_A minor_124.wav', { family: 'voice', key: 'A minor', tempo: 124 }],
  ['Choir Ahh F3.wav', { family: 'choir', note: 'F3' }],
  ['Spoken Word - radio.wav', { family: 'voice' }],
  ['Vocal FX 03.wav', { family: 'voice' }],
  // Effects and places.
  ['Uplifter_16bars_128bpm.wav', { family: 'riser', tempo: 128 }],
  ['White Noise Sweep Up.wav', { family: 'riser' }],
  ['Downlifter Long.wav', { family: 'fall' }],
  ['Sub Drop 01.wav', { family: 'fall' }],
  ['Whoosh_Fast_02.wav', { family: 'whoosh' }],
  ['Impact Boom Cinematic.wav', { family: 'impact' }],
  ['Vinyl Crackle Loop.wav', { family: 'texture', loop: true }],
  ['Tape Hiss 30s.wav', { family: 'noise' }],
  ['Field Recording - Rain on tin roof.wav', { family: 'ambience' }],
  ['City Street Night.wav', { family: 'ambience' }],
  ['Foley/Door Slam Wood.wav', { family: 'foley' }],
  ['Footsteps Gravel 12.wav', { family: 'foley' }],
  ['SFX_Laser_Zap_3.wav', { family: 'effect' }],
  ['Glitch FX 08.wav', { family: 'effect' }],
  ['Fx 01.wav', { family: 'effect' }],
  // Letters and numbers that say nothing of the kind.
  ['Amen.wav', { family: 'beat', loop: true }],
  ['B2B Set Intro.wav', {}],
  ['A Sad Story.wav', {}],
  ['Take 4 Jam 24bit 96k.wav', { take: 4 }],
  ['Loop 96kHz Guitar.wav', { family: 'guitar', loop: true }],
]

// Written after the reader and before it was first run on them, in styles the
// first table does not have.
const MORE_NAMES: [path: string, says: Says][] = [
  // A code of the maker in front, brackets, and everything in capitals.
  ['XY_128_Cm_Lead_Loop_Wet.wav', { family: 'lead', loop: true, key: 'C minor', tempo: 128 }],
  ['qz_90_drum_loop_crunchy.wav', { family: 'beat', loop: true, tempo: 90 }],
  ['120BPM_Am_EPiano_Loop.wav', { family: 'keys', loop: true, key: 'A minor', tempo: 120 }],
  ['Synth Bass Loop 04 [Gm] [110].wav', { family: 'bass', loop: true, key: 'G minor', tempo: 110 }],
  ['Hat Closed Tight (127 BPM loop).wav', { family: 'hat', loop: true, tempo: 127 }],
  ['KEYS_LOOP_CMAJ_95.wav', { family: 'keys', loop: true, key: 'C major', tempo: 95 }],
  ['BASS_LOOP_AMIN_95.wav', { family: 'bass', loop: true, key: 'A minor', tempo: 95 }],
  ['PAD_AM_100BPM.wav', { family: 'pad', key: 'A minor', tempo: 100 }],
  ['bass_loop_am_95bpm.wav', { family: 'bass', loop: true, key: 'A minor', tempo: 95 }],
  ['LATIN_PERC_LOOP_100BPM_CLAVE.wav', { family: 'percussion', loop: true, tempo: 100 }],
  [
    'Dreamy Synth Pad Loop - 120 - F# Major.wav',
    { family: 'pad', loop: true, key: 'F# major', tempo: 120 },
  ],
  [
    'Ambient Pad Loop - 75 BPM - Dmin.wav',
    { family: 'pad', loop: true, key: 'D minor', tempo: 75 },
  ],
  ['BPM128_Fmin_Stab.wav', { family: 'stab', key: 'F minor', tempo: 128 }],
  ['EDM Lead Loop 128bpm Gmin.wav', { family: 'lead', loop: true, key: 'G minor', tempo: 128 }],
  ['Cm - Strings - 70bpm.wav', { family: 'strings', key: 'C minor', tempo: 70 }],
  ['A_minor_pad_loop_100.wav', { family: 'pad', loop: true, key: 'A minor', tempo: 100 }],
  // Drums.
  ['snare_rimshot_layer.wav', { family: 'rim' }],
  ['ClHat-01.wav', { family: 'hat' }],
  ['909 Kick Hard.wav', { family: 'kick' }],
  ['Clap 909.wav', { family: 'clap' }],
  ['Snare_808.wav', { family: 'snare' }],
  ['Snare A.wav', { family: 'snare' }],
  // Played backwards it grows until it stops.
  ['Reverse Crash.wav', { family: 'riser' }],
  ['Cymbals/Crash 18in.wav', { family: 'cymbal' }],
  ['Cymbals/Ride20_Bow_v4_rr1.wav', { family: 'cymbal', velocity: 4, take: 1 }],
  ['Ride_Loop_Swung_93.wav', { family: 'cymbal', loop: true, tempo: 93 }],
  ['open hat 16.wav', { family: 'hat' }],
  ['Hi Hats 140 BPM Trap.wav', { family: 'hat', tempo: 140 }],
  ['Trap_Hat_Roll_Fast_150bpm.wav', { family: 'hat', tempo: 150 }],
  ['HatClosed-v5-rr2.wav', { family: 'hat', velocity: 5, take: 2 }],
  ['Acoustic Kit/Hihat/Pedal_v3_rr4.wav', { family: 'hat', velocity: 3, take: 4 }],
  ['Drums/HH/HH_C_01.wav', { family: 'hat' }],
  ['one_shots/hats/closed/ch_001.wav', { family: 'hat', loop: false }],
  ['Kick-Vel127.wav', { family: 'kick', velocity: 127 }],
  ['Kick (One-Shot) 12.wav', { family: 'kick', loop: false }],
  ['Distorted Kick [F].wav', { family: 'kick', note: 'F' }],
  ['Kick 55Hz G.wav', { family: 'kick', note: 'G' }],
  ['F Kick.wav', { family: 'kick' }],
  ['Samples/Kicks/1.wav', { family: 'kick' }],
  ['Tom1_Hit3_v2.wav', { family: 'tom', loop: false, velocity: 2 }],
  ['SD-rimshot-3.wav', { family: 'rim' }],
  ['Electro Kit/CP.wav', { family: 'clap' }],
  ['Electro Kit/OH2.wav', { family: 'hat' }],
  ['Electro Kit/BD0050.wav', { family: 'kick' }],
  ['Electro Kit/SD7575.wav', { family: 'snare' }],
  ['Drums/Snare/Acoustic/14x5 Maple/S1.wav', { family: 'snare' }],
  ['Buildup Snare Roll 128.wav', { family: 'snare' }],
  ['Bell Tree Gliss.wav', { family: 'percussion' }],
  ['Perc Shot 12.wav', { family: 'percussion', loop: false }],
  ['Rim Loop 98.wav', { family: 'rim', loop: true, tempo: 98 }],
  ['Tambourine Shake Loop 4-4 100.wav', { family: 'percussion', loop: true, tempo: 100 }],
  ['Bongo_Loop_3-4_Swing_95bpm.wav', { family: 'percussion', loop: true, tempo: 95 }],
  ['6-8 Groove 70 BPM.wav', { family: 'beat', tempo: 70 }],
  ['DrumBreak_100_Live.wav', { family: 'beat', loop: true, tempo: 100 }],
  ['Loops/Drums/110 BPM/groove_a.wav', { family: 'beat', loop: true, tempo: 110 }],
  ['Human Beatbox Loop 88.wav', { family: 'voice', loop: true, tempo: 88 }],
  // Instruments, many of them named by note.
  ['Bass Clarinet C2 ff.wav', { family: 'winds', note: 'C2', velocity: 7 }],
  ['Bass Trombone A1 mp.wav', { family: 'brass', note: 'A1', velocity: 4 }],
  ['bass_hit_C#2_round.wav', { family: 'bass', loop: false, note: 'C#2' }],
  ['fm_bass_e1.wav', { family: 'bass', note: 'E1' }],
  ['TRAP_808_F.wav', { family: 'bass', note: 'F' }],
  ['808 Glide C#1.wav', { family: 'bass', note: 'C#1' }],
  ['Cutoff Bass 01 F1.wav', { family: 'bass', note: 'F1' }],
  ['Dubstep Growl Bass F 140.wav', { family: 'bass', note: 'F', tempo: 140 }],
  ['Loops/Bass/Dmin_120_bass3.wav', { family: 'bass', loop: true, key: 'D minor', tempo: 120 }],
  ['Bass/E.wav', { family: 'bass', note: 'E' }],
  ['Steel Guitar Slide E.wav', { family: 'guitar', note: 'E' }],
  ['Acoustic_Guitar_Loop_G_90bpm.wav', { family: 'guitar', loop: true, note: 'G', tempo: 90 }],
  ['Guitar_Chords_90_BPM_Em_Clean.wav', { family: 'guitar', key: 'E minor', tempo: 90 }],
  ['Rhythm Guitar - Funk - 100.wav', { family: 'guitar' }],
  ['Guitar Feedback Drone E.wav', { family: 'guitar', note: 'E' }],
  ['Choir_Ooh_G4_mf_02.wav', { family: 'choir', note: 'G4', velocity: 5, take: 2 }],
  ['Vln_Sus_Vib_A4_p_RR2.wav', { family: 'strings', note: 'A4', velocity: 3, take: 2 }],
  ['Oboe.nonvib.ff.Bb4.wav', { family: 'winds', note: 'Bb4', velocity: 7 }],
  ['cello_A2_fortissimo_arco.wav', { family: 'strings', note: 'A2', velocity: 7 }],
  ['Violin_G#5_mf-legato.wav', { family: 'strings', note: 'Ab5', velocity: 5 }],
  ['vibraphone_dampen_F3_ff.wav', { family: 'mallet', note: 'F3', velocity: 7 }],
  ['Tpt_Sus_C5_v1_1.wav', { family: 'brass', note: 'C5', velocity: 1, take: 1 }],
  ['A4_piano_mf.wav', { family: 'piano', note: 'A4', velocity: 5 }],
  ['Vibraphone/Soft/C#3.wav', { family: 'mallet', note: 'C#3' }],
  ['060_C4_Glock.wav', { family: 'mallet', note: 'C4' }],
  ['Toy Piano F5.wav', { family: 'keys', note: 'F5' }],
  ['Steel Drum C4.wav', { family: 'mallet', note: 'C4' }],
  ['Tubular Bells D4.wav', { family: 'bell', note: 'D4' }],
  ['Music Box Loop 72bpm Gmaj.wav', { family: 'mallet', loop: true, key: 'G major', tempo: 72 }],
  ['Brass_Ensemble_Swell_Dm.wav', { family: 'brass', key: 'D minor' }],
  ['Horns Stab Cmin 105.wav', { family: 'brass', key: 'C minor', tempo: 105 }],
  ['String Stab F#min.wav', { family: 'strings', key: 'F# minor' }],
  ['Orchestral Hit C.wav', { family: 'stab', loop: false, note: 'C' }],
  ['Sax Growl 95.wav', { family: 'winds' }],
  ['Whistle Melody 110bpm.wav', { family: 'winds', tempo: 110 }],
  ['LoFi_Keys_Loop_82_Ebmaj7.wav', { family: 'keys', loop: true, key: 'Eb major', tempo: 82 }],
  ['Gm7 - EP - 88.wav', { family: 'keys', key: 'G minor', tempo: 88 }],
  ['House Piano Chords Bbmin 124bpm.wav', { family: 'piano', key: 'Bb minor', tempo: 124 }],
  ['D Minor Scale Piano Run 90.wav', { family: 'piano', key: 'D minor', tempo: 90 }],
  ['Piano Loop in C Minor 85 BPM.wav', { family: 'piano', loop: true, key: 'C minor', tempo: 85 }],
  ['Piano_Loop_85bpm_Key_of_A.wav', { family: 'piano', loop: true, note: 'A', tempo: 85 }],
  ['Reverse Piano Swell Am.wav', { family: 'piano', key: 'A minor' }],
  ['chord_Dm9_pad.wav', { family: 'pad', key: 'D minor' }],
  ['Pluck_C.wav', { family: 'pluck', note: 'C' }],
  ['Drop_Lead_150_Fm.wav', { family: 'lead', key: 'F minor', tempo: 150 }],
  ['SynthStab_Dmin_Short.wav', { family: 'stab', key: 'D minor' }],
  ['Synth_Loop_A_128bpm.wav', { family: 'synth', loop: true, note: 'A', tempo: 128 }],
  ['Cinematic Drone Dark 01.wav', { family: 'pad' }],
  // Voices.
  [
    "Vocal Loop 'Take The Stairs' 124 C#m.wav",
    { family: 'voice', loop: true, key: 'C# minor', tempo: 124 },
  ],
  ['Vox_OneShot_Hey_01.wav', { family: 'voice', loop: false }],
  ['Am I Late Vox.wav', { family: 'voice' }],
  ['I Am Late Vocal 100bpm.wav', { family: 'voice', tempo: 100 }],
  // Effects and places.
  ['FX - Reverse Cymbal 128.wav', { family: 'riser' }],
  ['Impact_Sub_Long_E.wav', { family: 'impact', note: 'E' }],
  ['Sub Boom 45Hz.wav', { family: 'impact' }],
  ['Riser 8 Bars 128.wav', { family: 'riser' }],
  ['Siren Riser 128bpm.wav', { family: 'riser', tempo: 128 }],
  ['Vinyl_Noise_Loop.wav', { family: 'texture', loop: true }],
  ['Old Radio Static.wav', { family: 'noise' }],
  ['Whisper Texture Eerie.wav', { family: 'texture' }],
  ['Crowd Cheering Stadium.wav', { family: 'ambience' }],
  ['Thunder Clap Distant.wav', { family: 'ambience' }],
  ['Wind Through Trees.wav', { family: 'ambience' }],
  ['Sea Waves Calm.wav', { family: 'ambience' }],
  ['Room Tone Kitchen.wav', { family: 'ambience' }],
  ['Kids Playing in the Park.wav', { family: 'ambience' }],
  ['Door Knock 3x.wav', { family: 'foley' }],
  ['Typewriter Keys.wav', { family: 'foley' }],
  ['Car Keys Jingle.wav', { family: 'foley' }],
  ['Glass Smash.wav', { family: 'foley' }],
  ['Air Horn.wav', { family: 'effect' }],
  ['Airhorn Blast.wav', { family: 'effect' }],
  ['Laser 3.wav', { family: 'effect' }],
  ['UI Click Soft.wav', { family: 'effect' }],
  ['Tape Stop FX 2.wav', { family: 'effect' }],
  ['Explosion Big.wav', { family: 'impact' }],
  // Names that say little, or only a key or a tempo.
  ['01 Intro.wav', {}],
  ['Track 07.wav', {}],
  ['REC_0012.wav', {}],
  ['Recording 2023-05-14 10.32.11.wav', {}],
  // Numbers alone count the files.
  ['Loops/120.wav', { loop: true }],
  ['mixdown_124bpm.wav', { tempo: 124 }],
  ['Em.wav', { key: 'E minor' }],
]

// Each of these holds one rule that the tables above leave open.
const CLOSE_CALLS: [path: string, says: Says][] = [
  // The file before its folder, and a near folder before a far one, however particular each is.
  ['Hats & Percs/Perc 4.wav', { family: 'percussion' }],
  ['Bass & Leads/Lead 1.wav', { family: 'lead' }],
  ['Guitar Loops/Risers/Rise 1.wav', { family: 'riser', loop: true }],
  ['Bass Corner/Synths/Arp 3.wav', { family: 'synth' }],
  ['Bass Corner/Drum 3.wav', {}],
  ['Kit D1/Kick 1.wav', { family: 'kick' }],
  ['Pads/Bass 1.wav', { family: 'bass', tags: [] }],
  ['Dusty/Dusty Snare.wav', { family: 'snare', tags: ['dusty'] }],
  ['Caf\u00e9 Noise.wav', { family: 'ambience', tags: ['cafe', 'noise'] }],
  ['Drums/Loop 1.wav', { family: 'beat', loop: true }],
  // Letters that are a note, and letters that are not.
  ['Pad F\u266fm.wav', { family: 'pad', key: 'F# minor' }],
  ['Keys E\u266d3.wav', { family: 'keys', note: 'Eb3' }],
  ['Pad C sharp minor.wav', { family: 'pad', key: 'C# minor' }],
  ['Bass A flat.wav', { family: 'bass', note: 'Ab' }],
  ['Bass D v2.wav', { family: 'bass', note: 'D', velocity: 2 }],
  ['90_C_Dusty_Synth_Loop.wav', { family: 'synth', loop: true, note: 'C', tempo: 90 }],
  ['Synth Loop C 90 Dusty.wav', { family: 'synth', loop: true, note: 'C', tempo: 90 }],
  ['Grand Piano A-1.wav', { family: 'piano', note: 'A-1' }],
  ['Grand-Piano-A-1.wav', { family: 'piano', note: 'A', take: 1 }],
  ['Tom A-2.wav', { family: 'tom', note: 'A', take: 2 }],
  ['7f3a9c4.wav', {}],
  ['Riser 3D.wav', { family: 'riser' }],
  ['Bell A_1.wav', { family: 'bell', note: 'A', take: 1 }],
  ['Bass D take 2.wav', { family: 'bass', note: 'D', take: 2 }],
  ['pad_cmin_evolving.wav', { family: 'pad', key: 'C minor' }],
  ['Riser B12.wav', { family: 'riser' }],
  ['Bell FM.wav', { family: 'bell' }],
  ['Keep It As Is.wav', {}],
  ['Stem AB.wav', {}],
  ['Vocal Part A.wav', { family: 'voice' }],
  // Numbers that are a tempo, and numbers that are not.
  ['Drum Break 87.5bpm.wav', { family: 'beat', loop: true, tempo: 87.5 }],
  ['Drum Loop 2 BPM 120.wav', { family: 'beat', loop: true, tempo: 120 }],
  ['Bass Loop 120 in A.wav', { family: 'bass', loop: true, note: 'A', tempo: 120 }],
  ['Drum Loop 075.wav', { family: 'beat', loop: true }],
  ['Drum Loop 45.wav', { family: 'beat', loop: true }],
  ['Drum Loop 240.wav', { family: 'beat', loop: true }],
  ['Drone Loop 45bpm.wav', { family: 'pad', loop: true, tempo: 45 }],
  ['Drum Loop 240 BPM.wav', { family: 'beat', loop: true, tempo: 240 }],
  ['Bass Loop 2023.wav', { family: 'bass', loop: true }],
  ["Bass Loop 90's Funk.wav", { family: 'bass', loop: true }],
  ['Vinyl Crackle Loop 78rpm.wav', { family: 'texture', loop: true }],
  ['Loops/Bass Pattern 101.wav', { family: 'bass', loop: true }],
  ['Loops/Route 66/Bass 1.wav', { family: 'bass', loop: true }],
  ['Drum Loops/One Shots/Kick 100.wav', { family: 'kick', loop: false }],
  // What makes a number the label of a version does not where a key stands by it.
  ['Viola Loop Group 96 Dm.wav', { family: 'strings', loop: true, key: 'D minor', tempo: 96 }],
  ['Viola Loop Group 96.wav', { family: 'strings', loop: true }],
  ['Cello Part 80 Dry Em.wav', { family: 'strings', key: 'E minor' }],
  // How hard it was played, and which take it is.
  ['cello_A2_1_mezzo-piano_arco.wav', { family: 'strings', note: 'A2', velocity: 4, take: 1 }],
  ['viola_C4_1_mezzo-forte_arco.wav', { family: 'strings', note: 'C4', velocity: 5, take: 1 }],
  ['Cello A2 rr2 5.wav', { family: 'strings', note: 'A2', take: 2 }],
  ['Cello A2 100.wav', { family: 'strings', note: 'A2', velocity: 100 }],
  ['Cello A2 500.wav', { family: 'strings', note: 'A2' }],
  ['Kick Velocity 90.wav', { family: 'kick', velocity: 90 }],
  ['Snare Loop v100.wav', { family: 'snare', loop: true, velocity: 100 }],
  ['Vox Tk 3.wav', { family: 'voice', take: 3 }],
  // What a name says is not in it.
  ['Full Song No Drums.wav', { tags: ['full', 'song', 'no drums'] }],
  // What is no loop plays once.
  ['Bass No Loop.wav', { family: 'bass', loop: false, tags: [] }],
  ['Kick No 5.wav', { family: 'kick', tags: [] }],
  ['Drum Loop No Hi Hats.wav', { family: 'beat', loop: true, tags: ['no hi hats'] }],
  ['Drum and Bass Kit/Pad 1.wav', { family: 'pad', tags: ['drum and bass'] }],
  ['Drum Loop Without The Kick.wav', { family: 'beat', loop: true, tags: ['no kick'] }],
  // A vocal is often named for the line it sings, which refuses nothing.
  ['Without You Vocal 124bpm Am.wav', { family: 'voice', key: 'A minor', tempo: 124 }],
  ['No One Vocal Loop 120.wav', { family: 'voice', loop: true, tempo: 120 }],
  ['No More Vox 3.wav', { family: 'voice' }],
  ['VO 50 Wake Up.wav', { family: 'voice' }],
  ['Breakdown Synth 120bpm.wav', { family: 'synth', tempo: 120, tags: ['breakdown'] }],
  // Other forms of a word, and two words that are one.
  ['Basses/01.wav', { family: 'bass' }],
  ['Whooshes/01.wav', { family: 'whoosh' }],
  ['Lo-Fi Keys 1.wav', { family: 'keys', tags: ['lofi'] }],
  ['Crowd Chat.wav', { family: 'ambience', tags: ['crowd', 'chat'] }],
  ['vo/guard/vo_guard_hello_01.wav', { family: 'voice', tags: ['voice over', 'guard', 'hello'] }],
  ['Dialogue/line_014.wav', { family: 'voice' }],
  ['BGV Stack Left.wav', { family: 'voice' }],
  ['Fireworks Distant.wav', { family: 'effect' }],
  // The thing that sounds, and not what it does or where it is.
  ['Open Hats/OH - Sizzle.wav', { family: 'hat', tags: ['open', 'sizzle'] }],
  ['Hits/Trailer Hit Sub.wav', { family: 'impact', loop: false }],
  ['Weather/Heavy Rain On Car Roof.wav', { family: 'ambience' }],
  ['UI/button_click_03.wav', { family: 'effect' }],
  ['City Traffic Horns.wav', { family: 'ambience' }],
  ['Glitch Perc Loop 140bpm.wav', { family: 'percussion', loop: true, tempo: 140 }],
  ['Laser Lead 3.wav', { family: 'lead', tags: ['laser'] }],
  ['Jungle Groove 165bpm.wav', { family: 'beat', tempo: 165 }],
  // "Drums" says the group, and nothing here says that they go round.
  ['Jungle/165/Drums 3.wav', {}],
  // "Piano" is how softly it was played where another instrument and a number stand before it.
  ['flute_A4_05_piano_normal.wav', { family: 'winds', note: 'A4', velocity: 3, take: 5 }],
  ['french-horn_A2_1_piano_normal.wav', { family: 'brass', note: 'A2', velocity: 3, take: 1 }],
  ['tambourine__025_piano_shaken.wav', { family: 'percussion', velocity: 3 }],
  ['Strings and Piano C3.wav', { family: 'strings', note: 'C3' }],
  ['Drum Loop 120 Piano.wav', { family: 'piano', loop: true, tempo: 120 }],
  ['02 Piano C3.wav', { family: 'piano', note: 'C3' }],
  // From 60 on the number is sooner a tempo.
  ['Strings 120 Piano.wav', { family: 'piano', tags: ['strings'] }],
  // What a drum is struck with, and what a beat or a lead is like, is not what sounds.
  ['Timpani Soft Mallets C3.wav', { family: 'percussion', note: 'C3' }],
  ['Ride Mallet v3.wav', { family: 'cymbal', velocity: 3 }],
  ['Soft Mallets C3.wav', { family: 'mallet', note: 'C3' }],
  ['Rap Beat 90bpm.wav', { family: 'beat', tempo: 90 }],
  ['Rap 04.wav', { family: 'voice' }],
  ['Scream Lead 4.wav', { family: 'lead' }],
  ['Monster Growl 02.wav', { family: 'effect', tags: ['monster', 'growl'] }],
  ['Monster Bass Growl.wav', { family: 'bass', tags: ['monster', 'growl'] }],
  // A loop is one also where the word is joined to what goes round.
  ['Bassloop 04 C 140 BPM.wav', { family: 'bass', loop: true, note: 'C', tempo: 140 }],
  ['PERCLOOP_126_01.wav', { family: 'percussion', loop: true, tempo: 126 }],
  ['Padloops/02.wav', { family: 'pad', loop: true }],
  ['HHLoop_120.wav', { family: 'hat', loop: true, tempo: 120 }],
  ['Funkloop 98bpm.wav', { loop: true, tempo: 98, tags: ['funk'] }],
  ['Bloop 3.wav', {}],
  // The "a" of plain English is not the note, unless it is written as one.
  ['Footsteps In A Hallway.wav', { family: 'foley' }],
  ['roar_of_a_crowd_02.wav', { family: 'ambience' }],
  ['Bass Loop in A Dusty.wav', { family: 'bass', loop: true, note: 'A' }],
  ['bass_in_a_01.wav', { family: 'bass', note: 'A', take: 1 }],
  ['Root A Pad.wav', { family: 'pad', note: 'A' }],
  ['Keys In A (Wet).wav', { family: 'keys', note: 'A' }],
  ['Riff In E Guitar.wav', { family: 'guitar', note: 'E' }],
  // The morning is not A minor.
  ['Recording at 10.32.11 AM.wav', {}],
  ['Voice 9.15 AM.wav', { family: 'voice' }],
  ['Forest Birds 6am.wav', { family: 'ambience' }],
  ['Bass Loop 126am.wav', { family: 'bass', loop: true, key: 'A minor', tempo: 126 }],
  ['BASS_LOOP_126_AM.wav', { family: 'bass', loop: true, key: 'A minor', tempo: 126 }],
  ['BASS_LOOP_12_AM.wav', { family: 'bass', loop: true, key: 'A minor' }],
  ['break_87.5_am.wav', { family: 'beat', loop: true, key: 'A minor', tempo: 87.5 }],
  // Of a number on each side of "bpm", the one that loops are made at.
  ['Loop 24 BPM 120.wav', { loop: true, tempo: 120 }],
  ['Loop 90 BPM 120.wav', { loop: true, tempo: 90 }],
  // Beats that are counted say how long it is, and "8 beat" is a way of drumming.
  ['Tone Loop 4 beats.wav', { loop: true, tags: ['tone', '4 beats'] }],
  ['Rock 8 Beat 120bpm.wav', { family: 'beat', tempo: 120 }],
  // More spellings, and the kind of a file, which says nothing.
  ['HHC_01.wav', { family: 'hat', tags: ['closed'] }],
  ['KD-Hard-01.wav', { family: 'kick', tags: ['hard'] }],
  ['HHO_01.wav', { family: 'hat', tags: ['open'] }],
  ['Noises/01.wav', { family: 'noise' }],
  ['Crashes/01.wav', { family: 'cymbal' }],
  ['Hang-D-minor/Samples/A3_01.wav', { family: 'mallet', note: 'A3', key: 'D minor', take: 1 }],
  ['Phone Hang Up 2.wav', { family: 'effect', tags: ['phone', 'hang', 'up'] }],
  ['Thunderstorm.wav', { family: 'ambience' }],
  ['FXRiser 02.wav', { family: 'riser' }],
  ['Cello SFZ+FLAC/C3.wav', { family: 'strings', note: 'C3', tags: ['cello'] }],
  // Every object of the language has something of this name.
  ['constructor.wav', { tags: ['constructor'] }],
]

describe('what a name says', () => {
  it.each(NAMES)('%s', (path, says) => {
    expect(said(readName(path), says.tags !== undefined)).toEqual(says)
  })

  it.each(MORE_NAMES)('%s', (path, says) => {
    expect(said(readName(path), says.tags !== undefined)).toEqual(says)
  })

  it.each(CLOSE_CALLS)('%s', (path, says) => {
    expect(said(readName(path), says.tags !== undefined)).toEqual(says)
  })
})

describe('how sure a name is', () => {
  const sure = (path: string, fact: 'family' | 'loop' | 'note' | 'key' | 'tempo') =>
    readName(path)[fact]?.sure ?? 0

  it('is surer of the file than of its folder, and of a near folder than of a far one', () => {
    const own = sure('Kick 1.wav', 'family')
    const near = sure('Kicks/1.wav', 'family')
    const far = sure('Kicks/Old/Tape/1.wav', 'family')
    expect(own).toBeGreaterThan(near)
    expect(near).toBeGreaterThan(far)
    expect(far).toBeGreaterThan(0)
  })

  it('is surer of a word for one kind of sound than of one that can be about many', () => {
    expect(sure('Synth 3.wav', 'family')).toBeLessThan(sure('Bass 3.wav', 'family'))
    expect(sure('Noise 3.wav', 'family')).toBeLessThan(sure('Kick 3.wav', 'family'))
  })

  it('is less sure of a letter alone than of a key or an octave written out', () => {
    expect(sure('Bass D.wav', 'note')).toBeLessThan(sure('Bass D2.wav', 'note'))
    expect(sure('Bass D.wav', 'note')).toBeLessThan(sure('Bass Dm.wav', 'key'))
    // "in" or a tempo beside it says that it is meant as one.
    expect(sure('Drone D.wav', 'note')).toBeLessThan(sure('Drone in D.wav', 'note'))
    expect(sure('Synth Loop D.wav', 'note')).toBeLessThan(sure('Synth Loop D 90.wav', 'note'))
  })

  it('is less sure of an octave under nought, which can be the number of a take', () => {
    expect(sure('Piano A-1.wav', 'note')).toBeLessThan(sure('Piano A1.wav', 'note'))
  })

  it('is surer of a tempo with bpm by it than of a number a loop speaks for', () => {
    expect(sure('Bass Loop 120.wav', 'tempo')).toBeLessThan(sure('Bass 120bpm.wav', 'tempo'))
    expect(sure('Loops/Bass 120.wav', 'tempo')).toBeLessThan(sure('Bass Loop 120.wav', 'tempo'))
  })

  it('only guesses that a single drum goes round where nothing but a folder says so', () => {
    // Under a half it gives way to what is heard.
    expect(sure('Loops/House Pack/Kick 02.wav', 'loop')).toBeLessThan(0.5)
    expect(sure('Drum Loops/Kicks/Deep 02.wav', 'loop')).toBeLessThan(0.5)
    expect(sure('Drum Loops/Kick 100.wav', 'loop')).toBeLessThan(0.5)
    // Nobody writes a tempo on what is hit once.
    expect(sure('Drum Loops/Hat 124bpm 02.wav', 'loop')).toBeGreaterThan(0.8)
    expect(sure('Drum Loops/124 BPM/Hat 02.wav', 'loop')).toBeGreaterThan(0.7)
    expect(sure('Drum Loops/Hat Loop 02.wav', 'loop')).toBeGreaterThan(0.9)
    // And what plays a tune, or is a whole beat, is seldom there by itself.
    expect(sure('Loops/House Pack/Bass 02.wav', 'loop')).toBeGreaterThan(0.7)
    expect(sure('Drum Loops/Dusty Beat 02.wav', 'loop')).toBeGreaterThan(0.8)
  })
})

describe('the odd corners of a name', () => {
  it('knows every family by its own name', () => {
    // A kit is an instrument, and no recording is one.
    const others = ['unknown', 'kit']
    const named = Object.keys(SOUND_FAMILIES).filter((family) => !others.includes(family))
    expect(named.map((family) => readName(`${family}.wav`).family?.value)).toEqual(named)
  })

  it('leaves out how its file ends', () => {
    const recorded = ['wav', 'WAVE', 'bwf', 'w64', 'rf64', 'aif', 'aiff', 'aifc', 'flac', 'caf']
    const packed = ['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wma']
    for (const ending of [...recorded, ...packed, 'sfz', 'dspreset']) {
      expect(readName(`Coast/Gulls.${ending}`).name, ending).toBe('Gulls')
    }
  })

  it('goes over the edge of an octave with a sharp or a flat', () => {
    // B sharp is the C above it, and C flat the B below.
    expect(readName('Piano B#3.wav').note?.value.midi).toBe(60)
    expect(readName('Piano Cb4.wav').note?.value.midi).toBe(59)
    // Past the ends of the keyboard only the letter is left.
    expect(readName('Synth B9.wav').note?.value).toEqual({ pitchClass: 11, midi: null })
    expect(readName('Synth Cb-1.wav').note?.value).toEqual({ pitchClass: 11, midi: null })
  })

  it('gives the key of a folder to its tones and not to its drums', () => {
    const key = (path: string) => readName(path).key?.value
    expect(key('Kit 4 Am/Bass 1.wav')).toEqual({ root: 9, mode: 'minor' })
    expect(key('Kit 4 Am/Hat 1.wav')).toBeUndefined()
    expect(key('Kit 4 Am/Drums/01.wav')).toBeUndefined()
    // A kick can be tuned, and then its own name says so.
    expect(key('Kit 4 Am/Kick Dm.wav')).toEqual({ root: 2, mode: 'minor' })
  })

  it('gives what the files of one instrument share, whatever each is called', () => {
    const base = (path: string) => readName(path).base
    expect(base('Cello_Sus_C#3_pp_rr2.wav')).toBe('Cello Sus')
    expect(base('Cello_Sus_A2_ff_rr1.wav')).toBe('Cello Sus')
    expect(base('Cello 3 Eb2 v1.wav')).toBe('Cello 3')
    expect(base('Piano/C3.wav')).toBe('')
  })

  it('gives it without a number that may count the files or be the note again', () => {
    const both = (path: string) => [readName(path).base, readName(path).bare]
    expect(both('Cello Sus C3.wav')).toEqual(['Cello Sus', 'Cello Sus'])
    expect(both('01 Cello Sus G4.wav')).toEqual(['01 Cello Sus', 'Cello Sus'])
    // 67 is G4, and some count it as G3 or G5.
    for (const note of ['G3', 'G4', 'G5']) {
      expect(both(`Cello_Sus_067_${note}_100.wav`)).toEqual(['Cello Sus 067', 'Cello Sus'])
    }
    // 24 is a C, and three octaves from C4 nobody means that one.
    expect(both('Synth 24 C4.wav')).toEqual(['Synth 24', 'Synth 24'])
    // A number that says what it is counts nothing.
    expect(both('808 Long C2.wav')).toEqual(['808 Long', '808 Long'])
    expect(both('Bass 120bpm C2.wav')).toEqual(['Bass 120bpm', 'Bass 120bpm'])
  })

  it('cuts what is too long and leaves out what cannot be seen', () => {
    const long = readName(`${'x'.repeat(5000)}/${'Kick '.repeat(3000)}.wav`)
    expect(long.name.length).toBeLessThanOrEqual(120)
    expect(long.tags.every((tag) => tag.length <= 24)).toBe(true)
    expect(long.family?.value).toBe('kick')
    expect(readName('Sna\u202ere\u0000\n 01.wav').name).toBe('Sna re 01')
    // A name from a disk that keeps an accent apart from its letter is the same name.
    expect(readName('Cafe\u0301.wav').name).toBe('Caf\u00e9')
    // The cut falls inside a sign that takes two places.
    expect(readName(`${'a'.repeat(119)}\u{1F941}.wav`).name).toBe('a'.repeat(119))
    expect(readName('').name).toBe('unnamed')
  })

  it('has at most so many words of one path', () => {
    const words = Array.from(
      { length: 90 },
      (_, i) => `q${'abcdefghij'[i % 10]}z${'klmnopqrs'[i % 9]}`,
    )
    expect(readName(`${words.join(' ')}.wav`).tags.length).toBeLessThanOrEqual(24)
  })

  it('says which group a name is of only where it says no more', () => {
    expect(readName('Drums/01.wav')).toMatchObject({ family: null, group: 'drums' })
    // One drum of a kit, and not a kit.
    expect(readName('Sunday Drum Kit/01.wav')).toMatchObject({ family: null, group: 'drums' })
    expect(readName('Drums/Snare 01.wav').group).toBeNull()
    // Of two, the later: these are drums that play a melody.
    expect(readName('Melodic Drums 01.wav').group).toBe('drums')
    expect(readName('Melodies/01.wav').group).toBe('tuned')
  })
})

describe('several names of one sound', () => {
  it('takes each fact from the name that is surest of it', () => {
    const merged = mergeNames([
      readName('Export/audio 07.wav'),
      readName('Snares/Dusty 90bpm.wav'),
      readName('Best of/Snare Dusty Am.wav'),
    ])
    expect(merged.name).toBe('audio 07')
    expect(merged.family).toEqual(readName('Snare.wav').family)
    expect(merged.tempo?.value).toBe(90)
    expect(merged.key?.value).toEqual({ root: 9, mode: 'minor' })
    expect(merged.tags).toEqual(['export', 'dusty', 'best'])
  })

  it('takes a group, a loop and a note from whichever says one, and the first of two as sure', () => {
    const merged = mergeNames([
      readName('01.wav'),
      readName('Drums/07.wav'),
      readName('Kick Loop C1.wav'),
      readName('Snare Loop G1.wav'),
    ])
    expect(merged.group).toBe('drums')
    expect(merged.loop?.value).toBe(true)
    expect(merged.note?.value.midi).toBe(24)
    expect(merged.family?.value).toBe('kick')
  })
})

describe('what a person asks for', () => {
  const asked = (text: string) => {
    const { families, ...rest } = readWords(text)
    return { families: families.map(({ family }) => family), ...rest }
  }
  const nothing = { group: null, loop: null, note: null, key: null, tempo: null, words: [] }

  it.each([
    [
      'warm pad in D minor',
      { families: ['pad'], key: { root: 2, mode: 'minor' }, words: ['warm'] },
    ],
    ['dusty snare 90 bpm loop', { families: ['snare'], loop: true, tempo: 90, words: ['dusty'] }],
    ['something like glass', { families: [], words: ['glass'] }],
    ['a short open hat', { families: ['hat'], words: ['short', 'open'] }],
    ['a piano in c', { families: ['piano'], note: { pitchClass: 0, midi: null } }],
    ['drum loop with no kick', { families: ['beat'], loop: true, words: ['no kick'] }],
    [
      'bass one-shots in F#',
      { families: ['bass'], loop: false, note: { pitchClass: 6, midi: null } },
    ],
    ['guitar pad', { families: ['guitar', 'pad'], words: ['pad'] }],
    ['kick 04', { families: ['kick'], words: ['04'] }],
    // How long it is to be, which the fourth of its kind is not.
    ['a noisy riser, 4 seconds', { families: ['riser'], words: ['noisy', '4 seconds'] }],
    ['uplifter 4bars', { families: ['riser'], words: ['4 bars'] }],
    ['a 30 second pad', { families: ['pad'], words: ['30 second'] }],
    ['some drums', { families: [], group: 'drums' }],
    ['a dusty drum kit', { families: ['kit'], group: 'drums', words: ['dusty'] }],
    ['a loop of drums', { families: ['beat'], group: 'drums', loop: true }],
    ['a beat without the hats', { families: ['beat'], words: ['no hats'] }],
    ['a kick without much sub', { families: ['kick'], words: ['no sub'] }],
    ['a dry snare with no reverb', { families: ['snare'], words: ['dry', 'no reverb'] }],
    ['a pad that is not too bright', { families: ['pad'], words: ['no bright'] }],
    ['a pad, and not like a bell', { families: ['pad'], words: ['no bell'] }],
    ['without you vocal', { families: ['voice'], words: ['without'] }],
    ['one-shot bass, less growl', { families: ['bass'], loop: false, words: ['no growl'] }],
    // How hard it was played is a word to look for, since no field is asked for it.
    [
      'a cello, pianissimo, take 3',
      { families: ['strings'], words: ['cello', 'pianissimo', 'take', '3'] },
    ],
    ["I'm looking for something dark", { families: [], words: ['dark'] }],
    // The "am" of a sentence is no word to look for, and neither is one that was read as the key.
    ['I am looking for a warm pad', { families: ['pad'], words: ['warm'] }],
    [
      'warm pad am 100 bpm',
      { families: ['pad'], key: { root: 9, mode: 'minor' }, tempo: 100, words: ['warm'] },
    ],
    ['a pad in eb', { families: ['pad'], note: { pitchClass: 3, midi: null } }],
    ['a bb gun', { families: ['effect'], words: ['bb', 'gun'] }],
    ['pad in a flat', { families: ['pad'], note: { pitchClass: 8, midi: null } }],
    ['a sharp snare', { families: ['snare'], words: ['sharp'] }],
    ['a flat minor pad', { families: ['pad'], key: { root: 8, mode: 'minor' } }],
    ['pad in a minor', { families: ['pad'], key: { root: 9, mode: 'minor' } }],
    ['a pad in a minor key', { families: ['pad'], words: ['minor'] }],
    ['a pad in c minor key', { families: ['pad'], key: { root: 0, mode: 'minor' } }],
    ['a pad in A minor key', { families: ['pad'], key: { root: 9, mode: 'minor' } }],
    ['footsteps in a hallway', { families: ['foley'], words: ['footstep', 'hallway'] }],
    ['a pad in a 3/4 song', { families: ['pad'], words: ['3', '4', 'song'] }],
    ['a bass in a 70s style', { families: ['bass'], words: ['70', 'style'] }],
    ['a pad in a, 45 bpm', { families: ['pad'], note: { pitchClass: 9, midi: null }, tempo: 45 }],
    [
      'pad in a 120, warm',
      { families: ['pad'], note: { pitchClass: 9, midi: null }, tempo: 120, words: ['warm'] },
    ],
    ['stab in f sharp', { families: ['stab'], loop: false, note: { pitchClass: 6, midi: null } }],
    ['a chord in Dm7', { families: ['stab'], key: { root: 2, mode: 'minor' }, words: ['chord'] }],
    ['', { families: [] }],
  ] as const)('%s', (text, says) => {
    expect(asked(text)).toEqual({ ...nothing, ...says })
  })

  it('reads all of it, however long', () => {
    const words = Array.from({ length: 40 }, (_, i) => `qu${'abcdefgh'[i % 8]}${'klmno'[i % 5]}t`)
    const { words: read, key } = asked(`${words.join(' ')} in D minor`)
    expect(read).toEqual(words)
    expect(key).toEqual({ root: 2, mode: 'minor' })
  })
})
