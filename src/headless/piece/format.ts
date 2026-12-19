// A piece once its document has been read: every name stands for a thing,
// every default is in its place, and time is still counted in beats. How a
// document is written is in `docs/pieces.md`; `check.ts` reads one into this.

import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { type PreparedZoneLoad } from '../../dsp/zones/zone-map'
import { type LoopFacts } from '../../library/fit'
import { type BeatNote, type FollowOptions, type MusicKey, type TimedChord } from '../music'
import { type HandName, type Performing } from '../music/performing'
import { type Pedalling } from './pedal'
import { type Role } from './roles'

/** The version of the format a document is written in. */
export const PIECE_FORMAT = 1

/** The longest piece there can be, in seconds. */
export const LONGEST_PIECE = 600

/** What moves and fades call the whole of it, which no part, no space and no group can be called. */
export const MIX = 'mix'

// --- Sounds -------------------------------------------------------------------------

/** What plays the notes of a part: an instrument, with the effects its sound comes with. */
export interface InstrumentSound {
  readonly kind: 'instrument'
  readonly patch: Patch & { readonly instrument: PatchDevice }
  /**
   * The recordings a sampling instrument plays, read when they are needed:
   * those that these notes ask for, in as many shares as it takes for each to
   * fit into one.
   */
  readonly zones?: ReadsZones
  /**
   * The same once it knows what it plays, for one whose recordings have to be
   * made ready for it. `touch` asks for louder to go with harder by that power.
   */
  readonly ready?: (notes: readonly StruckNote[], touch?: number) => ReadyInstrument
  /**
   * Its notes can grow and fall while they are held, as those of a bow and a
   * breath do. One that is `struck` as loud as it is played has each note go
   * on from there. Any other plays them all alike, and is given the `whole`.
   */
  readonly swells?: 'struck' | 'whole'
  /**
   * After how many seconds from its time on each of these notes is over, however
   * long it is held. Undefined for one that goes round. Only what a bow, a breath
   * or a voice kept going was recorded has it: nobody holds what is struck.
   */
  readonly lasts?: (notes: readonly StruckNote[], touch?: number) => readonly (number | undefined)[]
  /** How many seconds each of these notes takes from where it is heard until its recording is at its full level. */
  readonly climbs?: (notes: readonly StruckNote[], touch?: number) => readonly number[]
}

/** Some of the notes that were asked for, by where they stand among them, and the recordings they play. */
export interface LoadedNotes {
  readonly notes: readonly number[]
  readonly zones: PreparedZoneLoad
}

/** What reads the recordings that some notes play. Once the call has ended it begins no other. */
export type ReadsZones = (
  notes: readonly StruckNote[],
  signal?: AbortSignal,
) => Promise<readonly LoadedNotes[]>

/** A sampling instrument that is made ready for some notes. */
export interface ReadyInstrument {
  /** How it is given each of them, so that they are heard as they are written. */
  readonly handed: readonly HandedNote[]
  /** How it is set for them, beside how it is. */
  readonly settings: Readonly<Record<string, number>>
  /** Its recordings, for the notes as it is given them. */
  readonly zones: ReadsZones
  /** The same for the notes that are slurred, which are played beside the others. Absent where they are played as those are. */
  readonly slurs?: {
    readonly settings: Readonly<Record<string, number>>
    /** Seconds a note takes to die away that another goes on from. */
    readonly release: number
    readonly zones: ReadsZones
  }
}

/** How an instrument is given a note. */
export interface HandedNote {
  /** Seconds it is struck before its time, so that it is heard in time: a bow is heard before its note is. */
  readonly early: number
  /** How hard it is struck for it, 0 to 1. */
  readonly gain: number
  /** Seconds it is let go before its time. */
  readonly sooner?: number
  /** It is played as one that is slurred: of its recording, only what comes once it is under way. */
  readonly slurred?: boolean
}

/** A note, how hard it is struck, 0 to 1, and how many seconds it sounds: until it has died away. */
export interface StruckNote {
  readonly note: number
  readonly gain: number
  readonly seconds: number
  /** It goes on from the note before it, on the same bow or breath. */
  readonly slurred?: boolean
  /** Another goes on from it. */
  readonly goesOn?: boolean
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
  /**
   * How hard each of its takes was struck, 0 to 1, where they were not all struck
   * alike. A stroke is played by those that were struck about as hard, in turn.
   */
  readonly struck?: readonly number[]
  /** It rings on when it is struck again, as a cymbal does. Any other is cut off by its next stroke. */
  readonly ringsOn?: boolean
  /** It was made as a cymbal, which has no note. A recording of one is known by its name. */
  readonly isCymbal?: boolean
}

/** What something is that was made here. It is played as a recording is, and is none. */
export interface Made {
  readonly as: 'sound effect' | 'piece' | 'rehearsal'
  /** Whether something that was recorded plays in it. All else of it was computed. */
  readonly ofRecordings: boolean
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
  /** Whose hand plays it, where that is known of more than its name. */
  readonly hand?: HandName
  /** Whether one plays in it or many do, where what it is called says so. */
  readonly players?: 'one' | 'many'
  /** What ends those of its drums that others stop, by their notes. Absent where none does. */
  readonly stops?: ReadonlyMap<number, Stop>
  /** What its recordings are known by: other recordings have another. Absent when it has none. */
  readonly content?: string
  /** What its licence asks to be said where it is used. */
  readonly credit?: string
  /** What it is, where it was made here. Absent for an instrument, and for a file of somebody's. */
  readonly made?: Made
  readonly plays: InstrumentSound | RecordedSound
}

/** What is known of the loop a sound plays, where it is one with a beat. */
export const loopIn = ({ plays }: Pick<PartSound, 'plays'>): LoopFacts | undefined =>
  plays.kind === 'recording' && plays.loop !== 'bed' ? plays.loop : undefined

/** What ends a drum of a kit, as a closed hat ends the open one. */
export interface Stop {
  /** The notes whose strokes do. Its own is one of them only where the kit says so. */
  readonly by: ReadonlySet<number>
  /** How many seconds it takes to go then. */
  readonly fadeSec: number
  /** How long all of it is, in seconds as it was recorded. For ever, where it goes round. */
  readonly wholeSec: number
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
  /** How far its phrases rise and fall, 0 to 1. */
  readonly shape: number
  /** How many milliseconds it sits behind the beat, under 0 for before it. */
  readonly late: number
  /** How many milliseconds a chord takes from its lowest note to its highest. */
  readonly roll: number
}

/** What another part makes room for: a part, or one drum of a kit. */
export interface Leader {
  readonly part: string
  /** The note that counts, for one drum of a kit. Absent: every one. */
  readonly note?: number
}

/** A part that steps back each time one of some others strikes. */
export interface Duck {
  readonly by: readonly Leader[]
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
  /** Its own effects, after those its sound came with. They hear it at `INTO_EFFECTS`, however loud it is. */
  readonly effects: readonly PatchDevice[]
  /** The spaces it is sent to, in dB. */
  readonly sends: ReadonlyMap<string, number>
  /** The group it is in. */
  readonly group?: string
  readonly duck?: Duck
  readonly feel: PartFeel
  /** How many dB louder it is at ff than at pp. Absent: as many as what plays it makes of that. */
  readonly rangeDb?: number
  /** How it is performed. Absent: as it is written, with its feel. */
  readonly performing?: Performing
  /** How it uses the sustain pedal, where its section does not say. Absent: not at all. */
  readonly pedal?: Pedalling
  /** It sounds one note at a time, and the piece sets its `release`: each note rings on for as long as that says. */
  readonly ringsAsSaid?: boolean
}

export interface PieceSpace {
  readonly name: string
  /** What the sound sent to it goes through: the space itself, and what comes after it. */
  readonly devices: readonly PatchDevice[]
  readonly level: number
}

/** Parts that go through the same effects as one sound, and are turned up and down as one. */
export interface PieceGroup {
  readonly name: string
  /** What they make of how loud it is, is taken back, also where their controls move. */
  readonly effects: readonly PatchDevice[]
  /** In dB from where the roles of its parts put them. */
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
      readonly options: Omit<FollowOptions, 'seed' | 'place' | 'from' | 'shape' | 'carried'>
    }
  /** Sounds from the start of the section to its end: these notes, or the recording itself. */
  | { readonly kind: 'hold'; readonly notes: readonly number[] }
  /** Pieces of a recording, which runs at `speed` and is moved in pitch by so many semitones beside. */
  | {
      readonly kind: 'cut'
      readonly pieces: readonly CutPiece[]
      readonly speed: number
      readonly semitones: number
    }

/**
 * A piece of a recording, played from one place in it to another: backwards
 * where that one comes before. The places of a loop are beats, as it is heard
 * in the section. Those of a recording with no beat are seconds of its file.
 */
export interface CutPiece {
  readonly beat: number
  /** The beats until it is let go. Left out where it lasts for as long as it does. */
  readonly beats?: number
  readonly velocity: number
  readonly from: number
  readonly to: number
}

/**
 * What a move changes: how loud a part, a group, a space or the `mix` is,
 * where a part stands between left and right, how hard it plays, or a control
 * of one of their devices. A part's first device is what plays it, and its
 * effects come after, those of its sound before its own.
 */
export type MoveTarget =
  | { readonly kind: 'level' | 'pan' | 'dynamics'; readonly of: string }
  | {
      readonly kind: 'control'
      readonly of: string
      readonly device: number
      readonly control: string
    }

/**
 * How something goes from one value to the next: evenly, slowly at first,
 * slowly at last, slowly at both, or not before the time of the next one.
 */
export const CURVES = ['straight', 'ease-in', 'ease-out', 'ease', 'steps'] as const
export type Curve = (typeof CURVES)[number]

/**
 * How an LFO goes between its two ends. `up` goes from the first to the other
 * and is at once back, and `down` the other way round. `random` is somewhere
 * else in each round and stays there, and `drift` glides from one such place
 * to the next.
 */
export const WAVES = ['sine', 'triangle', 'up', 'down', 'square', 'random', 'drift'] as const
export type Wave = (typeof WAVES)[number]

/** Values that something goes through, over a section or over the whole piece. */
export interface Way {
  readonly values: readonly number[]
  /** The beat each value stands on, from the start of what they go over. Left out, they are evenly spaced from start to end. */
  readonly beats?: readonly number[]
  /** How it goes from each of them to the next one. Left out: straight. */
  readonly curves?: readonly Curve[]
}

/** To and fro between two ends, round after round. */
export interface Lfo {
  readonly wave: Wave
  /** How long a round is: in beats, or in seconds whatever the tempo is. */
  readonly every: { readonly beats: number } | { readonly seconds: number }
  /** The end it goes to. The one it comes from is in the values of its move. */
  readonly to: Way
  /** Where in a round it begins, 0 to 1: 0 is at the first end, and a half at the other. */
  readonly phase: number
  /** The beats in which it grows from standing in the middle to its full width. */
  readonly fade: number
}

/**
 * A control that goes somewhere over a section, through its values. Those of
 * a level are dB from where the level of what it moves puts it: at 0 it is as
 * loud as it is with no move. Those of a pan are places, and those of a
 * control are what it is set to.
 */
export interface Move extends Way {
  readonly target: MoveTarget
  /** It goes to and fro between those values and the ones in here. */
  readonly lfo?: Lfo
}

export interface Section {
  readonly name: string
  readonly bars: number
  readonly beatsPerBar: number
  /** The note its meter counts a bar in: 8 for 6/8, and 4 for 3/4, whose bars are as long. Absent where no document has it, as for a recording. */
  readonly countedIn?: number
  /** Beats of a bar that stands before the first. */
  readonly pickup: number
  /** Beats per minute at its start and at its end. */
  readonly tempo: readonly [from: number, to: number]
  readonly key?: MusicKey
  readonly chords: readonly TimedChord[]
  /** What each part does, for those that do something. */
  readonly lines: ReadonlyMap<string, readonly Line[]>
  readonly moves: readonly Move[]
  /** How its parts use the sustain pedal in it, for those it says it of. Absent where it says it of none. */
  readonly pedals?: ReadonlyMap<string, Pedalling>
}

// --- The whole ----------------------------------------------------------------------

export interface PieceMix {
  /** What the whole is brought to, in LUFS. */
  readonly loudness: number
  /** What no peak goes over, in dBTP. */
  readonly peak: number
  readonly effects: readonly PatchDevice[]
  /**
   * How loud all of it comes to those effects, in LUFS, with its spaces and with
   * what moves its levels. Absent where nothing is said of it: then its parts come
   * to them at `INTO_EFFECTS` as their levels are written, and spaces and moves
   * make that more or less.
   */
  readonly into?: number
  /** Beats it takes to come in, and to go out. */
  readonly fadeIn: number
  readonly fadeOut: number
}

export interface Piece {
  readonly title: string
  readonly seed: number
  readonly key?: MusicKey
  readonly parts: readonly PiecePart[]
  readonly groups: readonly PieceGroup[]
  readonly spaces: readonly PieceSpace[]
  /** The sections in the order they are played, one as often as it comes. */
  readonly form: readonly Section[]
  /** What moves over the whole of it. A section that moves the same itself has its own word. */
  readonly moves: readonly Move[]
  readonly loop: boolean
  readonly mix: PieceMix
}
