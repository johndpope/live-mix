// How deep a part goes: how much louder each of its notes is for how much
// harder its player strikes it. Every instrument answers a strike in a way of
// its own. Most of those made here answer with half of what a piano does, so a
// phrase that a hand strikes from soft to full comes out nearly level. And some
// are louder on one key than on the next, or get softer there by more, so a
// tune that stands over its chord on one note sinks into it on another. A part
// that is performed is therefore heard first: each of its notes, struck from
// soft to hard. From that follows how hard each has to be struck to be as loud
// as its player means it, which is what a pianist does who knows the piano.
// What the player means stays what it is. Only the instrument is given it
// otherwise.

import { carrierOf, carrying, handed, lasting, meanNear, strokesOf } from '../music/performing'
import { HELD_GAIN, type PlayedNote, type PlayedPart } from './perform'
import { type PreparedPiece, workIn } from './prepare'
import { type Heard } from './series'
import { playerOf } from './strikes'
import { type PlacedSection } from './timeline'
import { type Asked, type Work } from './work'

/** Hears some sounds, each by itself. */
export type Hears = (asked: readonly Asked[]) => Promise<readonly Heard[]>

/**
 * How much louder a note is for each unit of 127 it is meant harder, in dB, for
 * a hand that goes as deep as a piano's. A hammer that is twice as fast is
 * struck 25 units harder, and that alone is 6 dB, or 0.24 for each. Its felt
 * gets harder with it, which adds to that.
 *
 * There are two of them, since what makes a phrase deep is not what makes a
 * step from one note to the next. Where the whole line goes somewhere it goes
 * far. A note among its neighbours, and what is struck under the line, is told
 * apart by less, or each of those steps would be a jump. Both were chosen by
 * ear, so that a phrase goes as deep, and in steps as small, as the take of it
 * that was liked best.
 */
const OVER_A_PHRASE = 0.5
const NOTE_TO_NOTE = 0.3
/** Where the line is, is what its notes come to over so many bars to each side. */
const AROUND_BARS = 0.5
/** An instrument that has less than this between its softest and its fullest does not answer to how it is struck. */
const ANSWERS_DB = 6
/** One that has little of it goes through all it has within so many units of a phrase. */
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

/** How one note of an instrument answers, softest first. A note that makes no sound has none. */
type Answers = readonly Answer[]

/** How an instrument answers to what a part plays on it. */
interface Instrument {
  /** As its notes usually do. */
  readonly usual: Answers
  readonly notes: ReadonlyMap<number, Answers>
}

/**
 * A piece with each part struck so that it goes as deep as its player does.
 * Each section is taken by itself: the note that is meant loudest in it is as
 * loud as the hardest strike of it makes a usual one, and the others are as
 * much softer than that as they are meant to be. So a section that is played
 * softly is as soft as its instrument makes it, and its line goes as deep as
 * that leaves room for.
 *
 * Every note is struck for how loud it is to be, whatever its key gives by
 * itself. A line is then even where its player means it to be, soft or full,
 * and a tune stands over what is struck with it.
 *
 * Nothing changes for a part that nobody performs, for drums, for a recording,
 * and for what grows while it is held.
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
 * How far a part goes of the way from what its instrument does by itself to
 * what a piano does, 0 where it is given to its instrument as it is played. An
 * instrument that hardly answers to how it is struck goes nowhere all the same,
 * which only shows once it is heard.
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

/** What was heard of some notes, for each strike in turn. */
type HeardNotes = ReadonlyMap<number, readonly Answer[]>

/**
 * How the instruments of these parts answer. Every note that a part plays is
 * struck softly and hard. Where they all get softer by the same, which most
 * do, the one in the middle speaks for the others: they answer as it does, each
 * as much louder or softer as it was heard to be. Where they do not, each is
 * heard from soft to hard.
 */
async function instrumentsOf(
  prepared: PreparedPiece,
  parts: readonly PlayedPart[],
  hears: Hears,
): Promise<Instrument[]> {
  const loudOf = async (probes: readonly Probes[]): Promise<HeardNotes[]> => {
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
  const speaking = parts.map((played, n) => speakingOf(played, tried[n]))
  const heard = await loudOf(
    parts.map((played, n) => ({
      ...{ played, strikes: STRIKES },
      notes: speaking[n] === undefined ? notesOf(played) : [speaking[n]],
    })),
  )
  return parts.map((played, n) => {
    const own = new Map([...heard[n]].map(([note, each]) => [note, answersOf(each)]))
    const notes = speaking[n] === undefined ? own : asThatOne(own, speaking[n], tried[n])
    return { usual: usualOf(struckIn(played).map((note) => notes.get(note) ?? [])), notes }
  })
}

/** The note that speaks for the others: the middle one of all that a part strikes, where they answer alike. */
function speakingOf(played: PlayedPart, tried: HeardNotes): number | undefined {
  if (!areAlike([...tried.values()])) return undefined
  const sounding = struckIn(played).filter((note) => tried.get(note)?.some(isHeard))
  return sounding.length === 0 ? undefined : middleOf(sounding)
}

/** How notes answer that do as that one does, but for how loud they are. */
function asThatOne(
  own: ReadonlyMap<number, Answers>,
  speaking: number,
  tried: HeardNotes,
): Map<number, Answers> {
  const loudOf = (note: number): number => meanOf((tried.get(note) ?? []).map(({ loud }) => loud))
  const its = own.get(speaking) ?? []
  const least = loudOf(speaking)
  return new Map(
    [...tried.keys()].map((note) => {
      const louder = loudOf(note) - least
      return [
        note,
        its.map(({ strike, loud }) => ({ strike, loud: loud + louder })).filter(isHeard),
      ]
    }),
  )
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

const meanOf = (those: readonly number[]): number =>
  those.reduce((sum, each) => sum + each, 0) / those.length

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
  let softest = Infinity
  const answers = [...heard].reverse().filter((answer) => {
    if (!isHeard(answer) || answer.loud >= softest) return false
    softest = answer.loud
    return true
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
  }))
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

/** A note, or what is held, as how hard it is struck is asked: on which beat, and how hard it is meant. */
interface Meant {
  readonly note: number
  readonly beat: number
  /** 0 to 1. */
  readonly gain: number
}

/** What a part plays, each note struck as hard as it takes to be heard as it is meant. */
function struckFor(
  played: PlayedPart,
  instrument: Instrument,
  depth: number,
  { timeline }: PreparedPiece,
): PlayedPart {
  const { places } = timeline
  /** Which place of the form a beat of the piece is in. What comes before the first belongs to it. */
  const placeAt = (beat: number): number =>
    places.reduce((last, place, n) => (place.beat <= beat + NEAR ? n : last), 0)
  const notes = played.notes.map((note) => ({ note, place: placeAt(note.beat) }))
  const held = played.held.map((each) => {
    const beat = timeline.beatAt(each.atSec)
    return { each, place: placeAt(beat), meant: { note: each.note, beat, gain: HELD_GAIN } }
  })
  const strikes = places.map((section, place) => {
    const inside = notes.flatMap((one) =>
      one.place === place && isStruck(one.note) ? [one.note] : [],
    )
    const beside = held.flatMap((one) => (one.place === place ? [one.meant] : []))
    return strikeIn([...inside, ...beside], standsIn(inside, played, section), instrument, depth)
  })
  return {
    ...played,
    notes: notes.map(({ note, place }) =>
      isStruck(note) ? { ...note, gain: strikes[place](note) } : note,
    ),
    held: held.map(({ each, place, meant }) => ({ ...each, gain: strikes[place](meant) })),
  }
}

/** How loud a note is meant in a section beside the others there, in dB. */
function standsIn(
  struck: readonly PlayedNote[],
  { part }: PlayedPart,
  { section: { beatsPerBar } }: PlacedSection,
): (meant: Meant) => number {
  const strokes = strokesOf(struck, carrierOf(playerOf(part)))
  const line = lasting(
    strokes.flatMap((stroke) => carrying(stroke) ?? []),
    beatsPerBar,
  )
  const units = line.map(({ gain }) => FULL * gain)
  const near = meanNear(line, units, AROUND_BARS * beatsPerBar)
  // Where nothing is struck there is only what is held, and that is all alike.
  const lineAt = line.length === 0 ? (): number => FULL * HELD_GAIN : near
  return ({ beat, gain }) => {
    const around = lineAt(beat)
    return OVER_A_PHRASE * around + NOTE_TO_NOTE * (FULL * gain - around)
  }
}

/**
 * How hard each of these notes is struck, 0 to 1. The one that stands highest is
 * as loud as the hardest of them makes a usual note. Each other one is as much
 * softer as it stands under that one, which comes to less and less where the
 * instrument has no more of it.
 */
function strikeIn(
  meant: readonly Meant[],
  stands: (meant: Meant) => number,
  { usual, notes }: Instrument,
  depth: number,
): (meant: Meant) => number {
  const hardest = Math.max(...meant.map(({ gain }) => gain))
  const highest = Math.max(...meant.map(stands))
  const fullest = between(usual, 'strike', 'loud', FULL * hardest)
  const range = fullest - usual[0].loud
  const deeper = Math.min(Math.max(1, depth), range / (WITHIN * OVER_A_PHRASE))
  return (one) => {
    const own = notes.get(one.note) ?? []
    const answers = own.length > 0 ? own : usual
    const under = deeper * (highest - stands(one))
    const wanted = fullest - (range > 0 ? under / (1 + (under / range) ** 4) ** (1 / 4) : 0)
    // As far as it goes from what its instrument would do by itself.
    const byItself = between(answers, 'strike', 'loud', FULL * one.gain)
    const loud = byItself + Math.min(1, depth) * (wanted - byItself)
    return between(answers, 'loud', 'strike', loud) / FULL
  }
}
