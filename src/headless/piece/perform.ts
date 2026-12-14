// What is played: every note of a piece in seconds, as a hand plays it. A
// document says what each part does in a section. Here the sections come one
// after another, so a held note lasts through all of them that hold it, a drum
// rings until it is struck again, and chords go on from where the ones before
// them left off.

import { applyFeel, type BeatNote, follow, type MusicKey, VELOCITY } from '../music'
import { type Line, type PartSound, type Piece, type PiecePart } from './format'
import { type PlacedSection, type Timeline } from './timeline'

/** How far the loosest part strays from its time at most, in seconds, and in how hard it plays. */
const LOOSEST_SEC = 0.03
const LOOSEST_TOUCH = 0.4
/** How long a drum is given to ring out, in seconds. */
const DRUM_RINGS = 8
/** The shortest a note can be, in seconds. */
const SHORTEST = 0.001

export interface PlayedNote {
  /** When it is struck, in seconds from the start of the piece. */
  readonly atSec: number
  /** How long it is until it is let go, or has rung out. */
  readonly durSec: number
  readonly note: number
  /** How hard it is struck, 0 to 1. */
  readonly gain: number
  /** The beat of the piece it is written on, before a hand moved it. */
  readonly beat: number
  /** The document says it note by note, where one that follows the chords is made of them. */
  readonly written: boolean
}

/** A note or a recording that is held, through one section or several in a row. */
export interface HeldNote {
  readonly atSec: number
  readonly durSec: number
  readonly note: number
  /** Held all the way round a piece that loops, so that it has no start and no end. */
  readonly round: boolean
  /** The tempo and the key it is held in: what a loop is fitted to. */
  readonly bpm: number
  readonly key?: MusicKey
}

/** Everything one part plays. */
export interface PlayedPart {
  readonly part: PiecePart
  /** In the order they are struck. */
  readonly notes: readonly PlayedNote[]
  readonly held: readonly HeldNote[]
}

/** What each part plays from the start of the piece to its end. */
export function perform(piece: Piece, timeline: Timeline): PlayedPart[] {
  return piece.parts.map((part) => ({
    part,
    notes: notesOf(part, piece.seed, timeline),
    held: heldBy(part, timeline),
  }))
}

/** How far from its own pitch a recording is played for a note, in semitones. */
export function semitonesFor({ plays }: PartSound, note: number): number {
  return plays.kind === 'recording' ? note - (plays.note ?? 60) : 0
}

/** How long a recording lasts when it is played for a note: higher is shorter. */
function lengthOf(sound: PartSound, note: number): number {
  if (sound.plays.kind !== 'recording') return Infinity
  return sound.plays.seconds / 2 ** (semitonesFor(sound, note) / 12)
}

const linesOf = (part: PiecePart, { section }: PlacedSection): readonly Line[] =>
  section.lines.get(part.name) ?? []

// --- Struck -----------------------------------------------------------------------

function notesOf(part: PiecePart, seed: number, timeline: Timeline): PlayedNote[] {
  const notes: PlayedNote[] = []
  const ringing: PlayedNote[] = []
  /** What each thing the part does ended on, by its place among them: the chords after it go on from there. */
  const voicings = new Map<number, readonly number[]>()
  for (const place of timeline.places) {
    linesOf(part, place).forEach((line, index) => {
      if (line.kind === 'hold') return
      if (line.kind === 'notes') {
        const played = inTime(line.notes, true, part, place, seed, timeline)
        ;(line.ring ? ringing : notes).push(...played)
        return
      }
      const followed = following(line.options, part, place, seed, timeline, voicings.get(index))
      voicings.set(index, followed.last)
      notes.push(...inTime(followed.notes, false, part, place, seed, timeline))
    })
  }
  const { sound } = part
  const cut = notes.map((note) => ({
    ...note,
    durSec: Math.min(note.durSec, lengthOf(sound, note.note)),
  }))
  return [...cut, ...rungOut(ringing, sound, timeline)].sort(
    (a, b) => a.atSec - b.atSec || a.note - b.note,
  )
}

/** Notes of a section as they are played: with the feel of the part, and in seconds. */
function inTime(
  notes: readonly BeatNote[],
  written: boolean,
  { name, feel }: PiecePart,
  { section, round, beat: start }: PlacedSection,
  seed: number,
  timeline: Timeline,
): PlayedNote[] {
  const hand = {
    ...{ swing: feel.swing, grid: feel.grid },
    shift: (feel.loose * LOOSEST_SEC * section.tempo[0]) / 60,
    loud: feel.touch * LOOSEST_TOUCH,
  }
  const felt = applyFeel(notes, hand, seed, [name, section.name, round], ({ note }) => note)
  return felt.map(({ beat, beats, note, velocity }, i) => {
    const on = start + notes[i].beat
    // A piece that loops has nothing before its start: that pickup is played over its end.
    const lap = timeline.loop && on < 0 ? timeline.beats : 0
    const from = start + beat + lap
    // The first beat of all strays to one side only.
    const atSec = Math.max(0, timeline.secondsAt(from))
    const durSec = Math.max(SHORTEST, timeline.secondsAt(from + beats) - atSec)
    return { atSec, durSec, note, gain: velocity, beat: on + lap, written }
  })
}

/** What a line that follows the chords plays in a section. */
function following(
  options: Extract<Line, { kind: 'follow' }>['options'],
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

/** Hits that are not let go: each sounds until the next of its kind, or until it has rung out. */
function rungOut(
  notes: readonly PlayedNote[],
  sound: PartSound,
  { loop, seconds }: Timeline,
): PlayedNote[] {
  // Each drum of a kit rings by itself. A recording is one thing, and is struck again.
  const kind = (note: PlayedNote): number => (sound.drums ? note.note : 0)
  const last = [...notes].sort((a, b) => b.atSec - a.atSec)
  /** The hit of each kind that comes after the one that is looked at, and when that one ends. */
  const after = new Map<number, { atSec: number; until: number }>()
  for (const note of loop ? last : []) {
    after.set(kind(note), { atSec: note.atSec + seconds, until: Infinity })
  }
  return last.map((note) => {
    const { atSec } = note
    const next = after.get(kind(note)) ?? { atSec: Infinity, until: Infinity }
    // What is struck at the same time rings with it.
    const until = next.atSec > atSec + SHORTEST ? next.atSec : next.until
    after.set(kind(note), { atSec, until })
    const rings = sound.plays.kind === 'recording' ? lengthOf(sound, note.note) : DRUM_RINGS
    return { ...note, durSec: Math.min(rings, until - atSec) }
  })
}

// --- Held -------------------------------------------------------------------------

/** A note that is held from one section into the next, while its end is not known yet. */
interface Holding {
  readonly atSec: number
  readonly note: number
  readonly bpm: number
  readonly key?: MusicKey
  endSec: number
  round: boolean
}

/**
 * What is held, each for as long as one section after another holds it. A
 * piece that loops goes on into its own start, so what is held at both its
 * ends begins before the one and is let go after the other.
 */
function heldBy(part: PiecePart, { places, loop }: Timeline): HeldNote[] {
  const { sound } = part
  const all: Holding[] = []
  /** What was held up to the section that is looked at. */
  let open: Holding[] = []
  for (const place of places) {
    const { startSec: atSec, endSec, section } = place
    const notes = linesOf(part, place).flatMap((line) => (line.kind === 'hold' ? line.notes : []))
    open = [...new Set(notes)].map((note) => {
      const next = { atSec, endSec, note, bpm: section.tempo[0], key: section.key, round: false }
      const before = open.find((held) => held.note === note)
      if (before && goesOn(before, next, sound)) {
        before.endSec = endSec
        return before
      }
      all.push(next)
      return next
    })
  }
  // A recording that is played once begins again with every round.
  for (const last of loop && ringsOn(sound) ? open : []) {
    const first = all.find(({ note, atSec }) => note === last.note && atSec === 0)
    if (first === last) last.round = true
    else if (first && goesOn(last, first, sound)) {
      last.endSec += first.endSec
      all.splice(all.indexOf(first), 1)
    }
  }
  return all
    .map(({ endSec, ...held }) => {
      const most = ringsOn(sound) ? Infinity : lengthOf(sound, held.note)
      return { ...held, durSec: Math.min(endSec - held.atSec, most) }
    })
    .sort((a, b) => a.atSec - b.atSec || a.note - b.note)
}

/** Whether a sound lasts for as long as it is held, which a recording that does not go round cannot. */
const ringsOn = ({ plays }: PartSound): boolean =>
  plays.kind === 'instrument' || plays.loop !== undefined

/** Whether what is held goes on where `next` would begin, or has to begin again there. */
function goesOn(held: Holding, next: Holding, sound: PartSound): boolean {
  if (!ringsOn(sound)) return next.atSec < held.atSec + lengthOf(sound, held.note)
  if (sound.plays.kind === 'instrument' || sound.plays.loop === 'bed') return true
  // A loop is fitted to one tempo and one key.
  const [was, is] = [held.key, next.key]
  return next.bpm === held.bpm && was?.root === is?.root && was?.scale === is?.scale
}

/** How hard a note that is held is struck: as one is that says nothing about it. */
export const HELD_GAIN = VELOCITY.plain
