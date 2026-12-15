// How a part is performed, beside what its notes say. Written notes are exact:
// every note on its beat, every chord struck at one instant, every note as long
// as it is written. No player does any of that, and a listener hears the
// difference at once. What is here is what was measured of players, so each
// number means something that was counted and not a taste.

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
  /** Whose hand it is. */
  readonly hand: HandName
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
  /** How far a note high in the keyboard is struck over a low one. */
  readonly contour: number
}

/** What `performing` is where a document says nothing at all. */
export const NOT_PERFORMED: Performing = {
  ...{ hand: 'keys', amount: 0, lead: 0, spread: 0, voice: 0 },
  ...{ bend: 0, close: 0, length: 0, contour: 0 },
}

/** A note as it is performed. The beat it is written on never changes. */
export interface PerformedNote {
  readonly atSec: number
  readonly durSec: number
  readonly note: number
  readonly gain: number
  readonly beat: number
}

/** A section as the performing reads it: where it lies and how it is counted. */
export interface PerformedSection {
  readonly name: string
  /** How often it was played before this one: 0 the first time. */
  readonly round: number
  /** The beat of the piece it begins on, and how many it has. */
  readonly beat: number
  readonly beats: number
  readonly beatsPerBar: number
  /** Beats per minute where it begins and where it ends. */
  readonly bpm: readonly [number, number]
}

/** What a part is performed against: itself, the piece's clock, and the piece's form. */
export interface PerformingContext {
  /** The part's name, for the draws that are its own. */
  readonly part: string
  /** What it is in the mix: `lead`, `chords`, `bass` and the rest. */
  readonly role: string
  /** The id of the sound it plays. */
  readonly instrument: string
  /** It is a kit: its notes are drums and not pitches. */
  readonly drums: boolean
  readonly seed: number
  readonly sections: readonly PerformedSection[]
  readonly secondsAt: (beat: number) => number
  readonly beatAt: (sec: number) => number
  readonly performing: Performing
}
