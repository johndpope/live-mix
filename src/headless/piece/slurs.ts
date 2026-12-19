// Which notes of a bow or a breath are slurred. A player does not begin anew on
// each note of a line. The bow goes on over several of them, and nothing is
// heard between two but the change of the note. A document says so as it is
// said to a keyboard: a note that is held a little into the next is tied to it.

import { type Arc, type BeatNote, endOf, momentOf, strokeOf, weightOf } from '../music'
import { type PlayedNote } from './perform'

/** The shortest a note can be, in seconds. */
export const SHORTEST_SEC = 0.001
/** How long a bow or a breath lasts, in seconds. After that the next note on a beat is a new one. */
const LASTS = 6
/** A note that is held for more than this many times its own place goes on under what comes after it, and is not tied to it. */
export const UNDER = 1.5
const NEAR = 1e-6

/**
 * The notes that go on from others, each with those it goes on from. Every
 * line has a bow of its own. The first note of a phrase does not go on from
 * another, nor does one that is the same note again.
 */
export function slursOf(
  lines: readonly (readonly BeatNote[])[],
  arcs: readonly Arc[],
  beatsPerBar: number,
  secondsAt: (beat: number) => number,
): Map<BeatNote, readonly BeatNote[]> {
  const slurs = new Map<BeatNote, readonly BeatNote[]>()
  for (const bow of bowsOf(lines)) {
    /** What still sounds, what of it was struck last, when the bow was set down, and how many phrases have begun. */
    let sounding: BeatNote[] = []
    let last: BeatNote[] = []
    let since = -Infinity
    let phrases = 0
    for (const struck of onEachBeat(bow, strokeOf)) {
      const { beat } = struck[0]
      sounding = sounding.filter((note) => note.beat + note.beats > beat + NEAR)
      // What was struck before the last of them goes on under what comes after it.
      const from = sounding.filter(
        (note) => last.includes(note) && note.beats <= UNDER * (beat - strokeOf(note)) + NEAR,
      )
      const begun = arcs.filter((arc) => arc.from <= beat).length
      const spent = weightOf(beat, beatsPerBar) >= 0 && secondsAt(beat) - since > LASTS - NEAR
      const goOn =
        begun > phrases || spent || from.length === 0
          ? []
          : struck.filter(({ note }) => !sounding.some((other) => other.note === note))
      for (const note of goOn) slurs.set(note, from)
      if (goOn.length === 0) since = secondsAt(beat)
      phrases = begun
      last = struck
      sounding = [...sounding, ...struck]
    }
  }
  return slurs
}

/** The notes of each bow: those of a line, and of one after another where each begins when the one before has ended. */
export function bowsOf(lines: readonly (readonly BeatNote[])[]): BeatNote[][] {
  const beginOf = (line: readonly BeatNote[]): number =>
    line.reduce((first, { beat }) => Math.min(first, beat), Infinity)
  const bows: BeatNote[][] = []
  for (const line of [...lines].sort((a, b) => beginOf(a) - beginOf(b))) {
    const begins = beginOf(line)
    const free = bows.findIndex((bow) => bow.every((note) => endOf(note) < begins + NEAR))
    if (free < 0) bows.push([...line])
    else bows[free] = [...bows[free], ...line]
  }
  return bows
}

/** What is struck on each beat, in the order of time, whatever sum each of those beats came from. */
export function onEachBeat<T>(all: readonly T[], beatOf: (each: T) => number): T[][] {
  const struck = new Map<number, T[]>()
  for (const each of all) {
    const moment = momentOf(beatOf(each))
    struck.set(moment, [...(struck.get(moment) ?? []), each])
  }
  return [...struck].sort(([a], [b]) => a - b).map(([, together]) => together)
}

/**
 * Notes of which some go on from others: those that do, with what they go on
 * from let go where they begin. `lapSec` is how long the piece is.
 */
export function slurred<
  Played extends {
    readonly note: PlayedNote
    readonly of: BeatNote
    readonly carried?: boolean
  },
>(
  played: readonly Played[],
  slurs: ReadonlyMap<BeatNote, readonly BeatNote[]>,
  lapSec: number,
): Played[] {
  /** When the first of those begins that go on from each note. */
  const next = new Map<BeatNote, number>()
  for (const { of, note } of played) {
    for (const from of slurs.get(of) ?? []) {
      next.set(from, Math.min(note.atSec, next.get(from) ?? Infinity))
    }
  }
  return played.map((each) => {
    const { note, of, carried } = each
    // What goes over into the next chord is held until that has come up, and is not cut where it begins.
    if (carried) return each
    const then = next.get(of)
    // What goes on from the end of a piece that loops is in the round after.
    const at = then !== undefined && then < note.atSec ? then + lapSec : then
    const durSec = at === undefined ? note.durSec : Math.max(SHORTEST_SEC, at - note.atSec)
    return {
      ...each,
      note: {
        ...{ ...note, durSec },
        ...(slurs.has(of) && { slurred: true }),
        ...(at !== undefined && { goesOn: true }),
      },
    }
  })
}
