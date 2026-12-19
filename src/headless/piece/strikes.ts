// What a part strikes: every note that its lines say, each at the time a hand
// strikes it. Chords go on from where the ones before them left off, and the
// feel of the part moves the notes. A part that is performed has each of its
// notes placed by its player after that. How hard they are struck beside what
// is written, and what is held beside them, is made of them later.

import {
  applyFeel,
  type BeatNote,
  endOf,
  follow,
  type FollowOptions,
  goOver,
  momentOf,
  strokeOf,
} from '../music'
import { performNotes, type PieceAt, type PlayerAt, type StruckAt } from '../music/performing'
import { footOf } from './foot'
import {
  type InstrumentSound,
  type Line,
  loopIn,
  type Piece,
  type PiecePart,
  type Section,
} from './format'
import { controlsOf } from './pedal'
import { type PlayedNote } from './perform'
import { SHORTEST_SEC } from './slurs'
import { type PlacedSection, type Timeline } from './timeline'
import { carriesOver, chordSecOf, joinsHeld } from './voices'

/** How far the loosest part strays from its time at most, in seconds, and in how hard it plays. */
export const LOOSEST_SEC = 0.03
const LOOSEST_TOUCH = 0.4
/**
 * The most a note strays of the way to the one nearest to it. Two of them never
 * change places, and half of the time between them is left for a chord to roll in.
 */
const NEAREST = 0.25
/** Two beats that are no further apart than this are one, whatever sums they came from. */
const NEAR = 1e-6
/** A note goes on under no more than this much of the chord after its own, however slowly that comes up. */
const MOST_CARRIED = 1 / 4
/** A foot holds what is let go where the dampers are at least so far off the strings, of all the way. */
const NEARLY_DOWN = 0.9

/** A note of a section as it is played, and as it is written there. */
export interface Strike {
  readonly note: PlayedNote
  readonly of: BeatNote
  /** It sounds until the next of its kind, or until it has rung out. */
  readonly ring?: boolean
  /** It goes over into the next chord, which is in how long it lasts. */
  readonly carried?: boolean
  /** How long it is written to be held, in seconds, where that is not how long it lasts, or somebody performs it. */
  readonly writtenSec?: number
}

/** What a part strikes in one place of the form. */
export interface StruckIn {
  readonly place: PlacedSection
  /** Its notes as they are written there, line by line. */
  readonly lines: readonly (readonly BeatNote[])[]
  readonly strikes: readonly Strike[]
}

export const linesOf = (part: PiecePart, { section }: PlacedSection): readonly Line[] =>
  section.lines.get(part.name) ?? []

/** Notes a part plays in a section, before a hand is on them. */
interface Said {
  readonly notes: readonly BeatNote[]
  readonly written: boolean
  readonly ring?: boolean
  readonly carried?: boolean
}

/** What a part strikes from the start of the piece to its end, one place of the form after another. */
export function strikesOf(piece: Piece, part: PiecePart, timeline: Timeline): StruckIn[] {
  const written = writtenBy(piece, part, timeline)
  if (part.performing === undefined) return written
  const notes = asWritten(written)
  if (notes.length === 0) return written
  const performed = performNotes(notes, {
    ...{ ...playerOf(part), ...pieceAt(piece, timeline) },
    // The foot is asked as it goes with the strokes that are written. A hand moves them by little.
    pedals: holdsOf(part, timeline, notes, piece.seed),
  })
  if (performed.length !== notes.length) {
    throw new Error(`live-mix: ${notes.length} notes were performed as ${performed.length}`)
  }
  let next = 0
  return written.map((all) => ({
    ...all,
    strikes: all.strikes.map((strike) => {
      const { atSec, durSec, gain } = performed[next++]
      const note = {
        ...strike.note,
        ...{ atSec: Math.max(0, atSec), durSec: Math.max(SHORTEST_SEC, durSec), gain },
      }
      return { ...strike, note, writtenSec: strike.writtenSec ?? strike.note.durSec }
    }),
  }))
}

/** The same before anybody performs it: as it is written, with the feel of the part. */
export function writtenBy({ seed }: Piece, part: PiecePart, timeline: Timeline): StruckIn[] {
  /** What each thing the part does ended on, by its place among them: the chords after it go on from there. */
  let voicings: ReadonlyMap<number, readonly number[]> = new Map()
  /** What each section went on from. One that is played just as it was before goes on from the same. */
  const began = new Map<string, ReadonlyMap<number, readonly number[]>>()
  return timeline.places.map((place) => {
    const time = `${place.round} ${place.section.name}`
    const from = began.get(time) ?? voicings
    began.set(time, from)
    const to = new Map(from)
    const said = saidIn(part, place, seed, timeline, to)
    // Where it plays no chords, those after it go on from the ones before it.
    const ended = [...to].filter(([line, last]) => last !== from.get(line))
    voicings = new Map([...voicings, ...ended])
    return {
      ...{ place, lines: said.map(({ notes }) => notes) },
      strikes: inTime(said, part, place, seed, timeline),
    }
  })
}

// --- Who plays, and what -------------------------------------------------------------

/** What a part strikes, with what its document says of each note beside what the feel of the part makes of it. */
export const asWritten = (all: readonly StruckIn[]): (PlayedNote & StruckAt)[] =>
  all.flatMap(({ strikes }) =>
    strikes.map(({ note, of, writtenSec }) => ({
      ...{ ...note, writtenSec, said: of.velocity, pickup: of.beat < 0 },
      ...{ beats: endOf(of) - of.beat, held: of.beats },
    })),
  )

export const playerOf = ({ name, role, sound, feel, performing }: PiecePart): PlayerAt => {
  const { plays } = sound
  const swells = plays.kind === 'instrument' && plays.swells !== undefined
  return {
    ...{ part: name, role, instrument: sound.name, drums: sound.drums !== undefined, performing },
    hand: sound.hand,
    // What grows while it is held has its phrases in that, and is not struck harder for them.
    ...(!swells && { shape: feel.shape }),
    ...(plays.kind === 'instrument' && keysOn(plays)),
  }
}

/** What a hand has to know of an instrument: how long it takes for a chord, and what it does while a key is held. */
function keysOn(sound: InstrumentSound): Pick<PlayerAt, 'chordSec' | 'joins'> {
  const { deviceId } = sound.patch.instrument
  return { chordSec: chordSecOf(deviceId), joins: joinsHeld(deviceId, controlsOf(sound)) }
}

/** Whether a foot holds what a part lets go all the way from one second to another. Nothing for a part with no pedal. */
function holdsOf(
  part: PiecePart,
  timeline: Timeline,
  notes: readonly PlayedNote[],
  seed: number,
): PlayerAt['pedals'] {
  const foot = footOf(part, timeline, notes, [], seed)
  if (foot.length === 0) return undefined
  const { loop, seconds } = timeline
  /** From when to when the dampers are on the strings, or so near that they end what is let go. */
  const damped = foot.flatMap(({ atSec, depth }, n) =>
    depth < NEARLY_DOWN ? [[atSec, foot[n + 1]?.atSec ?? (loop ? seconds : Infinity)]] : [],
  )
  // Before a piece no foot is on the pedal. One that goes round has none of that.
  if (!loop) damped.push([-Infinity, foot[0].atSec])
  return (fromSec, untilSec) =>
    !damped.some(([from, to]) => {
      // The first round in which that is not over yet.
      const later = loop ? (Math.floor((fromSec - to) / seconds) + 1) * seconds : 0
      return from + later <= Math.max(fromSec, untilSec) && to + later > fromSec
    })
}

/** What a player knows of the piece. */
export function pieceAt(piece: Piece, timeline: Timeline): PieceAt {
  const { seed, key, loop } = piece
  return {
    ...{ seed, key, loop },
    sections: timeline.places.map(({ section, round, beat, beats }) => ({
      ...{ name: section.name, round, beat, beats, beatsPerBar: section.beatsPerBar },
      ...{ bpm: section.tempo, key: section.key, steady: isSteady(piece, section) },
    })),
    secondsAt: (beat) => timeline.secondsAt(beat),
    beatAt: (sec) => timeline.beatAt(sec),
  }
}

/** Whether a loop plays in a section, whole or in pieces. It is fitted to one tempo, and would come apart from any other. */
export const isSteady = ({ parts }: Piece, section: Section): boolean =>
  parts.some(({ name, sound }) => {
    if (!loopIn(sound)) return false
    const lines = section.lines.get(name) ?? []
    return lines.some(({ kind }) => kind === 'hold' || kind === 'cut')
  })

// --- One section ---------------------------------------------------------------------

/** What is struck in a section as it is played: with the feel of the part, and in seconds. */
function inTime(
  said: readonly Said[],
  { name, feel }: PiecePart,
  place: PlacedSection,
  seed: number,
  timeline: Timeline,
): Strike[] {
  const { section, beat: start } = place
  const struck = said.flatMap(({ notes, ...line }) => {
    const high = feel.roll > 0 ? rolls(notes) : []
    return notes.map((of, i) => ({ of, high: high[i] ?? 0, ...line }))
  })
  // The strings of a strum are moved as the chord that they are, which begins with the first of them.
  const notes = struck.map(({ of }) => {
    const beat = strokeOf(of)
    return { ...of, beat, beats: of.beats + (of.beat - beat) }
  })
  const secondsAt = (beat: number): number => timeline.secondsAt(start + beat)
  const { loop, beats: all } = timeline
  const draws = [name, section.name, place.round]
  const hand = { swing: feel.swing, grid: feel.grid, loud: feel.touch * LOOSEST_TOUCH }
  const felt = applyFeel(notes, hand, seed, draws, ({ note }) => note)
  // How far each strays is drawn in shares of the most it can, and is in seconds whatever the tempo.
  const strayed = applyFeel(notes, { shift: 1 }, seed, draws, ({ note }) => note)
  const most = roomOf(
    felt.map(({ beat }, i) => [momentOf(notes[i].beat), secondsAt(beat)]),
    feel.loose * LOOSEST_SEC,
  )
  return struck.map(({ of, high, written, ring, carried }, i) => {
    const { beat, beats, note, velocity } = felt[i]
    const on = start + of.beat
    const whole = notes[i]
    const strays = (strayed[i].beat - whole.beat) * (most.get(momentOf(whole.beat)) ?? 0)
    const from = secondsAt(beat)
    const clock = from + strays + feel.late / 1000
    const lasts = secondsAt(beat + beats) - from
    const begins = timeline.heardAt(on, clock)
    // Half of its time at most, so that the last note of a short chord is heard as well.
    const roll = Math.min(feel.roll / 1000, lasts / 2)
    const strum = secondsAt(beat + (beats * (of.beat - whole.beat)) / whole.beats) - from
    // The first beat of all strays to one side only.
    const atSec = Math.max(0, begins + high * roll + strum)
    const durSec = Math.max(SHORTEST_SEC, begins + lasts - atSec)
    const played = { atSec, durSec, note, gain: velocity, beat: loop && on < 0 ? on + all : on }
    // What it goes over into is another chord, and nothing of that is written.
    const over = secondsAt(beat + beats) - secondsAt(beat + (whole.given ?? beats))
    return {
      ...{ of, ring, note: { ...played, written } },
      ...(carried && { carried, writtenSec: Math.max(SHORTEST_SEC, durSec - over) }),
    }
  })
}

/** How far each moment can stray, in seconds: `most`, and less where another is near it. */
function roomOf(
  moments: readonly (readonly [moment: number, sec: number])[],
  most: number,
): ReadonlyMap<number, number> {
  const sorted = [...new Map(moments)].sort(([a], [b]) => a - b)
  return new Map(
    sorted.map(([moment, sec], i) => {
      const [before, after] = [sorted[i - 1]?.[1] ?? -Infinity, sorted[i + 1]?.[1] ?? Infinity]
      return [moment, Math.min(most, NEAREST * Math.min(sec - before, after - sec))]
    }),
  )
}

/** Where each note is in its chord from its lowest to its highest, 0 to 1. */
function rolls(notes: readonly BeatNote[]): number[] {
  const chords = new Map<number, number[]>()
  for (const { beat, note } of notes) chords.set(beat, [...(chords.get(beat) ?? []), note])
  for (const chord of chords.values()) chord.sort((a, b) => a - b)
  return notes.map(({ beat, note }) => {
    const chord = chords.get(beat) ?? []
    return chord.length > 1 ? chord.indexOf(note) / (chord.length - 1) : 0
  })
}

/** What a part is to strike in a section, line by line. `voicings` is what each line ended on before it. */
function saidIn(
  part: PiecePart,
  place: PlacedSection,
  seed: number,
  timeline: Timeline,
  voicings: Map<number, readonly number[]>,
): Said[] {
  return linesOf(part, place).flatMap((line, index): Said[] => {
    if (line.kind === 'hold' || line.kind === 'cut') return []
    if (line.kind === 'notes') return [{ notes: line.notes, written: true, ring: line.ring }]
    const carried = goOver(line.options) ? carriedIn(part, place, timeline) : undefined
    const from = voicings.get(index)
    const followed = following({ ...line.options, carried }, part, place, seed, timeline, from)
    voicings.set(index, followed.last)
    return [{ notes: followed.notes, written: false, carried: carried !== undefined }]
  })
}

/** For how many beats a part holds a note on under the chord that begins on a beat of a section, for one that does. */
function carriedIn(
  part: PiecePart,
  { section, index, beat: start }: PlacedSection,
  timeline: Timeline,
): FollowOptions['carried'] {
  const { plays, hand } = part.sound
  // A recording goes on for as long as it is, and has its own way from one note to the next.
  if (plays.kind !== 'instrument' || plays.zones || plays.ready) return undefined
  const { deviceId } = plays.patch.instrument
  const seconds = carriesOver(deviceId, controlsOf(plays), hand)
  if (seconds === undefined) return undefined
  const next = timeline.places[index + 1] ?? (timeline.loop ? timeline.places[0] : undefined)
  const goesOn =
    next !== undefined &&
    linesOf(part, next).some((line) => line.kind === 'follow' && line.options.style === 'chords')
  const end = section.bars * section.beatsPerBar
  // The first chord of the next section begins where this one ends.
  const chords = [
    ...section.chords,
    ...(goesOn ? next.section.chords : []).map((its) => ({ ...its, beat: its.beat + end })),
  ]
  return (beat) => {
    const its = chords.find((each) => each.chord && Math.abs(each.beat - beat) < NEAR)
    const comesUp = (seconds * timeline.tempoAt(start + beat)) / 60
    return Math.min(comesUp, MOST_CARRIED * (its?.beats ?? 0))
  }
}

/** What a line that follows the chords plays in a section. */
function following(
  options: Extract<Line, { kind: 'follow' }>['options'] & Pick<FollowOptions, 'carried'>,
  part: PiecePart,
  { section, round, index }: PlacedSection,
  seed: number,
  { places, loop }: Timeline,
  from: readonly number[] | undefined,
): ReturnType<typeof follow> {
  const end = section.bars * section.beatsPerBar
  // A walk arrives somewhere: at the end of a section, on the first chord of the next.
  const next =
    options.line === 'walk' ? (places[index + 1] ?? (loop ? places[0] : undefined)) : undefined
  const chord = next?.section.chords.find(({ beat }) => beat === 0)?.chord
  const ahead = chord ? [{ beat: end, beats: 1, chord }] : []
  const { notes, last } = follow([...section.chords, ...ahead], {
    ...options,
    seed,
    place: [part.name, section.name, round],
    from,
    shape: section,
  })
  return { notes: notes.filter(({ beat }) => beat < end), last }
}
