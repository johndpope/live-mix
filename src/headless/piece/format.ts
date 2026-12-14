// A piece once its document has been read: every name stands for a thing,
// every default is in its place, and time is still counted in beats. How a
// document is written is in `docs/pieces.md`; `check.ts` reads one into this.

import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { type PreparedZoneLoad } from '../../dsp/zones/zone-map'
import { type LoopFacts } from '../../library/fit'
import { type BeatNote, type FollowOptions, type MusicKey, type TimedChord } from '../music'
import { type Role } from './roles'

/** The version of the format a document is written in. */
export const PIECE_FORMAT = 1

/** The longest piece there can be, in seconds. */
export const LONGEST_PIECE = 600

/** What moves and fades call the whole of it, which no part and no space can be called. */
export const MIX = 'mix'

// --- Sounds -------------------------------------------------------------------------

/** What plays the notes of a part: an instrument, with the effects its sound comes with. */
export interface InstrumentSound {
  readonly kind: 'instrument'
  readonly patch: Patch & { readonly instrument: PatchDevice }
  /** The recordings a sampling instrument plays, read when they are needed: those that these notes ask for. */
  readonly zones?: (notes: readonly StruckNote[]) => Promise<PreparedZoneLoad>
}

/** A note, how hard it is struck, 0 to 1, and how many seconds it sounds: until it has died away. */
export interface StruckNote {
  readonly note: number
  readonly gain: number
  readonly seconds: number
}

/** A recording, or several takes of one thing, played as it is. */
export interface RecordedSound {
  readonly kind: 'recording'
  readonly seconds: number
  /** The note it sounds at, or null for a sound with none. */
  readonly note: number | null
  /** How it goes round, when it does: with a beat that can be fitted, or as a bed with none. */
  readonly loop?: LoopFacts | 'bed'
  /** Where its hits begin, in seconds, for a loop that is fitted to a tempo. */
  readonly onsetsSec?: readonly number[]
  /** Its takes, at any rate, read when they are needed. They are played in turn. */
  readonly takes: () => Promise<readonly PlanarAudio[]>
}

/** Something a part can play, as whoever found it hands it over. */
export interface PartSound {
  /** What finds it again: this is what the kept document says. */
  readonly id: string
  /** What it is, in a few words. */
  readonly name: string
  readonly role: Role
  /** The lowest and the highest note it has. Absent where any can be asked for. */
  readonly range?: readonly [low: number, high: number]
  /** The notes of its drums by name, when its keys are drums. */
  readonly drums?: Readonly<Record<string, number>>
  /** What its recordings are known by: other recordings have another. Absent when it has none. */
  readonly content?: string
  /** What its licence asks to be said where it is used. */
  readonly credit?: string
  readonly plays: InstrumentSound | RecordedSound
}

// --- Parts --------------------------------------------------------------------------

/** How a part plays: what a hand adds to what is written. */
export interface PartFeel {
  /** The share of a pair of notes its first half takes: 0.5 is straight. */
  readonly swing: number
  /** How long one half of a pair is, in beats. */
  readonly grid: number
  /** How far it strays in time, 0 to 1. */
  readonly loose: number
  /** How far it strays in loudness, 0 to 1. */
  readonly touch: number
}

/** A part that steps back each time another one strikes. */
export interface Duck {
  readonly by: string
  /** The note that counts, for one drum of a kit. Absent: every one. */
  readonly note?: number
  /** How far, in dB under 0. */
  readonly down: number
  /** How long it takes to come back, in beats. */
  readonly back: number
}

export interface PiecePart {
  readonly name: string
  readonly sound: PartSound
  readonly role: Role
  /** In dB from where its role puts it. */
  readonly level: number
  readonly pan: number
  /** Its own effects, after those its sound came with. */
  readonly effects: readonly PatchDevice[]
  /** The spaces it is sent to, in dB. */
  readonly sends: ReadonlyMap<string, number>
  readonly duck?: Duck
  readonly feel: PartFeel
}

export interface PieceSpace {
  readonly name: string
  /** What the sound sent to it goes through: the space itself, and what comes after it. */
  readonly devices: readonly PatchDevice[]
  readonly level: number
}

// --- Music --------------------------------------------------------------------------

/** One thing a part does in a section. It may do several at once. */
export type Line =
  | {
      readonly kind: 'notes'
      readonly notes: readonly BeatNote[]
      /** Each sounds until the next of its kind strikes or it has rung out, however long it is written. */
      readonly ring?: boolean
    }
  | {
      readonly kind: 'follow'
      readonly options: Omit<FollowOptions, 'seed' | 'place' | 'from' | 'shape'>
    }
  /** Sounds from the start of the section to its end: these notes, or the recording itself. */
  | { readonly kind: 'hold'; readonly notes: readonly number[] }

/**
 * What a move changes: how loud a part, a space or the `mix` is, where it
 * stands between left and right, or a control of one of its devices. A part's
 * first device is what plays it, and its effects come after, those of its
 * sound before its own.
 */
export type MoveTarget =
  | { readonly kind: 'level' | 'pan'; readonly of: string }
  | {
      readonly kind: 'control'
      readonly of: string
      readonly device: number
      readonly control: string
    }

/** A control that goes somewhere over a section: its values, evenly spaced from start to end. */
export interface Move {
  readonly target: MoveTarget
  readonly values: readonly number[]
}

export interface Section {
  readonly name: string
  readonly bars: number
  readonly beatsPerBar: number
  /** Beats of a bar that stands before the first. */
  readonly pickup: number
  /** Beats per minute at its start and at its end. */
  readonly tempo: readonly [from: number, to: number]
  readonly key?: MusicKey
  readonly chords: readonly TimedChord[]
  /** What each part does, for those that do something. */
  readonly lines: ReadonlyMap<string, readonly Line[]>
  readonly moves: readonly Move[]
}

// --- The whole ----------------------------------------------------------------------

export interface PieceMix {
  /** What the whole is brought to, in LUFS. */
  readonly loudness: number
  /** What no peak goes over, in dBTP. */
  readonly peak: number
  readonly effects: readonly PatchDevice[]
  /** Beats it takes to come in, and to go out. */
  readonly fadeIn: number
  readonly fadeOut: number
}

export interface Piece {
  readonly title: string
  readonly seed: number
  readonly key?: MusicKey
  readonly parts: readonly PiecePart[]
  readonly spaces: readonly PieceSpace[]
  /** The sections in the order they are played, one as often as it comes. */
  readonly form: readonly Section[]
  readonly loop: boolean
  readonly mix: PieceMix
}
