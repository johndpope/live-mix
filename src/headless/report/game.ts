// What a rehearsal of a game comes to, as a report has it: what was played, what
// was dropped and why, when the music changed and why then, and how loud each
// group was. Whoever wrote the bank has heard none of it, and from here knows
// all of it.

import { type JsonObject } from '../../core/json'
import { type Dropped, type GameBus } from '../../game/types'

/** Why the music changed when it did, or did not. */
export type MusicWhy =
  /** Nothing else played. */
  | 'free'
  /** What played before went on to the end of its phrase. */
  | 'phrase'
  /** What played before was left in the middle of a phrase that was too long to wait for. */
  | 'cut'
  /** It was given a time of its own, and what played before went in that. */
  | 'given'
  /** It played already. */
  | 'same'
  /** Something else was asked for before it came. */
  | 'replaced'
  /** It could not be had. */
  | 'missing'
  /** The rehearsal was over before it came. */
  | 'over'

/** A change of music that was asked for. */
export interface MusicReport {
  readonly askedSec: number
  /** The music that was asked for, or null for none. */
  readonly to: string | null
  /** When what played before it began to fade, and when it began itself. Null for what did not come about. */
  readonly endedSec: number | null
  readonly beganSec: number | null
  readonly why: MusicWhy
}

/** A layer, for as long as it was in. */
export interface LayerReport {
  readonly music: string
  readonly layer: string
  readonly fromSec: number
  readonly toSec: number
  /** How long it took to come in. Absent where it was there at once. */
  readonly swellSec?: number
}

/** A piece of music for as long as the same layers of it were in. */
export interface PassageReport {
  readonly music: string
  /** The layers that were in, beside what always plays. */
  readonly layers: readonly string[]
  /** How long the shortest and the longest of its sections last. Null where it has none. */
  readonly sectionSec: readonly [number, number] | null
  /**
   * After how long all of it comes again: its sections one after the other, each as often as
   * it is in the form. A row of them that the form says over and over counts once. Null where
   * it has none, and absent in a report from before it was told.
   */
  readonly roundSec?: number | null
  /** How long it was heard like that, all in all. */
  readonly seconds: number
  /** How loud it was then with no line and no sting over it, in LUFS. Null where that was too short to tell. */
  readonly loudness: number | null
}

/**
 * Sections of the music in which little or nothing is left with the layers that a dial has
 * in, though other layers go on there: they go round whatever the dials say.
 */
export interface GapReport {
  readonly music: string
  /** Where the dials stand that its layers go by. */
  readonly dials: Readonly<Record<string, number>>
  /** The layers that are in then. */
  readonly layers: readonly string[]
  /** The section that is loudest with them, and an empty name where none of them is in. */
  readonly loudest: string
  readonly sections: readonly GapSection[]
  /**
   * The dial that stands between the ranges of its layers, and from where to where none of
   * them is in. All of the music is silent there, and no section is named.
   */
  readonly unmet?: { readonly dial: string; readonly from: number; readonly to: number }
  /** How long one round of the music is, in seconds. */
  readonly roundSec: number
  /** When it was heard first. Absent for one that no script brought about. */
  readonly atSec?: number
}

/** One of those sections. */
export interface GapSection {
  readonly name: string
  /** How far it lies under the loudest one, in dB. Null where it is silent. */
  readonly underDb: number | null
  /** How long it is heard in each round, in seconds. */
  readonly seconds: number
  /** The layers that are heard in it, and an empty name for what is always there. */
  readonly heard: readonly string[]
  /** The parts that are in then and have no notes in it. */
  readonly rest: readonly string[]
}

/** A sound, a sting or a line, and what became of it each time it was asked for. */
export interface CueReport {
  readonly name: string
  readonly kind: 'sound' | 'sting' | 'line'
  readonly played: number
  readonly dropped: Readonly<Partial<Record<Dropped, number>>>
  /** When it played, of a sound that an ambience calls by itself: nobody wrote those times. */
  readonly atSec?: readonly number[]
}

/** The groups that can cover a line. What the rooms give back is with the effects that stand in them. */
export type Under = Exclude<GameBus, 'voice'>

/** A line, once for each time it was said and something was heard of it. */
export interface LineReport {
  readonly name: string
  readonly askedSec: number
  readonly fromSec: number
  readonly toSec: number
  /** How far everything else lay under it, in dB, and each group by itself. Null where nothing else was heard. */
  readonly underDb: number | null
  readonly under: Readonly<Partial<Record<Under, number>>>
  /** The sounds that were played or held then, and the stings, by their names. */
  readonly effects: readonly string[]
  readonly stings: readonly string[]
}

/**
 * The groups that came near to the strongest of them at a time, that one first, and what was
 * heard in each by its names in the bank: what began last comes first.
 */
export type Loud = readonly {
  readonly group: GameBus | 'rooms'
  readonly names: readonly string[]
}[]

/** A moment in which the end of a game held its peaks down. */
export interface HeldMoment {
  readonly sec: number
  /** How far its highest peak came over the ceiling, which is how far it was held down, in dB. */
  readonly db: number
  /** By how high the peaks of each group were. */
  readonly loud: Loud
}

/** One of the loudest moments, which are 400 ms long: a meter calls that momentary. */
export interface LoudMoment {
  /** When it begins. */
  readonly sec: number
  readonly lufs: number
  /** By how loud each group was. */
  readonly loud: Loud
}

/** A bed of an ambience, or a sound that was held, for as long as it went round. */
export interface RoundReport {
  readonly name: string
  /** The ambience that it is a bed of. Absent for a sound that was held. */
  readonly ambience?: string
  /** Which of its variations it was, from 1. Absent where there is only one. */
  readonly variation?: number
  readonly fromSec: number
  readonly toSec: number
  /** How long its file is, which is one round. */
  readonly roundSec: number
  /** When the first round began that was heard from the start of its file: one that is held begins somewhere inside. */
  readonly startSec: number
}

/**
 * What the end of a game held down. It has a ceiling there and no gain, so what
 * comes to it lower goes through as it is.
 */
export interface HeldDown {
  /** No peak comes out over this, in dBTP. */
  readonly ceiling: number
  /** For how long there were peaks over it, all in all. */
  readonly seconds: number
  /** The strongest moments, the strongest first. None where nothing was held down. */
  readonly moments: readonly HeldMoment[]
}

/** Something to put right that is in none of the figures of a sound, with the change that does it. */
export interface ToMend {
  /** Where it is, and what is wrong there. */
  readonly said: string
  /** What is sent to put it right. Absent where it takes somebody who knows what the piece is to say. */
  readonly change?: JsonObject
  /** The piece that it is of, by the name it has in the bank and by its own. Absent where what is to be changed stands in the bank. */
  readonly piece?: { readonly of: string; readonly name: string }
  /** The tool that takes the change, where it is neither to a piece nor to a bank. */
  readonly tool?: string
  readonly how?: string
}

/** What a game did in a rehearsal. Every time in it is one of the script, in seconds from its start. */
export interface GameReport {
  /** From when to when it is told of, where that is a stretch and not all of the script. Its sound begins there. */
  readonly stretch?: readonly [from: number, to: number]
  readonly music: readonly MusicReport[]
  readonly layers: readonly LayerReport[]
  /** The layers of the music that played which never came in, by their places in the bank. */
  readonly neverIn: readonly string[]
  /** How loud the music that played was, by the layers that were in. */
  readonly passages: readonly PassageReport[]
  /** Where it all but stopped, the worst first. Absent where it did not. */
  readonly gaps?: readonly GapReport[]
  /** What there is to put right in the music of its bank, the heaviest first. Absent where there is nothing. */
  readonly toMend?: readonly ToMend[]
  /** All that can have been asked for, in the order of the bank. */
  readonly sounds: readonly CueReport[]
  readonly lines: readonly LineReport[]
  /** How loud each group is while it is heard, in LUFS, and what the rooms give back of all of them. */
  readonly groups: Readonly<Record<GameBus | 'rooms', number | null>>
  /** Absent in a report from before this was measured. */
  readonly heldDown?: HeldDown
  /** The loudest first, no two of them within two seconds. Absent in a report from before this was kept. */
  readonly loudest?: readonly LoudMoment[]
  /** What went round. Absent in a report from before this was kept. */
  readonly rounds?: readonly RoundReport[]
  /** What could not be had, in sentences. */
  readonly missing: readonly string[]
  /** What was asked for and is silent from its start to its end, by its places in the bank. */
  readonly silent: readonly string[]
  /** What of the bank nobody asked for, by its places in it. */
  readonly unasked: readonly string[]
}
