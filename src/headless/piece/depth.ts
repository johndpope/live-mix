// How deep a part goes: how much louder each of its notes is for how much
// harder its player strikes it. Every instrument answers a strike in a way of
// its own. Most of those made here answer with half of what a piano does, so a
// phrase that a hand strikes from soft to full comes out nearly level. And some
// answer otherwise from one key to the next, so that a line which is even while
// it is full falls to pieces once it is soft. A part that is performed is
// therefore heard first: the same note, struck from soft to hard. From that
// follows how hard each of its notes has to be struck so that the next one is
// louder by as much as its player means. What the player does stays what it is.
// Only the instrument is given it otherwise.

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
const A_UNIT = 0.45
/** An instrument that has less than this between its softest and its fullest does not answer to how it is struck. */
const ANSWERS_DB = 6
/** One that has little of it goes through all it has within so many units. */
const WITHIN = 30
/** What everything else stands on goes this much of the way. */
const OF_A_BASS = 0.5
/** A full strike, in the units that how hard a note is struck is told in. */
const FULL = 127
/** How hard a note is struck to hear how the instrument answers, of those. */
const STRIKES = [12, 24, 38, 54, 70, 88, 106, 127] as const
/** Of those, how hard every note is struck first, which says whether they all answer alike. */
const TRIED = [38, 127] as const
/** They do where each gets softer by as much as the others, to within so many dB. */
const ALIKE_DB = 2
/** How long each of them is held, in seconds. */
const HELD_SEC = 0.8
/** Two beats this near each other are the same one. */
const NEAR = 1e-6

/** How loud something is, in dB, for how hard it is struck. */
interface Answer {
  readonly strike: number
  readonly loud: number
}

/**
 * How one note of an instrument answers, softest first: how far it is under
 * its own fullest, in dB, for how hard it is struck. Each is louder than the
 * one before it, and the last is 0.
 */
type Answers = readonly Answer[]

/** How an instrument answers to what a part plays on it. */
interface Instrument {
  /** As its notes usually do. */
  readonly usual: Answers
  /** Each of its notes, where they do not all answer alike. */
  readonly notes: ReadonlyMap<number, Answers>
}

/**
 * A piece with each part struck so that it goes as deep as its player does.
 * Each section is taken by itself: its hardest note is struck as it is, and the
 * others are as much softer than that one as they should be. So a section that
 * is played softly is as soft as its instrument makes it, and its line goes as
 * deep as that leaves room for.
 *
 * Where the notes of an instrument do not all answer alike, each is struck so
 * that it is as far under its own fullest as the others are. A soft line is
 * then as even as a loud one, since every instrument is evened for that.
 *
 * Nothing changes for a part that nobody performs, for drums, for a recording,
 * for what grows while it is held, and for an instrument that answers with more
 * than that by itself.
 */
export async function inDepth(prepared: PreparedPiece, hears: Hears): Promise<PreparedPiece> {
  const deep = prepared.parts.flatMap(({ played }) => {
    const depth = depthOf(played)
    return depth > 0 ? [{ played, depth }] : []
  })
  if (deep.length === 0) return prepared
  const instruments = await instrumentsOf(
    prepared,
    deep.map(({ played }) => played),
    hears,
  )
  const struck = new Map<PlayedPart, readonly Work[]>()
  deep.forEach(({ played, depth }, n) => {
    const instrument = instruments[n]
    if (rangeOf(instrument.usual) < ANSWERS_DB) return
    struck.set(played, workIn(prepared, struckFor(played, instrument, depth, prepared)))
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

/** What is struck of a part to hear its instrument: these notes, each as hard as that. */
interface Probes {
  readonly played: PlayedPart
  readonly notes: readonly number[]
  readonly strikes: readonly number[]
}

/**
 * How the instruments of these parts answer. Every note that a part plays is
 * struck softly and hard. Where they all get softer by the same, which most
 * do, the one in the middle speaks for the others. Where they do not, each is
 * heard from soft to hard.
 */
async function instrumentsOf(
  prepared: PreparedPiece,
  parts: readonly PlayedPart[],
  hears: Hears,
): Promise<Instrument[]> {
  const loudOf = async (probes: readonly Probes[]): Promise<Map<number, Answer[]>[]> => {
    const heard = await hears(probes.flatMap((each) => probesOf(prepared, each)))
    let next = 0
    return probes.map(
      ({ notes, strikes }) =>
        new Map(
          notes.map((note) => [
            note,
            strikes.map((strike) => ({ strike, loud: loudnessOf(heard[next++]) })),
          ]),
        ),
    )
  }
  const tried = await loudOf(
    parts.map((played) => ({ played, notes: notesOf(played), strikes: TRIED })),
  )
  const heard = await loudOf(
    parts.map((played, n) => ({
      ...{ played, strikes: STRIKES },
      notes: speakingOf(played, tried[n]),
    })),
  )
  return parts.map((played, n) => {
    const notes = new Map([...heard[n]].map(([note, each]) => [note, answersOf(each)]))
    const usual = usualOf(struckIn(played).map((note) => notes.get(note) ?? []))
    // One that speaks for the others says nothing of itself.
    return { usual, notes: notes.size > 1 ? notes : new Map() }
  })
}

/** The notes that say how an instrument answers: the middle one of all that sound where they answer alike, or else each of them. */
function speakingOf(played: PlayedPart, tried: ReadonlyMap<number, readonly Answer[]>): number[] {
  if (!areAlike([...tried.values()])) return notesOf(played)
  const sounding = struckIn(played).filter((note) => tried.get(note)?.some(isHeard))
  return sounding.length === 0 ? [] : [middleOf(sounding)]
}

const isHeard = ({ loud }: Answer): boolean => loud > -Infinity

/** The notes that a part strikes, each as often as it does. */
const struckIn = ({ notes }: PlayedPart): number[] => notes.filter(isStruck).map(({ note }) => note)

/** Each note that a part plays or holds, once. */
const notesOf = (played: PlayedPart): number[] => [
  ...new Set([...struckIn(played), ...played.held.map(({ note }) => note)]),
]

const middleOf = (those: readonly number[]): number =>
  [...those].sort((a, b) => a - b)[Math.floor(those.length / 2)]

/**
 * What has to be made into sound to hear that. The effects of the part itself
 * are left out, since they are not what is struck.
 */
function probesOf(prepared: PreparedPiece, { played: { part }, notes, strikes }: Probes): Asked[] {
  const still = { ...prepared, courses: [], lap: undefined }
  const beside = { ...{ atSec: 0, durSec: HELD_SEC }, ...{ beat: 0, written: true } }
  return notes
    .flatMap((note) => strikes.map((strike) => ({ ...beside, note, gain: strike / FULL })))
    .map((struck) => {
      const played = { part: { ...part, effects: [] }, notes: [struck], held: [] }
      const [{ key, stretch, job }] = workIn(still, played)
      return {
        key: `heard ${key}`,
        frames: stretch.frames,
        job: async () => ({ ...(await job()), onlyHeard: true, tail: 0 }),
      }
    })
}

const loudnessOf = ({ power }: Heard): number =>
  10 * Math.log10(power.reduce((sum, each) => sum + each, 0))

/** Whether some notes get softer by the same. One that makes no sound at all has no say in it. */
function areAlike(notes: readonly (readonly Answer[])[]): boolean {
  const falls = notes
    .map((tried) => tried[tried.length - 1].loud - tried[0].loud)
    .filter((fall) => !Number.isNaN(fall))
  return falls.length === 0 || Math.max(...falls) - Math.min(...falls) < ALIKE_DB
}

/** How a note answers, from how loud it was heard. What does not sound, or no softer than something harder, says nothing. */
function answersOf(heard: readonly Answer[]): Answers {
  const fullest = Math.max(...heard.map(({ loud }) => loud))
  let softest = Infinity
  const answers = [...heard].reverse().flatMap(({ strike, loud }) => {
    if (!isHeard({ strike, loud }) || loud >= softest) return []
    softest = loud
    return [{ strike, loud: loud - fullest }]
  })
  return answers.reverse()
}

/** How the notes of an instrument answer that is in the middle of these at every strike. */
function usualOf(notes: readonly Answers[]): Answers {
  const sounding = notes.filter((answers) => answers.length > 0)
  if (sounding.length === 0) return []
  return STRIKES.map((strike) => ({
    strike,
    loud: middleOf(sounding.map((answers) => between(answers, 'strike', 'loud', strike))),
  })).filter(({ loud }, n, all) => n === all.length - 1 || loud < all[n + 1].loud)
}

const rangeOf = (answers: Answers): number => (answers.length === 0 ? 0 : -answers[0].loud)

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
  { usual, notes: own }: Instrument,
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
    return strikeFor(usual, FULL * hardest, depth)
  })
  /** As hard as this note has to be struck to be as far under its fullest as another is that is struck so. */
  const evened = (note: number, gain: number): number => {
    const answers = own.get(note) ?? []
    if (answers.length === 0) return gain
    return between(answers, 'loud', 'strike', between(usual, 'strike', 'loud', FULL * gain)) / FULL
  }
  return {
    ...played,
    notes: notes.map(({ note, place }) =>
      isStruck(note) ? { ...note, gain: evened(note.note, strikes[place](note.gain)) } : note,
    ),
    held: held.map(({ each, place }) => ({
      ...each,
      gain: evened(each.note, strikes[place](HELD_GAIN)),
    })),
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
