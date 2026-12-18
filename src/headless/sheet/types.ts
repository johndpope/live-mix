// The notes of a piece or of a recording as one plain structure: what every
// part sounds, when, for how long, how hard and how surely. What is written
// and what was read off a recording stand in it side by side, each as it is
// heard, so whoever holds one against the other, puts it in words or hands it
// to another program does not have to know what became of it on the way.

import { type SoundKey } from '../../library'
import { type Playing } from '../../library/playing'
import { type MusicKey } from '../music'
import { type PedalOutline } from '../report/types'

/** Where something is heard and for how long: in beats, and in seconds from the start of the sound. */
export interface SheetPlace {
  /** From 0 at the first section. A pickup lies under 0. */
  readonly beat: number
  readonly beats: number
  readonly atSec: number
  /** In a piece that loops it can go on past the end, and is then heard at the start. */
  readonly durSec: number
}

/**
 * Where a tone comes from. A place in a recording is counted as the cut of a
 * piece counts it: in beats of a loop as it is heard in the piece, and in
 * seconds of the file for one that goes by no beat.
 */
export type SheetSource =
  /** A note of the document: the key it is written as, and its beat before a hand moved it. */
  | { readonly is: 'written'; readonly key: number; readonly beat: number }
  /** A note that nobody wrote: a part made it of the chords it follows, or its instrument of the keys it was given. */
  | { readonly is: 'made'; readonly key: number; readonly beat: number }
  /** A tone that was read off a recording. */
  | { readonly is: 'read'; readonly place: number }
  /**
   * A tone that a chord has by its name, and that was not heard by itself: what
   * rings where it stands is an overtone of a lower tone as well. It may lie in
   * another octave, or not be there.
   */
  | { readonly is: 'named'; readonly place: number; readonly symbol: string }

/** A tone as it sounds. */
export interface SheetNote extends SheetPlace {
  /** A MIDI note with its fraction: 60.15 is 15 cents over C4. */
  readonly note: number
  /** How hard it is played, 0 to 1. Of what is recorded, how loud it is beside the loudest that was read of its recording. */
  readonly strength: number
  /** How sure it is that this tone sounds there, 0 to 1. */
  readonly sure: number
  readonly from: SheetSource
}

/** A chord that was heard in a recording, as it sounds in the piece. */
export interface SheetChord extends SheetPlace {
  readonly symbol: string
  /** The pitch classes of its root and of its lowest note, 0 for C to 11 for B. */
  readonly root: number
  readonly bass: number
  /** Semitones over the root, lowest first, from 0. */
  readonly tones: readonly number[]
  /** How far all of it is from the usual tuning, in cents. */
  readonly cents: number
  readonly strength: number
  readonly sure: number
  /** Where in its recording it is, as `SheetSource` counts it. */
  readonly place: number
}

/** A drum that is struck. */
export interface SheetStroke extends SheetPlace {
  /** What it is called: `kick`, `open hat`. */
  readonly drum: string
  /** Its key in the General MIDI drum map. */
  readonly key: number
  readonly strength: number
  readonly sure: number
  readonly from: SheetSource
}

/** A tone that a key of an instrument sounds, beside the key. */
export interface KeyTone {
  /** How far over the key it is, in semitones with their fraction: 0 is the key itself, and -12 an octave under it. */
  readonly semitones: number
  /** How strong it is beside the strongest of them, 0 to 1. One of strength `s` is 40 log s dB beside it. */
  readonly strength: number
  readonly sure: number
  /** How long after the first of them it comes, in seconds. */
  readonly late: number
  /**
   * How much softer it is where left and right are added, as on one speaker, in
   * dB: 0 for one that is the same on both sides, 3 for one that is on one of
   * them, and more than 6 for one that is all but gone.
   */
  readonly lost: number
}

/** What one key of an instrument sounds, found by striking it alone. */
export interface KeyStruck {
  readonly key: number
  /** What it sounds at once. The one it is heard as comes first. Empty where no tone of it could be told. */
  readonly tones: readonly KeyTone[]
  /**
   * How often something is struck in it, at the least: 1 for most, and more for
   * a key that plays a phrase. 0 for one that is silent.
   */
  readonly strokes: number
}

/** What a part plays from its recording. */
export interface SheetReading {
  /** What it is for the most part, and how sure that is. */
  readonly kind: Playing['kind']
  readonly sure: number
  /** The key of its notes in the file. */
  readonly key: SoundKey | null
  /** How far its notes are from the usual tuning in the piece, in cents. */
  readonly cents: number
  /** How far it is moved in pitch where it plays, in semitones, each way once and the most used first. */
  readonly moved: readonly number[]
  /** Whether any of it is played backwards. */
  readonly back: boolean
  /**
   * Of a sound that is struck as one note and plays several: how many notes one
   * stroke of it plays, or how many chords where it plays those.
   */
  readonly aStroke?: number
}

/** Where the sustain pedal is from a place on, until the next. */
export interface SheetFoot extends Pick<SheetPlace, 'beat' | 'atSec'> {
  /** How far down it is: 0 for up, 1 for all the way. */
  readonly depth: number
}

/** What a foot does while a part plays. */
export interface SheetPedal {
  /** On which beats of a section it comes up, for each that it is used in, the first time that is played. */
  readonly up: readonly PedalOutline[]
  /** All that it does, from the start of the piece to its end. Where that does not loop, the last is where all is let go. */
  readonly foot: readonly SheetFoot[]
}

/** What one part sounds. */
export interface SheetPart {
  readonly name: string
  readonly sound: { readonly id: string; readonly name: string }
  /** How sure what stands here is as a whole, 0 to 1. */
  readonly sure: number
  /** All tones that sound, and of a drum those that it rings on. */
  readonly notes: readonly SheetNote[]
  readonly chords: readonly SheetChord[]
  readonly strokes: readonly SheetStroke[]
  /**
   * How it uses the sustain pedal. Its notes are as long as their keys are
   * down, and ring on until that comes up.
   */
  readonly pedal?: SheetPedal
  /** Its instrument makes notes of its own out of what is written, and `notes` are those. */
  readonly makesNotes?: boolean
  /** Of an instrument that plays notes: what its keys sound. Where others play some of the notes that it makes, theirs are here too. */
  readonly struck?: readonly KeyStruck[]
  /** Of a recording: what was read in it. */
  readonly reading?: SheetReading
  /** It strikes a cymbal, which has no note: one that is `known` for one, or a recording that is only `heard` to ring as one does. */
  readonly cymbal?: 'known' | 'heard'
}

/** A section at one of the places it has in the piece. */
export interface SheetSection {
  readonly name: string
  /** The number of its first bar, from 1, and how many it has. */
  readonly bar: number
  readonly bars: number
  readonly beat: number
  readonly beats: number
  readonly beatsPerBar: number
  /** The note a bar is counted in, as its meter is written: 8 for 6/8. Absent where none is. */
  readonly countedIn?: number
  readonly atSec: number
  readonly durSec: number
  /** Beats per minute where it begins and where it ends, as it is written. It goes evenly from one to the other. */
  readonly tempo: readonly [from: number, to: number]
  /**
   * For one whose beat gives and takes as a performance has it: beats of the
   * piece with the second that each falls on, from its first to its end.
   */
  readonly pulse?: readonly (readonly [beat: number, atSec: number])[]
  readonly key?: MusicKey
  /** The chords that are written for it, by the beat of the piece. `null` is none. */
  readonly chords: readonly {
    readonly beat: number
    readonly beats: number
    readonly symbol: string | null
  }[]
}

/** The notes of a piece, or of one recording. */
export interface Sheet {
  readonly title: string
  readonly seconds: number
  readonly beats: number
  /** Beats before the first section. Its first second is the start of the sound. */
  readonly pickup: number
  readonly loop: boolean
  readonly sections: readonly SheetSection[]
  readonly parts: readonly SheetPart[]
}
