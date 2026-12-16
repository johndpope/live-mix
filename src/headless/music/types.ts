// What the readers of written music hand each other. Time is in beats: a beat
// is a quarter note whatever the meter, counted from the start of the section.
// How long a beat lasts is the business of the piece's timeline.

import { type TextIssue } from '../issues'

/** One note, as exact as a note gets before a tempo is known. */
export interface BeatNote {
  /** When it begins, in beats from the start of the section. Under 0 in a pickup bar. */
  readonly beat: number
  /** How long it lasts, in beats. */
  readonly beats: number
  /** The beats it was given, where it is held for more or for less than those. */
  readonly given?: number
  /** The beat of the strum that it is a string of: a hand goes over those one after another, and strikes once. */
  readonly stroke?: number
  /** A MIDI note: 60 is C4. */
  readonly note: number
  /** How hard it is played, over 0 and up to 1. */
  readonly velocity: number
}

/** Notes with no place in a section yet, and how many beats they take up with their rests. */
export interface Phrase {
  readonly notes: readonly BeatNote[]
  readonly beats: number
}

/** One hit of a drum pattern: a voice of a kit by the name the pattern gave it. */
export interface StepHit {
  readonly voice: string
  readonly beat: number
  /** One step: a hit holds no longer than that, and a drum takes no notice of it. */
  readonly beats: number
  readonly velocity: number
}

/** How hard the signs of a pattern play, and a note with nothing said about it (`plain`). */
export const VELOCITY = { soft: 0.42, plain: 0.72, accent: 0.96 } as const

/** The marks of written music for how hard to play, as the levels they stand for, from 1 to 127. */
export const DYNAMICS: Readonly<Record<string, number>> = {
  ...{ ppp: 16, pp: 33, p: 49, mp: 64, mf: 80, f: 96, ff: 112, fff: 127 },
}

/** The stretch a text is read for. */
export interface BarShape {
  /** Beats in a bar: 4 in 4/4, 3 in 3/4 and in 6/8, 3.5 in 7/8. */
  readonly beatsPerBar: number
  /** Bars in the section. */
  readonly bars: number
  /** Beats of a bar that stands before the section's first: absent or 0 for none. */
  readonly pickup?: number
}

/** What a reader made of a text, and what it has to say about it. */
export interface Reading<T> {
  readonly value: T
  readonly issues: readonly TextIssue[]
}

/** A chord as its symbol says. */
export interface Chord {
  /** As written: `Dm9`. */
  readonly symbol: string
  /** The root's pitch class, 0 for C to 11 for B. */
  readonly root: number
  /** Semitones above the root, lowest first, from 0. A ninth is 14, not 2. */
  readonly tones: readonly number[]
  /** The pitch class under it: the root, or the note after a slash. */
  readonly bass: number
}

/** A chord and how long it stands. `null` is a stretch with no chord. */
export interface TimedChord {
  readonly beat: number
  readonly beats: number
  readonly chord: Chord | null
}

/** A key: the notes a melody stays in. */
export interface MusicKey {
  /** The tonic's pitch class, 0 for C to 11 for B. */
  readonly root: number
  /** `major`, `minor`, `dorian` and so on: a name in `SCALES`. */
  readonly scale: string
  /** Semitones above the tonic, lowest first, from 0. */
  readonly steps: readonly number[]
}
