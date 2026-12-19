// The figures by which a sound is held against recordings: what is kept of a
// recording, what lies past all of them and which way, and how far past so many of
// them is near enough.

import { type Report } from './types'

/**
 * What is kept of one recording: what it measures, and nothing that says which
 * one it is. A figure it does not have is null.
 */
export interface ProfileTrack {
  readonly loudness: number | null
  readonly range: number | null
  readonly width: number | null
  /** How far its peak lies over its loudness, in dB. The less that is, the denser it is. */
  readonly overLoudness: number | null
  /** Its bands beside an even mix that is as loud, as `WholeReport.balance` has them. */
  readonly balance: readonly (number | null)[]
  readonly seconds: number
}

/** Recordings of one kind of music, under what a person calls it. */
export interface Profile {
  readonly title: string
  readonly tracks: readonly ProfileTrack[]
}

/** A figure that lies past all of the recordings. */
export interface Past {
  readonly figure: string
  /**
   * How far it lies over the highest of them, or under the lowest, in dB or LU.
   * Null where all of them have some of it and this one has none.
   */
  readonly by: number | null
}

/** What a report is read beside, and where it lies beside that. */
export interface ProfileReport {
  /** What a person calls the recordings. */
  readonly title: string
  /** How many it is read beside. */
  readonly of: number
  /** How many they are with this one, where it is one of them itself. It is read beside the others then. */
  readonly oneOf?: number
  /** Whether it is a stretch of a sound, and they are whole. Its range is not held against theirs then, and nothing is asked for it. */
  readonly isStretch?: boolean
  /** How far each of `BALANCE_BANDS` lies over or under their middle, in dB. */
  readonly balance: readonly (number | null)[]
  /** What lies past all of them by more than the room there is beside them, the furthest first. */
  readonly outside: readonly Past[]
  /** What lies past all of them by no more than that, which is near enough, the furthest first. */
  readonly near: readonly Past[]
  /**
   * How far its highs still are from the end of theirs that they go towards as its
   * upper mids are brought back, in dB. Set only where the upper mids lie outside
   * and the highs do not, nor are past that end.
   */
  readonly highsInside?: number
  /** The figures that it has and none of them has, which are held against nothing. Absent where there is none. */
  readonly alone?: readonly string[]
  /** The figures that they have and nobody knows of it, as the loudness of a sound too short for one. Absent where there is none. */
  readonly unknown?: readonly string[]
  /**
   * How much less dense it comes to its last limiter than it has to be, in dB,
   * and how much of that the limiter can take. It has to be as dense as it is
   * now where that is near enough to them, and else as dense as the least dense
   * of them. Set only where it is more than the limiter can take, and by half a
   * dB at least where it is near enough.
   */
  readonly tooHigh?: { readonly by: number; readonly limiter: number }
  /** Whether a text of it names each figure that lies outside, however much room the others leave it. */
  readonly isToldWhole?: boolean
  /** What is wrong with it and what is worth a look beside an even mix, where some of that is told otherwise beside these. */
  readonly besideEvenMix?: Pick<Report, 'problems' | 'remarks'>
}

/** Something that is held against the recordings. */
export interface Figure {
  readonly name: string
  /** How far it may lie from one recording alone, in dB or LU. */
  readonly room: number
  readonly of: (track: ProfileTrack) => number | null
  /** Whether null says that there is none of it, and not that nobody knows. */
  readonly canLack?: boolean
}

export const LOUDNESS = 'loudness'
export const RANGE = 'range'
export const SIDES = 'sides'
export const SUB = 'sub'
export const BASS = 'bass'
export const LOW_MIDS = 'low mids'
export const UPPER_MIDS = 'upper mids'
export const HIGHS = 'highs'
export const AIR = 'air'
/** How dense it is: the less, the denser. */
export const OVER_LOUDNESS = 'peaks over loudness'
export const PEAKS: Figure = {
  ...{ name: OVER_LOUDNESS, room: 3 },
  of: ({ overLoudness }) => overLoudness,
}
/** How far a band may lie from one recording alone, in dB. */
export const BAND_ROOM = 6

/** How far past so many recordings is near enough: the whole room around one of them, and less with each more. */
export const roomBeside = (room: number, recordings: number): number =>
  (room * 2) / (recordings + 1)

/** How far a figure lies outside: 0 where it does not, and null where there is none of what they all have. */
export function byOf({ outside }: Pick<ProfileReport, 'outside'>, name: string): number | null {
  const past = outside.find(({ figure }) => figure === name)
  return past ? past.by : 0
}

/** Which way a figure lies outside: 1 over the recordings, -1 under them, where a piece may have none of it, and 0 where it does not. */
export const wayOf = (profile: Pick<ProfileReport, 'outside'>, name: string): number =>
  Math.sign(byOf(profile, name) ?? -1)

/** Whether a piece is louder than each of the recordings, though it may be near enough. */
export const isLouder = ({ outside, near, alone = [] }: ProfileReport): boolean =>
  alone.includes(LOUDNESS) ||
  [...outside, ...near].some(({ figure, by }) => figure === LOUDNESS && (by ?? 0) > 0)
