// What a recording plays, as it is told to whoever writes music with it and
// cannot hear it. Everything here is plain data, in seconds from the start of
// the file: where that falls in a bar is worked out when it is put in words
// (./text.ts), since a recording may have no bars at all.

import { type SoundKey } from '../types'

/** The beats a sound goes by, when it has any: its first beat is its first frame. */
export interface PlayingGrid {
  readonly bpm: number
  readonly beats: number
  readonly beatsPerBar: number
}

/** A note as it was played. */
export interface NoteHeard {
  readonly atSec: number
  readonly endSec: number
  /** A MIDI note with its fraction, as it is played. */
  readonly note: number
  /** Beside the loudest note, in dB. */
  readonly levelDb: number
  /** How sure it is that this note begins here, 0 to 1. */
  readonly sure: number
  /** Of several at once, which of them: the lowest or the highest. Of a chord broken into its notes, none. */
  readonly voice?: 'low' | 'high'
}

/** A chord, for as long as it stands. */
export interface ChordHeard {
  readonly atSec: number
  readonly endSec: number
  /** As the pieces write it: `Em7`, `C/G`. */
  readonly symbol: string
  readonly sure: number
}

export type DrumHeard = 'kick' | 'snare' | 'hat' | 'open hat' | 'tom' | 'cymbal' | 'percussion'

/** Drums struck at one moment. */
export interface StrokeHeard {
  readonly atSec: number
  /** Where the next one begins, or it has died away. */
  readonly endSec: number
  /** All that is struck there at once, such as a kick under a hat. */
  readonly drums: readonly DrumHeard[]
  /** Beside the loudest stroke, in dB. */
  readonly levelDb: number
  /**
   * How loud each of `drums` is beside the loudest of its own kind, in dB. One
   * that hides under another is taken to be as loud as it usually is.
   */
  readonly drumsDb: readonly number[]
  readonly sure: number
}

/** What a recording plays. */
export interface Playing {
  readonly version: number
  /** What it is for the most part: one note at a time, several at once, drums, or nothing that has notes or strokes. */
  readonly kind: 'line' | 'chords' | 'strokes' | 'nothing'
  /** How sure that and what follows is, over all of it, 0 to 1. */
  readonly sure: number
  /** The key its notes are in, which says how they are spelled. */
  readonly key: SoundKey | null
  /**
   * The notes of a line, or of chords that are broken into their notes. Of several voices, only
   * what can be told: the lowest and the highest of them.
   */
  readonly notes: readonly NoteHeard[]
  readonly chords: readonly ChordHeard[]
  /** The strokes of drums, by themselves or over the notes of a line or of chords. */
  readonly strokes: readonly StrokeHeard[]
  /** Where it sounds, between the places where it rests: its phrases. */
  readonly phrases: readonly { readonly fromSec: number; readonly toSec: number }[]
}
