// What a rehearsal of a game comes to, as a report has it: what was played, what
// was dropped and why, when the music changed and why then, and how loud each
// group was. Whoever wrote the bank has heard none of it, and from here knows
// all of it.

import { type Dropped, type GameBus } from '../../game/types'

/** Why the music changed when it did, or did not. */
export type MusicWhy =
  /** Nothing else played. */
  | 'free'
  /** What played before went on to the end of its phrase. */
  | 'phrase'
  /** What played before was left in the middle of a phrase that was too long to wait for. */
  | 'cut'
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
}

/** A piece of music for as long as the same layers of it were in. */
export interface PassageReport {
  readonly music: string
  /** The layers that were in, beside what always plays. */
  readonly layers: readonly string[]
  /** How long the shortest and the longest of its sections last. Null where it has none. */
  readonly sectionSec: readonly [number, number] | null
  /** How long it was heard like that, all in all. */
  readonly seconds: number
  /** How loud it was then with no line and no sting over it, in LUFS. Null where that was too short to tell. */
  readonly loudness: number | null
}

/** A sound, a sting or a line, and what became of it each time it was asked for. */
export interface CueReport {
  readonly name: string
  readonly kind: 'sound' | 'sting' | 'line'
  readonly played: number
  readonly dropped: Readonly<Partial<Record<Dropped, number>>>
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

/** What a game did in a rehearsal. */
export interface GameReport {
  readonly music: readonly MusicReport[]
  readonly layers: readonly LayerReport[]
  /** The layers of the music that played which never came in, by their places in the bank. */
  readonly neverIn: readonly string[]
  /** How loud the music that played was, by the layers that were in. */
  readonly passages: readonly PassageReport[]
  /** All that can have been asked for, in the order of the bank. */
  readonly sounds: readonly CueReport[]
  readonly lines: readonly LineReport[]
  /** How loud each group is while it is heard, in LUFS, and what the rooms give back of all of them. */
  readonly groups: Readonly<Record<GameBus | 'rooms', number | null>>
  /** What could not be had, in sentences. */
  readonly missing: readonly string[]
  /** What was asked for and is silent from its start to its end, by its places in the bank. */
  readonly silent: readonly string[]
  /** What of the bank nobody asked for, by its places in it. */
  readonly unasked: readonly string[]
}
