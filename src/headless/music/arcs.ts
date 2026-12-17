// How a line falls into phrases. Each grows towards the note it is going to
// and falls away after it, and the first beat of a bar weighs more than what
// comes behind it. A player does this without being asked, and notes that are
// all as loud as each other are what gives a computer away first.

import { type BeatNote } from './types'

/** A phrase: where it begins and ends, and where it is fullest, in beats. */
export interface Arc {
  readonly from: number
  readonly to: number
  readonly peak: number
  /** Where it has come home, if its last note is held for longer than that. */
  readonly home?: number
  /** It is one note or one chord, which leads to no other. */
  readonly alone?: boolean
}

/** A rest of so many beats ends a phrase that has gone on for so many bars. */
const ENDINGS = [
  { rest: 1, bars: 0.5 },
  { rest: 0.5, bars: 2 },
] as const
/** The longest a phrase is, in bars. One more that is left over at its end stays with it. */
const LONGEST = 4
/** How far into a phrase it is fullest where its notes do not say. */
const FULLEST = 0.6
/** A line that moves by fewer semitones than this is going nowhere. */
const GOES = 3
/** How full a phrase is where it begins and where it ends, of -1 to 1. */
const BEGINS = -0.6
const ENDS = -1

const NEAR = 1e-6

/** The beat on which the time a note was given is over, however long it is held. */
export const endOf = ({ beat, beats, given = beats }: BeatNote): number => beat + given

/** The beat that a note is struck for: its own, or that of the strum it is a string of. */
export const strokeOf = ({ beat, stroke = beat }: BeatNote): number => stroke

/**
 * The phrases that all of these notes together fall into, in their order. Each
 * has come home where its last note was held for `homeIn` beats, however much
 * longer that goes on. Left out, it comes home where that note ends.
 */
export function arcsOf(notes: readonly BeatNote[], beatsPerBar: number, homeIn = Infinity): Arc[] {
  const sorted = [...notes].sort((a, b) => a.beat - b.beat)
  const last = sorted.reduce((end, note) => Math.max(end, endOf(note)), -Infinity)
  const phrases: BeatNote[][] = []
  /** When everything before the note that is looked at has ended. */
  let until = -Infinity
  for (const note of sorted) {
    const phrase = phrases.at(-1)
    if (phrase && !endsBefore(note, phrase[0], until, last, beatsPerBar)) phrase.push(note)
    else phrases.push([note])
    until = Math.max(until, endOf(note))
  }
  return phrases.map((phrase, index) => {
    const from = phrase[0].beat
    const ends = phrase.reduce((end, note) => Math.max(end, endOf(note)), from)
    // A note that is held over into the next phrase does not make this one longer.
    const to = Math.min(ends, phrases[index + 1]?.[0].beat ?? Infinity)
    const last = strokeOf(phrase[phrase.length - 1])
    const home = Math.min(to, last + homeIn)
    return {
      ...{ from, to, peak: peakOf(phrase, from, home) },
      ...(home < to && { home }),
      ...(last - from < NEAR && { alone: true }),
    }
  })
}

/** Whether the phrase that begins with `first` is over before `note`, where nothing sounds from `until` on. */
function endsBefore(
  { beat }: BeatNote,
  first: BeatNote,
  until: number,
  last: number,
  beatsPerBar: number,
): boolean {
  const bars = (beat - first.beat) / beatsPerBar
  const rest = beat - until
  if (ENDINGS.some((ending) => rest >= ending.rest - NEAR && bars >= ending.bars - NEAR)) {
    return true
  }
  // It begins in the bar it is nearest to the start of: a pickup belongs to the bar after it.
  const start = Math.round(first.beat / beatsPerBar) * beatsPerBar
  const most = start + LONGEST * beatsPerBar
  return beat >= most - NEAR && last > most + beatsPerBar + NEAR
}

/** Where a phrase is fullest: at the highest note of its upper voice that comes nearest to where phrases are. */
function peakOf(phrase: readonly BeatNote[], from: number, to: number): number {
  const usual = from + FULLEST * (to - from)
  const upper = new Map<number, number>()
  for (const each of phrase) {
    const beat = strokeOf(each)
    upper.set(beat, Math.max(each.note, upper.get(beat) ?? 0))
  }
  const highest = Math.max(...upper.values())
  if (highest - Math.min(...upper.values()) < GOES) return usual
  return [...upper]
    .filter(([, note]) => note === highest)
    .reduce(
      (best, [beat]) => (Math.abs(beat - usual) < Math.abs(best - usual) ? beat : best),
      Infinity,
    )
}

/**
 * How full a phrase is at `beat`: -1 at its least, 1 at its fullest. It is the
 * phrase of the note that begins at `note`, and stays what it was at its end
 * for as long as that note goes on. 0 where there is none.
 */
export function liftAt(arcs: readonly Arc[], beat: number, note = beat): number {
  const arc = arcs.find(({ from, to }) => note >= from && note < to)
  if (!arc) return 0
  const { from, peak, home = arc.to } = arc
  const rises = beat < peak - NEAR
  const share = rises ? (beat - from) / (peak - from) : (beat - peak) / (home - peak)
  const eased = (1 - Math.cos(Math.PI * Math.min(1, share))) / 2
  return rises ? BEGINS + (1 - BEGINS) * eased : 1 + (ENDS - 1) * eased
}

/** How much a beat of the section weighs in its bar: 1 for the first, under 0 for what lies between beats. */
export function weightOf(beat: number, beatsPerBar: number): number {
  const inBar = beat - Math.floor(beat / beatsPerBar + NEAR) * beatsPerBar
  const isWhole = (value: number): boolean => Math.abs(value - Math.round(value)) < NEAR
  if (Math.abs(inBar) < NEAR) return 1
  if (isWhole(inBar)) return Math.abs(inBar - beatsPerBar / 2) < NEAR ? 0.5 : 0
  return isWhole(2 * inBar) ? -0.5 : -0.8
}
