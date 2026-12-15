// How a part is performed: when each of its notes is really struck, how long
// it is held and how hard, and how the beat of the whole piece gives and takes.
// What is written is made into notes first. They come through here before
// anything else is made of them, so phrases, bows and what rings on all follow
// the time that is given to a note here.
//
// Nothing is performed yet. A piece is played as it is written, with the feel
// of its parts, and `performing` in a document is passed over with a word.

import { type FieldReader } from '../../fields'
import { type MusicKey } from '../types'

/** How something is performed, as a document asks for it. */
export type Performing = Readonly<Record<string, unknown>>

/** A note as it is about to be struck. */
export interface StruckAt {
  /** When it is struck, in seconds from the start of the piece, with the feel of its part on it. */
  readonly atSec: number
  /** How long its key is held down. */
  readonly durSec: number
  readonly note: number
  /** How hard, 0 to 1, as its notes say it. What its section and its phrase make of that comes after. */
  readonly gain: number
  /** The beat of the piece it is written on. */
  readonly beat: number
}

/** A section at one of the places it has in the form. */
export interface SectionAt {
  readonly name: string
  /** How often it was played before this: 0 the first time. */
  readonly round: number
  /** The beat of the piece it begins on, and how many it has. */
  readonly beat: number
  readonly beats: number
  readonly beatsPerBar: number
  /** Beats per minute at its start and at its end, as they are written. */
  readonly bpm: readonly [from: number, to: number]
  readonly key?: MusicKey
  /** A loop plays in it, which keeps one tempo, so the beat is not bent here whatever is asked. */
  readonly steady: boolean
}

/** What is known of the piece while it is performed. */
export interface PieceAt {
  readonly seed: number
  readonly key?: MusicKey
  readonly loop: boolean
  /** In the order they are played. */
  readonly sections: readonly SectionAt[]
  /** The second a beat of the piece falls on, and the beat that is played at a second. */
  readonly secondsAt: (beat: number) => number
  readonly beatAt: (sec: number) => number
  readonly performing: Performing
}

/** Who plays. */
export interface PlayerAt {
  /** The name of the part. */
  readonly part: string
  readonly role: string
  /** The id of its sound. */
  readonly instrument: string
  /** Its keys are drums. */
  readonly drums: boolean
}

/**
 * The notes of one part as they are performed: as many as were given, each in
 * the place of its own and on the same beat. Its time, its length and how hard
 * it is struck may be others.
 */
export function performNotes<N extends StruckAt>(
  notes: readonly N[],
  _context: PieceAt & PlayerAt,
): readonly N[] {
  return notes
}

/**
 * How the beat gives and takes, for all parts at once: how many times as fast
 * as it is written it goes at beats of the piece, over 0 everywhere. It goes
 * evenly from each to the next, at once where two stand on one beat, and stays
 * what it is before the first and after the last. With none, the beat is as
 * it is written.
 */
export function bendTempo(
  _parts: readonly (PlayerAt & { readonly notes: readonly StruckAt[] })[],
  _context: PieceAt,
): readonly (readonly [beat: number, factor: number])[] {
  return []
}

/** Reads how a piece or a part is performed. `base` is how everything is that says nothing else. */
export function readPerforming(
  value: unknown,
  path: string,
  reader: FieldReader,
  base?: Performing,
): Performing | undefined {
  if (value !== undefined) {
    reader.mended(path, 'is passed over: everything is played as it is written, with its feel')
  }
  return base
}
