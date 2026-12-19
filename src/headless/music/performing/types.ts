// How a part is performed, beside what its notes say. Written notes are exact:
// every note on its beat, every chord struck at one instant, every note as long
// as it is written. No player does any of that, and a listener hears the
// difference at once. What is here is what was measured of players, so each
// number means something that was counted and not a taste.

import { type MusicKey } from '../types'

/** The hands these notes are played by: each moves time and touch its own way. */
export type HandName = 'piano' | 'keys' | 'strings' | 'winds' | 'guitar' | 'plucked' | 'drums'

/** The hands, in the order a model is offered them. */
export const HANDS: readonly HandName[] = [
  ...(['piano', 'keys', 'strings', 'winds', 'guitar', 'plucked', 'drums'] as const),
]

/**
 * How a part is performed. Every number is a share of what was measured of a
 * player: 1 is as far as a player goes, 0 leaves that one thing exact. A hand
 * says what each is where the document leaves it out.
 */
export interface Performing {
  /**
   * Whose hand it is, where a document says so. Left out, it is the hand the
   * part's own sound is played by, and the shares below are multiplied by what
   * that hand does.
   */
  readonly hand?: HandName
  /**
   * Whether one player plays it, with one voice, where a document says so. Left out,
   * a recording is told by what it is called.
   */
  readonly solo?: boolean
  /** How much of all of it at once: each share below is multiplied by this. */
  readonly amount: number
  /** How far the note that carries the line lies ahead of what is struck with it. */
  readonly lead: number
  /** How far the notes of one chord lie apart. */
  readonly spread: number
  /** How far the line that carries it stands over what is under it, in loudness. */
  readonly voice: number
  /** How far a phrase bends in time: forward into its fullest note, back at its end. */
  readonly bend: number
  /** How far the piece slows at its very end. */
  readonly close: number
  /** How far a note is held over the next, or let go before it. */
  readonly length: number
  /** How much harder its line is struck as it goes up. */
  readonly contour: number
  /** How much louder a note is for how much harder it is struck, whatever its instrument makes of that by itself. */
  readonly depth: number
}

/** A note as it is about to be struck. */
export interface StruckAt {
  /** When it is struck, in seconds from the start of the piece, with the feel of its part on it. */
  readonly atSec: number
  /** How long its key is held down. */
  readonly durSec: number
  /** How long it is written to be held, where it goes on for longer: over into the next chord. */
  readonly writtenSec?: number
  readonly note: number
  /** How hard, 0 to 1, with the feel of its part on it. What its section makes of that comes after. */
  readonly gain: number
  /** How hard its document says, where that is another: before the feel of the part strays from it. */
  readonly said?: number
  /** The beat of the piece it is written on. */
  readonly beat: number
  /** How many beats it was given there. Left out, they are counted from how long it is held. */
  readonly beats?: number
  /** How many beats it is held, where its document has that be more or less than it was given. */
  readonly held?: number
  /** It leads into the section after the one that its beat lies in. */
  readonly pickup?: boolean
}

/** How many beats a note was given: what it says, or what its length comes to. */
export const beatsOf = (note: StruckAt, beatAt: PieceAt['beatAt']): number =>
  note.beats ?? beatAt(note.atSec + note.durSec) - beatAt(note.atSec)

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
}

/** Who plays. */
export interface PlayerAt {
  /** The name of the part. */
  readonly part: string
  readonly role: string
  /** What its sound is called. */
  readonly instrument: string
  /** Its keys are drums. */
  readonly drums: boolean
  /** How it is performed. Left out, it is struck to the instant that is written, as a machine does it. */
  readonly performing?: Performing
  /** Whose hand plays its sound, where the document names none. */
  readonly hand?: HandName
  /**
   * How far its phrases grow and fall, 0 to 1, where that is in how hard its
   * notes are struck. Left out for a sound that grows while a note is held: its
   * phrases are in that.
   */
  readonly shape?: number
  /**
   * Whether a foot holds what its hand lets go, all the way from one second to
   * another. Where it does, it lets a note go as early as the measuring of
   * players found, since the string rings on by itself.
   */
  readonly pedals?: (fromSec: number, untilSec: number) => boolean
  /**
   * How long its instrument takes for one chord, in seconds. A key that comes
   * after that is no part of it, and may not be struck at all. Left out where
   * none comes too late.
   */
  readonly chordSec?: number
  /**
   * Its instrument takes a key that is still held together with the next one:
   * it slides from the one to the other, or it strikes both.
   */
  readonly joins?: boolean
}
