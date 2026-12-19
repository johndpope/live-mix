// A reed, a horn, a singer and one bow sound one note at a time. Recordings of
// them do not by themselves: each rings on for as long as its instrument takes
// to let go, and a hand holds it a little into the next. So a note ends where the
// next one takes over from it, as one drum of a kit ends another. What is written
// together is left as it is, and so is a note that is written to be held under
// those that follow it. The engine's computed instruments are left alone too: how
// many notes one of those sounds at once is its own.

import { type BeatNote, endOf, momentOf, strokeOf } from '../music'
import { handed } from '../music/performing'
import { type Piece, type PiecePart } from './format'
import { coursesOf } from './lanes'
import { type PlayedNote, type PlayedPart } from './perform'
import { powerOf } from './range'
import { bowsOf, onEachBeat, SHORTEST_SEC, UNDER } from './slurs'
import { STOCK_DEVICES } from './sounds'
import { movesRelease, releaseIn } from './stopping'
import { playerOf, type StruckIn, writtenBy } from './strikes'
import { type Timeline } from './timeline'

/**
 * How many seconds a note takes to be 60 dB down once another takes over from it. A recording
 * of a wind or a bow needs a moment to come up: with less than this the sound dips further
 * between the two, and with a quarter of a second both are heard for up to 80 ms.
 */
const GOES_SEC = 0.15
/** Of those seconds, how many it takes to be 12 dB down. From there on it is hidden by the next. */
const HIDDEN_AFTER = 1 / 5
/**
 * A recording that takes longer than this to be at its full level comes up slowly. What goes as
 * soon as that before one leaves a hole of 6 to 10 dB, so it takes longer: with less time the hole
 * is deeper than where the note is held on into the next, and with more both are heard for longer.
 */
const SLOW_SEC = 0.24
const GOES_UNDER_SLOW_SEC = 0.7
/** A note that is let go no more than so many seconds before the next is held until that. */
const JUST_SEC = 0.03
/** Two beats no further apart than this are one. */
const NEAR = 1e-6

/**
 * Whether whoever plays a part sounds one note at a time, and what it plays was recorded.
 * A kit never does, and where a foot has notes ring on they are left to that.
 */
export function hasOneVoice({ part, pedal }: Pick<PlayedPart, 'part' | 'pedal'>): boolean {
  const { sound, performing } = part
  const isRecorded = sound.plays.kind === 'recording' || sound.plays.zones !== undefined
  if (!isRecorded || sound.drums || pedal) return false
  const hand = handed(playerOf(part))?.hand
  const isOne = performing?.solo ?? (sound.players && sound.players === 'one')
  return hand === 'winds' ? isOne !== false : hand === 'strings' && isOne === true
}

/**
 * What each part plays, with one note at a time where its player has one voice.
 * All of it comes again after `lapSec`, where it is played round and round.
 */
export function oneAtATime(
  parts: readonly PlayedPart[],
  piece: Piece,
  timeline: Timeline,
  lapSec = timeline.loop ? timeline.seconds : undefined,
): PlayedPart[] {
  if (!parts.some(hasOneVoice)) return [...parts]
  const courses = coursesOf(piece, timeline, STOCK_DEVICES)
  return parts.map((played) => {
    if (!hasOneVoice(played)) return played
    const { part, notes } = played
    const yields = yieldsIn(writtenBy(piece, part, timeline))
    const lap = lapSec === undefined ? undefined : { beat: timeline.beats, atSec: lapSec }
    const taken = takenOver(notes, yields, lap)
    // Where the piece says how long they ring on, they do.
    const isSaid = part.ringsAsSaid ?? movesRelease(part.name, courses)
    const goes = isSaid ? undefined : goesIn(taken, part, releaseIn(part, courses, timeline))
    return { ...played, notes: taken.map(({ note }, i) => ({ ...note, ...goes?.[i] })) }
  })
}

/** A beat of the piece, and when what is struck on it is. */
interface Moment {
  readonly beat: number
  readonly atSec: number
}

/** From which beat of the piece on another stroke ends a note of it. Never, for one that nothing ends. */
type Yields = (note: PlayedNote) => number

/**
 * What is written of that. In one line a note that is held for much longer than it takes for the
 * next to come is meant to go on under that. Beside another line each is held for all of its
 * time, whatever that other one begins meanwhile. A chord is one stroke, and so is a strum.
 */
function yieldsIn(all: readonly StruckIn[]): Yields {
  const nameOf = ({ beat, note }: PlayedNote): string => `${momentOf(beat)} ${note}`
  const yields = new Map<string, number>()
  for (const { lines, strikes } of all) {
    const bows = bowsOf(lines)
    const own = new Map<BeatNote, number>()
    for (const [note, ...others] of bows.flatMap((bow) => onEachBeat(bow, strokeOf))) {
      if (others.length > 0) continue
      own.set(note, bows.length > 1 ? endOf(note) : strokeOf(note) + note.beats / UNDER)
    }
    for (const { note, of } of strikes) {
      yields.set(nameOf(note), note.beat - of.beat + (own.get(of) ?? Infinity))
    }
  }
  return (note) => yields.get(nameOf(note)) ?? Infinity
}

/** What is struck on one beat. */
interface Stroke extends Moment {
  /** Which of the notes of its part it is. */
  readonly its: readonly number[]
}

/** A note, and the stroke that it is over with, where there is one. */
interface Taken {
  readonly note: PlayedNote
  readonly next?: Stroke
}

/** Notes of which each that stands alone ends where the next is struck. */
function takenOver(
  notes: readonly PlayedNote[],
  yields: Yields,
  lap: Moment = { beat: Infinity, atSec: Infinity },
): Taken[] {
  const strokes = onEachBeat(
    notes.flatMap(({ beat, atSec, cut }, i) => (cut ? [] : [{ beat, atSec, i }])),
    ({ beat }) => beat,
  ).map((its): Stroke => ({
    ...{ its: its.map(({ i }) => i), beat: its[0].beat },
    atSec: its.reduce((least, { atSec }) => Math.min(least, atSec), Infinity),
  }))
  /** What comes after each note that stands alone and ends it. */
  const next = new Map<number, Stroke>()
  strokes.forEach(({ its: [i, ...others] }, n) => {
    const [first] = strokes
    const after = strokes[n + 1] ?? {
      ...{ its: first.its, beat: first.beat + lap.beat },
      atSec: first.atSec + lap.atSec,
    }
    if (others.length === 0 && after.beat > yields(notes[i]) - NEAR) next.set(i, after)
  })
  return notes.map((note, i) => {
    const then = next.get(i)
    if (!then) return { note }
    const durSec = Math.max(SHORTEST_SEC, Math.min(note.durSec, then.atSec - note.atSec))
    return { note: { ...note, durSec }, next: then }
  })
}

/**
 * How long each of them takes to go, where that is not as long as its instrument has it:
 * `letsGoIn` says how long one takes there that is let go at a second. Only before a recording that
 * comes up slowly is it ever longer. One whose instrument has others end it goes as that says.
 */
function goesIn(
  taken: readonly Taken[],
  { sound: { plays }, rangeDb }: PiecePart,
  letsGoIn: (sec: number) => number,
): Pick<PlayedNote, 'fadeSec'>[] {
  const struck = taken.map(({ note: { note, gain, durSec, slurred, goesOn } }) => ({
    ...{ note, gain, slurred, goesOn },
    seconds: durSec,
  }))
  const climbs = plays.kind === 'instrument' ? plays.climbs?.(struck, powerOf(rangeDb)) : undefined
  return taken.map(({ note: { atSec, durSec, fadeSec }, next }) => {
    if (!next || fadeSec !== undefined) return {}
    const restSec = Math.max(0, next.atSec - atSec - durSec)
    // Of a chord what comes up first is heard.
    if (climbs && next.its.every((i) => climbs[i] > SLOW_SEC)) {
      return restSec < JUST_SEC ? { fadeSec: GOES_UNDER_SLOW_SEC } : {}
    }
    // One that is let go before the next has longer for it. It is hidden when one is that ends there.
    const hasSec = restSec / HIDDEN_AFTER + GOES_SEC
    return letsGoIn(atSec + durSec) <= hasSec ? {} : { fadeSec: hasSec }
  })
}
