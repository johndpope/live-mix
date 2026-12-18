// What was read in a file, carried to where the file is played. A piece of it
// can begin in the middle of a note, run at another speed, be moved in pitch,
// go backwards and go round, and every tone of it is then heard at another
// time, for another length and at another height. Everything here is in
// seconds, of the file on the one side and of the sound it is played in on
// the other.

import { type ChordHeard, type DrumHeard } from '../../library/playing'
import { type NoteRead, type PlayingRead } from './chord-tones'

/** A stretch of a file, and how it is played. */
export interface Carry {
  /** When it is played, and until when it is heard. */
  readonly atSec: number
  readonly durSec: number
  /** The second of the file it begins on. In one that goes round it can be past the end, and is then in a later round. */
  readonly fromSec: number
  /** How many seconds one second of the file takes. */
  readonly slower: number
  readonly back?: boolean
  /** How many seconds of the file go round: what comes after them is not heard. Absent for one that is over at its end. */
  readonly roundSec?: number
  /** How far it is moved in pitch. */
  readonly semitones: number
  /** How hard it is played, 0 to 1. */
  readonly gain: number
}

/** Something of the file where it is heard. */
interface Carried {
  readonly atSec: number
  readonly durSec: number
  /** Where in the file it is: the first second of it that is heard. */
  readonly fileSec: number
  readonly strength: number
  readonly sure: number
}

/** A chord has its name in the file, and so has a note that only the chord tells. How far it is moved is in what carried it. */
export type CarriedNote = Carried & Pick<NoteRead, 'note' | 'symbol'>
export type CarriedChord = Carried & Pick<ChordHeard, 'symbol'>
export type CarriedStroke = Carried & { readonly drum: DrumHeard }

/**
 * A stroke this near before a cut is the one that the cut was meant for, in
 * seconds of the file: the render plays all of it (`piece/cuts.ts`).
 */
const NEAR_SEC = 0.025
/** What a cut leaves of a note and is no longer than this is no note any more. */
const LEAST_SEC = 0.06
/** The same for a chord, whose edges are told less exactly. */
const LEAST_OF_CHORD_SEC = 0.1
/** Where so little is missing nothing was cut: that is rounding. */
const HAIR_SEC = 0.001
/** What is 40 dB softer was played with a tenth of the strength, as instruments are asked to have it. */
const TENTH_DB = 40

const strengthOf = (gain: number, levelDb: number): number =>
  Math.min(1, gain * 10 ** (levelDb / TENTH_DB))

const inOrder = <Heard extends Carried>(all: Heard[]): Heard[] =>
  all.sort((a, b) => a.atSec - b.atSec)

/** Everything a file plays, where a stretch of it is played, in the order it is heard. */
export function carried(
  { notes, chords, strokes }: PlayingRead,
  carry: Carry,
): {
  readonly notes: CarriedNote[]
  readonly chords: CarriedChord[]
  readonly strokes: CarriedStroke[]
} {
  const { semitones, gain } = carry
  return {
    notes: inOrder(
      notes.flatMap(({ note, symbol, sure, levelDb, ...span }) =>
        heardOf(span, carry, LEAST_SEC).map((heard) => ({
          ...{ ...heard, note: note + semitones, sure, strength: strengthOf(gain, levelDb) },
          ...(symbol && { symbol }),
        })),
      ),
    ),
    chords: inOrder(
      chords.flatMap(({ symbol, sure, ...span }) =>
        heardOf(span, carry, LEAST_OF_CHORD_SEC).map((heard) => ({
          ...{ ...heard, symbol, sure, strength: gain },
        })),
      ),
    ),
    strokes: inOrder(
      strokes.flatMap(({ drums, drumsDb, sure, ...span }) =>
        heardOf(span, carry).flatMap((heard) =>
          drums.map((drum, i) => ({
            ...{ ...heard, drum, sure, strength: strengthOf(gain, drumsDb[i]) },
          })),
        ),
      ),
    ),
  }
}

/** Something of a file that begins and ends. */
interface Span {
  readonly atSec: number
  readonly endSec: number
}

/**
 * Where something of the file is heard, once in every round of it. Of what is
 * cut, no less than `least` seconds count. Without that it is a stroke, which
 * is heard where it is struck and nowhere after.
 */
export function heardOf(
  { atSec: from, endSec: to }: Span,
  { atSec, durSec, fromSec, slower, back = false, roundSec }: Carry,
  least?: number,
): Pick<Carried, 'atSec' | 'durSec' | 'fileSec'>[] {
  const lasts = durSec / slower
  const low = back ? fromSec - lasts : fromSec
  const high = low + lasts
  const inside = Math.min(NEAR_SEC, lasts / 2)
  const heard: Pick<Carried, 'atSec' | 'durSec' | 'fileSec'>[] = []
  if (roundSec !== undefined && from >= roundSec) return heard
  const first = roundSec === undefined ? 0 : Math.floor(low / roundSec)
  const last = roundSec === undefined ? 0 : Math.floor(high / roundSec)
  for (let round = first; round <= last; round += 1) {
    const before = round * (roundSec ?? 0)
    const [starts, ends] = [from + before, Math.min(to, roundSec ?? Infinity) + before]
    // What is struck a moment before the end is the start of whatever comes there.
    if (starts >= high - (back ? 0 : inside)) continue
    const isStruck = starts >= low - NEAR_SEC
    if (!isStruck && least === undefined) continue
    const begins = isStruck && !back ? starts : Math.max(starts, low)
    const stops = Math.min(ends, high)
    const isCut = begins - starts > HAIR_SEC || ends - stops > HAIR_SEC
    const at = Math.max(0, atSec + (back ? high - stops : begins - low) * slower)
    const until = atSec + (back ? high - begins : stops - low) * slower
    if (until <= at || (isCut && until - at < (least ?? 0))) continue
    heard.push({ atSec: at, durSec: until - at, fileSec: begins - before })
  }
  return heard
}
