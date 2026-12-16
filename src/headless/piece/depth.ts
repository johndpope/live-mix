// How deep a part goes: how much louder each of its notes is for how much
// harder its player strikes it. Every instrument answers a strike in a way of
// its own. Most of those made here answer with half of what a piano does, so a
// phrase that a hand strikes from soft to full comes out nearly level. A part
// that is performed is therefore heard first: the same note, struck from soft
// to hard. From that follows how hard each of its notes has to be struck so
// that the next one is louder by as much as its player means. What the player
// does stays what it is. Only the instrument is given it otherwise.

import { handed } from '../music/performing'
import { HELD_GAIN, type PlayedNote, type PlayedPart } from './perform'
import { type PreparedPiece, workIn } from './prepare'
import { type Heard } from './series'
import { playerOf } from './strikes'
import { type Asked, type Work } from './work'

/** Hears some sounds, each by itself. */
export type Hears = (asked: readonly Asked[]) => Promise<readonly Heard[]>

/**
 * How much louder a note is for each unit of 127 it is struck harder, in dB,
 * for a hand that goes as deep as a piano's. A hammer that is twice as fast is
 * struck 25 units harder, and that alone is 6 dB, or 0.24 for each. Its felt
 * gets harder with it, which adds to that. How much was chosen by ear.
 */
const A_UNIT = 0.4
/** An instrument that has less than this between its softest and its fullest does not answer to how it is struck. */
const ANSWERS_DB = 6
/** One that has little of it goes through all it has within so many units. */
const WITHIN = 36
/** What everything else stands on goes this much of the way. */
const OF_A_BASS = 0.5
/** A full strike, in the units that how hard a note is struck is told in. */
const FULL = 127
/** How hard a note is struck to hear how the instrument answers, of those. */
const STRIKES = [12, 24, 38, 54, 70, 88, 106, 127] as const
/** How long each of them is held, in seconds. */
const HELD_SEC = 0.8
/** Two beats this near each other are the same one. */
const NEAR = 1e-6

/** How an instrument answers: how loud it is in dB for how hard it is struck, softest first. Each is louder than the one before it. */
type Answers = readonly { readonly strike: number; readonly loud: number }[]

/**
 * A piece with each part struck so that it goes as deep as its player does.
 * Each section is taken by itself: its hardest note is struck as it is, and the
 * others are as much softer than that one as they should be. So a section that
 * is played softly is as soft as its instrument makes it, and its line goes as
 * deep as that leaves room for.
 *
 * Nothing changes for a part that nobody performs, for drums, for a recording,
 * for what grows while it is held, and for an instrument that answers with more
 * than that by itself.
 */
export async function inDepth(prepared: PreparedPiece, hears: Hears): Promise<PreparedPiece> {
  const deep = prepared.parts.flatMap(({ played }) => {
    const depth = depthOf(played)
    return depth > 0 ? [{ played, depth, probes: probesOf(prepared, played) }] : []
  })
  if (deep.length === 0) return prepared
  const heard = await hears(deep.flatMap(({ probes }) => probes))
  const struck = new Map<PlayedPart, readonly Work[]>()
  deep.forEach(({ played, depth }, n) => {
    const from = n * STRIKES.length
    const answers = answersOf(heard.slice(from, from + STRIKES.length))
    if (rangeOf(answers) < ANSWERS_DB) return
    struck.set(played, workIn(prepared, struckFor(played, answers, depth, prepared)))
  })
  const parts = prepared.parts.map(({ played, work }) => ({
    played,
    work: struck.get(played) ?? work,
  }))
  return { ...prepared, parts }
}

// --- Who goes how deep ----------------------------------------------------------------

/**
 * How far a part goes of what a piano does, 0 where it is given to its
 * instrument as it is played. An instrument that hardly answers to how it is
 * struck goes nowhere all the same, which only shows once it is heard.
 */
export function depthOf({ part, notes }: PlayedPart): number {
  const { sound, role } = part
  const performing = handed(playerOf(part))
  if (!performing || sound.drums || sound.plays.kind !== 'instrument') return 0
  // What grows while it is held says by that how loud it is.
  if (sound.plays.swells !== undefined) return 0
  const struck = notes.filter(isStruck)
  if (!struck.some(({ gain }) => gain !== struck[0].gain)) return 0
  return performing.amount * performing.depth * (role === 'bass' ? OF_A_BASS : 1)
}

const isStruck = ({ cut }: PlayedNote): boolean => cut === undefined

// --- How an instrument answers ----------------------------------------------------------

/**
 * What is heard of a part to know how its instrument answers: the note in the
 * middle of all that it plays, struck from soft to hard. Its own effects are
 * left out, since they are not what is struck.
 */
function probesOf(prepared: PreparedPiece, { part, notes }: PlayedPart): Asked[] {
  const pitches = notes
    .filter(isStruck)
    .map(({ note }) => note)
    .sort((a, b) => a - b)
  const note = pitches[Math.floor(pitches.length / 2)]
  const beside = { ...{ atSec: 0, durSec: HELD_SEC, note }, ...{ beat: 0, written: true } }
  return STRIKES.flatMap((strike) =>
    workIn(
      { ...prepared, courses: [], lap: undefined },
      {
        part: { ...part, effects: [] },
        notes: [{ ...beside, gain: strike / FULL }],
        held: [],
      },
    ),
  ).map(({ key, stretch, job }) => ({
    key: `heard ${key}`,
    frames: stretch.frames,
    job: async () => ({ ...(await job()), onlyHeard: true, tail: 0 }),
  }))
}

/** How an instrument answers, from what was heard of it. What does not sound, or no louder than something softer, says nothing. */
function answersOf(heard: readonly Heard[]): Answers {
  const answers: { strike: number; loud: number }[] = []
  heard.forEach(({ power }, n) => {
    const loud = 10 * Math.log10(power.reduce((sum, each) => sum + each, 0))
    if (loud > (answers.at(-1)?.loud ?? -Infinity)) answers.push({ strike: STRIKES[n], loud })
  })
  return answers
}

const rangeOf = (answers: Answers): number =>
  answers.length === 0 ? 0 : answers[answers.length - 1].loud - answers[0].loud

/** What `of` comes to at a value of `by`, in straight lines from one answer to the next. */
function between(
  answers: Answers,
  by: 'strike' | 'loud',
  of: 'strike' | 'loud',
  value: number,
): number {
  const next = answers.findIndex((each) => each[by] >= value)
  if (next === -1) return answers[answers.length - 1][of]
  if (next === 0) return answers[0][of]
  const [low, high] = [answers[next - 1], answers[next]]
  const share = (value - low[by]) / (high[by] - low[by])
  return low[of] + share * (high[of] - low[of])
}

// --- How hard it is struck --------------------------------------------------------------

/** What a part plays, each note struck as hard as it takes to be heard as it is meant. */
function struckFor(
  played: PlayedPart,
  answers: Answers,
  depth: number,
  { timeline }: PreparedPiece,
): PlayedPart {
  const { places } = timeline
  /** Which place of the form a beat of the piece is in. What comes before the first belongs to it. */
  const placeAt = (beat: number): number =>
    places.reduce((last, place, n) => (place.beat <= beat + NEAR ? n : last), 0)
  const notes = played.notes.map((note) => ({ note, place: placeAt(note.beat) }))
  const held = played.held.map((each) => ({
    each,
    place: placeAt(timeline.beatAt(each.atSec)),
  }))
  const strikes = places.map((_, place) => {
    const hardest = Math.max(
      ...notes
        .filter((one) => one.place === place && isStruck(one.note))
        .map(({ note }) => note.gain),
      held.some((one) => one.place === place) ? HELD_GAIN : 0,
    )
    return strikeFor(answers, FULL * hardest, depth)
  })
  return {
    ...played,
    notes: notes.map(({ note, place }) =>
      isStruck(note) ? { ...note, gain: strikes[place](note.gain) } : note,
    ),
    held: held.map(({ each, place }) => ({ ...each, gain: strikes[place](HELD_GAIN) })),
  }
}

/**
 * How hard an instrument is struck for how hard a note is meant, both 0 to 1,
 * where `hardest` is the hardest beside it, of 127. That one is struck as it is.
 * Each softer one is as much softer as it should be heard to be, which comes to
 * less and less where the instrument has no more of it.
 */
function strikeFor(answers: Answers, hardest: number, depth: number): (gain: number) => number {
  const loudAt = (strike: number): number => between(answers, 'strike', 'loud', strike)
  const fullest = loudAt(hardest)
  const range = fullest - answers[0].loud
  const each = Math.min(depth * A_UNIT, range / WITHIN)
  return (gain) => {
    const meant = FULL * gain
    const wanted = each * (hardest - meant)
    if (wanted <= 0) return gain
    const loud = fullest - wanted / (1 + (wanted / range) ** 4) ** (1 / 4)
    // Where it answers with more than that by itself, it is left to.
    if (loudAt(meant) <= loud) return gain
    return Math.min(meant, between(answers, 'loud', 'strike', loud)) / FULL
  }
}
