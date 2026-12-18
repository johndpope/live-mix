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

import {
  carrierOf,
  carrying,
  type Counted,
  countedFrom,
  handed,
  type InLine,
  lasting,
  meanNear,
  strokesOf,
  UNITS,
} from '../music/performing'
import { HELD_GAIN, type PlayedNote, type PlayedPart } from './perform'
import { type PreparedPiece, workIn } from './prepare'
import { ringsIn } from './ringing'
import { type Heard, HOP_SEC } from './series'
import { playerOf } from './strikes'
import { type Timeline } from './timeline'
import { type Asked } from './work'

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
 * apart by less, or each of those steps would be a jump. Both were chosen so
 * that one phrase goes as deep, and in steps as small, as the take of it that
 * was liked best.
 */
const OVER_A_PHRASE = 0.5
const NOTE_TO_NOTE = 0.3
/** Where the line is, is what its notes come to over so many bars to each side. */
const AROUND_BARS = 0.5
/**
 * In that a note counts for no more than so many units over or under the notes
 * around it. Of the notes of a melody, pianists strike 98 in a hundred within
 * that. One that goes further is an accent. It is louder itself, and the notes
 * beside it are hardly softer for it.
 */
const STANDS_OUT = 12
/**
 * How much harder than its middle the fullest note of a section is taken to be
 * struck, at most, where others of its part go that far. Of eight bars that a
 * pianist plays, the fullest is within that in nine cases of ten.
 */
const OVER_ITS_MIDDLE = 1.35
/**
 * Where a section is fullest is where its fullest notes are. One counts for
 * less there the further it lies under them: for a third as much where that is
 * so many units.
 */
const NEAR_ITS_FULLEST = 8
/** An instrument that has less than this between its softest and its fullest does not answer to how it is struck. */
const ANSWERS_DB = 6
/** One that has little of it goes through all it has within so many units of a phrase. */
const WITHIN = 30
/** What everything else stands on goes this much of the way. */
const OF_A_BASS = 0.5
/**
 * As soft as somebody strikes who can choose. What is meant softer than three
 * times that goes on down, to a third of how hard it is meant, so that what
 * dies away does so to its end.
 */
const SOFTEST = 12
const SOFTER_THAN_MEANT = 3
/** How hard a note is struck to hear how the instrument answers, of those. */
const STRIKES = [1, 4, 12, 24, 38, 54, 70, 88, 106, 127] as const
/** Of those, how hard every note is struck first, which says whether they all answer alike. */
const TRIED = [38, 127] as const
/** They do where each gets softer by as much as the others, to within so many dB. */
const ALIKE_DB = 2
/**
 * How long each of them is held, in seconds: as long as the notes of its part
 * usually sound, and no longer than this. Of two keys that are as loud in quick
 * notes, one that rings on is the louder where both are held.
 */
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
 * Each section is counted from where its line is fullest: there it is as loud
 * as a usual note of its instrument that is struck so hard, and the others are
 * as much softer than that as they are meant to be. So the fullest note of a
 * section that is played softly is as loud as its instrument makes it, and its
 * line goes as deep under that as there is room for. No note of it is louder
 * than a usual one that is struck as hard as it is meant, so an instrument that
 * goes deeper by itself keeps what it has.
 *
 * A line that goes on from one section into the next is as loud on both sides
 * of the bar line as it is meant to be there (`countedFrom`).
 *
 * Every note is struck for how loud it is to be, whatever its key gives by
 * itself. A line is then even where its player means it to be, soft or full,
 * and a tune stands over what is struck with it.
 *
 * Nothing changes for a part that nobody performs, for drums, for a recording,
 * and for what grows while it is held. Nor does it for a part that has a range:
 * how much louder harder is, is said by that.
 */
export async function inDepth(prepared: PreparedPiece, hears: Hears): Promise<PreparedPiece> {
  const struck = await struckInDepth(prepared, hears)
  if (struck.size === 0) return prepared
  const parts = prepared.parts.map(({ played, work }) => {
    const its = struck.get(played)
    return { played, work: its ? workIn(prepared, its.played) : work }
  })
  return { ...prepared, parts }
}

/** What an instrument is given for what a part plays, and how it answers. */
export interface StruckPart {
  readonly played: PlayedPart
  /** How loud a note of that part is that is struck so hard, 0 to 1, in dB: as it was heard. */
  readonly loudAt: (note: number, gain: number) => number
}

/**
 * What the instruments of such a piece are given, by what is played on them.
 * A part that gives its instrument what it plays is not in it.
 */
export async function struckInDepth(
  prepared: PreparedPiece,
  hears: Hears,
): Promise<ReadonlyMap<PlayedPart, StruckPart>> {
  const deep = prepared.parts.flatMap(({ played }) => {
    const depth = depthOf(played)
    return depth > 0 ? [{ played, depth }] : []
  })
  if (deep.length === 0) return new Map()
  const instruments = await instrumentsOf(
    prepared,
    deep.map(({ played }) => played),
    hears,
  )
  return new Map(
    deep.flatMap(({ played, depth }, n) => {
      const its = instruments[n]
      if (rangeOf(its.usual) < ANSWERS_DB) return []
      const loudAt = (note: number, gain: number): number =>
        between(answersFor(note, its), 'strike', 'loud', UNITS * gain)
      return [[played, { played: struckFor(played, its, depth, prepared), loudAt }] as const]
    }),
  )
}

// --- Who goes how deep ----------------------------------------------------------------

/**
 * How far a part goes of the way from what its instrument does by itself to
 * what a piano does, 0 where it is given to its instrument as it is played. An
 * instrument that hardly answers to how it is struck goes nowhere all the same,
 * which only shows once it is heard.
 */
export function depthOf({ part, notes }: PlayedPart): number {
  const { sound, role, rangeDb } = part
  const performing = handed(playerOf(part))
  if (!performing || rangeDb !== undefined) return 0
  if (sound.drums || sound.plays.kind !== 'instrument') return 0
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
function probesOf(prepared: PreparedPiece, { played, notes, strikes }: Probes): Asked[] {
  const still = { ...prepared, courses: [], lap: undefined }
  const part = { ...played.part, effects: [] }
  const durSec = heldFor(played, prepared.timeline)
  const beside = { ...{ atSec: 0, durSec }, ...{ beat: 0, written: true } }
  return notes
    .flatMap((note) => strikes.map((strike) => ({ ...beside, note, gain: strike / UNITS })))
    .map((struck) => {
      const [{ key, stretch, job }] = workIn(still, { part, notes: [struck], held: [] })
      return {
        key: `heard ${key}`,
        frames: stretch.frames,
        job: async () => ({ ...(await job()), onlyHeard: true, tail: 0 }),
      }
    })
}

/** How long a note of this part is held to be heard, in whole rows of how loud it is: as long as they ring under a pedal. */
function heldFor(played: PlayedPart, timeline: Timeline): number {
  const usual = middleOf(ringsIn(played, played.notes.filter(isStruck), timeline))
  return Math.min(HELD_SEC, Math.max(1, Math.round(usual / HOP_SEC)) * HOP_SEC)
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

/** How one note answers. One that makes no sound by itself is taken to do as the others. */
function answersFor(note: number, { usual, notes }: Instrument): Answers {
  const own = notes.get(note) ?? []
  return own.length > 0 ? own : usual
}

/** How much louder a full strike is than the softest one of somebody who plays as usual. */
const rangeOf = (answers: Answers): number =>
  answers.length === 0
    ? 0
    : between(answers, 'strike', 'loud', UNITS) - between(answers, 'strike', 'loud', SOFTEST)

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

/** The line of a section, in the units that how hard a note is struck is told in. */
interface Line {
  /** Where it is around a beat. */
  readonly at: (beat: number) => number
  readonly mean: number
  /** How hard a note is struck that is as loud as its fullest. */
  readonly top: number
  /** The beat at which it is fullest, and how hard its first note is struck and its last. Nothing is said where none is. */
  readonly goes?: Omit<Counted, 'from'>
}

/** The line of a section where nothing is struck: what is held in it is all alike. */
const HELD_ON: Line = {
  at: () => UNITS * HELD_GAIN,
  mean: UNITS * HELD_GAIN,
  top: UNITS * HELD_GAIN,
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
  const held = played.held.map((each) => {
    const beat = timeline.beatAt(each.atSec)
    return { each, beat, place: placeAt(beat) }
  })
  const notes = played.notes.map((note) => {
    const place = note.leadsInto ?? placeAt(note.beat)
    // A pickup is played before its section begins, and with that section. The first
    // one of a piece that goes round is written at the end of it.
    const isAtTheEnd = note.leadsInto !== undefined && note.beat > places[place].beat
    return { note, place, beat: note.beat - (isAtTheEnd ? timeline.beats : 0) }
  })
  const struck = notes.filter(({ note }) => isStruck(note))
  const playedIn = new Set([...struck, ...held].map(({ place }) => place))
  const lines = new Map(
    [...playedIn].map((place) => {
      const its = struck
        .filter((one) => one.place === place)
        .map(({ note, beat }) => ({ ...note, beat }))
      return [place, lineOf(its, played, places[place].section.beatsPerBar)]
    }),
  )
  const fullest = fullestOf([...lines.values()])
  const from = countedFrom(
    places.map((_, place) => {
      const line = lines.get(place)
      return line?.goes && { ...line.goes, from: fullest(line) }
    }),
    timeline.loop ? timeline.beats : undefined,
  )
  const strikes = new Map(
    [...lines].map(([place, line]) => {
      const full = fullest(line)
      return [place, strikeBy(line, full, line.goes ? from[place] : () => full, instrument, depth)]
    }),
  )
  const strike = (place: number, meant: Meant): number => strikes.get(place)?.(meant) ?? meant.gain
  return {
    ...played,
    notes: notes.map(({ note, place, beat }) =>
      isStruck(note) ? { ...note, gain: strike(place, { ...note, beat }) } : note,
    ),
    held: held.map(({ each, beat, place }) => ({
      ...each,
      gain: strike(place, { note: each.note, beat, gain: HELD_GAIN }),
    })),
  }
}

/** The line that some notes of a part make, all of one section. */
function lineOf(struck: readonly PlayedNote[], { part }: PlayedPart, beatsPerBar: number): Line {
  const strokes = strokesOf(struck, carrierOf(playerOf(part)))
  const line = lasting(
    strokes.flatMap((stroke) => carrying(stroke) ?? []),
    beatsPerBar,
  )
  if (line.length === 0) return HELD_ON
  const width = AROUND_BARS * beatsPerBar
  const units = line.map(({ gain }) => UNITS * gain)
  const around = meanNear(line, units, width)
  const near = line.map(({ beat }, n) =>
    Math.min(Math.max(units[n], around(beat) - STANDS_OUT), around(beat) + STANDS_OUT),
  )
  const at = meanNear(line, near, width)
  const tops = line.map(({ beat }, n) => standing(at(beat), near[n]) / OVER_A_PHRASE)
  const top = Math.max(...tops)
  const goes = {
    at: middleBeatOf(
      line,
      tops.map((each) => Math.exp((each - top) / NEAR_ITS_FULLEST)),
    ),
    first: tops[0],
    last: tops[tops.length - 1],
  }
  return { at, mean: meanNear(line, near, Infinity)(0), top, goes }
}

/** The beat in the middle of these notes, each counted for as long as it lasts and for so much. */
function middleBeatOf(line: readonly InLine[], counts: readonly number[]): number {
  const weights = line.map(({ lasts }, n) => lasts * counts[n])
  const all = weights.reduce((sum, each) => sum + each, 0)
  return line.reduce((sum, { beat, lasts }, n) => sum + (weights[n] * (beat + lasts / 2)) / all, 0)
}

/** How high a note stands that is meant so hard, over a line that is there, in dB from nothing at all. */
const standing = (line: number, units: number): number =>
  OVER_A_PHRASE * line + NOTE_TO_NOTE * (units - line)

/**
 * How hard the fullest note of each of these lines is struck, which its others
 * are counted from: about as hard as it is meant. A line that goes up and down
 * comes out softer than that, all in all, and one that stays where it is does
 * not, though the two may be meant alike. So where others of its part go far
 * over their middle, a line that does not is counted from as far over its own,
 * and never from higher up than the fullest of them all.
 */
function fullestOf(lines: readonly Line[]): (line: Line) => number {
  const far = Math.min(OVER_ITS_MIDDLE, Math.max(...lines.map(({ top, mean }) => top / mean)))
  const most = Math.max(...lines.map(({ top }) => top))
  return ({ top, mean }) => Math.max(top, Math.min(far * mean, most))
}

/**
 * How hard a note over that line is struck, 0 to 1, for how hard it is meant.
 * `full` is how hard the fullest of its section is, and `from` what the line is
 * counted from at a beat, which is another where it goes on from the section
 * before or into the next. No note is the louder for that than it would be
 * without, or than its instrument is for how hard it is meant.
 */
function strikeBy(
  { at }: Line,
  full: number,
  from: (beat: number) => number,
  instrument: Instrument,
  depth: number,
): (meant: Meant) => number {
  const { usual } = instrument
  const loudAt = (units: number): number => between(usual, 'strike', 'loud', units)
  const share = Math.max(1, depth) * Math.min(1, rangeOf(usual) / (WITHIN * OVER_A_PHRASE))
  return ({ note, beat, gain }) => {
    const units = UNITS * gain
    const least = Math.min(SOFTEST, units / SOFTER_THAN_MEANT)
    const countedBy = (most: number): number => {
      const [fullest, over] = [
        loudAt(most),
        share * (standing(at(beat), units) - OVER_A_PHRASE * most),
      ]
      return over > 0
        ? fullest + upTo(over, loudAt(UNITS) - fullest)
        : Math.min(fullest - upTo(-over, fullest - loudAt(least)), loudAt(units))
    }
    const wanted = Math.min(countedBy(from(beat)), Math.max(countedBy(full), loudAt(units)))
    const answers = answersFor(note, instrument)
    // As far as it goes from what its instrument would do by itself.
    const byItself = between(answers, 'strike', 'loud', units)
    const loud = byItself + Math.min(1, depth) * (wanted - byItself)
    return Math.max(least, between(answers, 'loud', 'strike', loud)) / UNITS
  }
}

/** So much, where there is only so much room: all of it at first, and less and less the nearer it comes to the end of that. */
const upTo = (much: number, room: number): number =>
  room > 0 ? much / (1 + (much / room) ** 4) ** (1 / 4) : 0
