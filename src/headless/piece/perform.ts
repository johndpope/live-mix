// What is played: every note of a piece in seconds, as a hand plays it. A
// document says what each part does in a section. Here the sections come one
// after another, so a held note lasts through all of them that hold it, a drum
// rings until it is struck again, and chords go on from where the ones before
// them left off.

import { type Breakpoint, ParamLane } from '../../core/automation/ParamLane'
import {
  applyFeel,
  arcsOf,
  type BeatNote,
  endOf,
  follow,
  liftAt,
  momentOf,
  type MusicKey,
  strokeOf,
  VELOCITY,
  weightOf,
} from '../music'
import {
  type InstrumentSound,
  type Line,
  type PartSound,
  type Piece,
  type PiecePart,
} from './format'
import { performNotes, type PerformedSection } from '../music/performing'
import { dynamicsOf, JUMP_SEC } from './lanes'
import { cutsOf, type PlayedCut } from './play-cut'
import { onEachBeat, SHORTEST_SEC, slurred, slursOf } from './slurs'
import { type Stroke, swellOf } from './swell'
import { type PlacedSection, type Timeline } from './timeline'

/** How far the loosest part strays from its time at most, in seconds, and in how hard it plays. */
const LOOSEST_SEC = 0.03
const LOOSEST_TOUCH = 0.4
/**
 * The most a note strays of the way to the one nearest to it. Two of them never
 * change places, and half of the time between them is left for a chord to roll in.
 */
const NEAREST = 0.25
/** How much harder than its notes say a phrase is played where it is fullest at most, and the first beat of a bar. */
const FULLER = 0.42
const HEAVIER = 0.16
/** The softest a note is struck: 1 of 127. */
const SOFTEST = 1 / 127
/** How long a drum is given to ring out, in seconds. */
const DRUM_RINGS = 8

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
  /** It goes on from the notes before it, which end where it begins, on the same bow or breath. */
  readonly slurred?: boolean
  /** Another goes on from it. */
  readonly goesOn?: boolean
  /** It is no note but a piece of a recording, as it was recorded there. */
  readonly cut?: PlayedCut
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
  /** How it grows and falls while its notes are held, as gains over the piece. Absent where it does not. */
  readonly swell?: readonly Breakpoint[]
}

/** What each part plays from the start of the piece to its end. */
export function perform(piece: Piece, timeline: Timeline): PlayedPart[] {
  const lapSec = timeline.loop ? timeline.seconds : undefined
  return piece.parts.map((part) => {
    const held = heldBy(part, timeline)
    const cuts = cutsOf(part, timeline, piece.seed)
    const { plays } = part.sound
    const swells = plays.kind === 'instrument' ? plays.swells : undefined
    const dynamics = dynamicsOf(part.name, timeline)
    const { notes: struck, strokes } = notesOf(part, piece.seed, timeline, dynamics, swells)
    const played = performNotes(struck, {
      ...{ part: part.name, role: part.role, instrument: part.sound.id },
      ...{ drums: part.role === 'drums', seed: piece.seed },
      ...{ sections: sectionsOf(timeline), performing: part.performing },
      secondsAt: (beat: number) => timeline.secondsAt(beat),
      beatAt: (sec: number) => timeline.beatAt(sec),
    })
    const notes = [...played, ...cuts].sort(inOrder)
    const still = stillOf([...held, ...cuts], dynamics, lapSec)
    if (swells === undefined && still.length === 0) return { part, notes, held }
    const swell = swellOf(
      [...strokes, ...still].sort((a, b) => a.atSec - b.atSec),
      { depth: part.feel.shape, lapSec },
    )
    return { part, notes, held, ...(swell.length > 0 ? { swell } : {}) }
  })
}

/** The piece's sections as the performing reads them: where each lies and how it is counted. */
const sectionsOf = (timeline: Timeline): PerformedSection[] =>
  timeline.places.map(({ section, round, beat, beats }) => ({
    ...{ name: section.name, round, beat, beats },
    ...{ beatsPerBar: section.beatsPerBar, bpm: section.tempo },
  }))

/** Notes as they are struck, and those of one time from the lowest. */
const inOrder = (a: PlayedNote, b: PlayedNote): number => a.atSec - b.atSec || a.note - b.note

/**
 * What is held, and a piece of a recording, was never struck any harder or
 * softer, so nothing but its swell says how hard the part plays.
 */
function stillOf(
  all: readonly Pick<HeldNote, 'atSec' | 'durSec'>[],
  dynamics: readonly Breakpoint[],
  lapSec = Infinity,
): Stroke[] {
  const lane = new ParamLane({ breakpoints: dynamics, defaultValue: 1 })
  const turns = dynamics.flatMap(({ timeSec }) => [timeSec, timeSec + lapSec])
  return all.map(({ atSec, durSec }) => {
    const endSec = atSec + durSec
    return {
      ...{ atSec, endSec, turns, still: true },
      // What comes after its end is nothing to it. Over the end of a piece that loops it is at its start.
      fullAt: (sec) => lane.valueAt(Math.min(sec, endSec - JUMP_SEC) % lapSec),
    }
  })
}

/**
 * How far from its own pitch a recording is played for a note, in semitones.
 * One with no note of its own is played as it was recorded for any.
 */
export function semitonesFor({ plays }: PartSound, note: number): number {
  return plays.kind === 'recording' ? note - (plays.note ?? note) : 0
}

/** How long a recording lasts when it is played for a note: higher is shorter. */
function lengthOf(sound: PartSound, note: number): number {
  if (sound.plays.kind !== 'recording') return Infinity
  return sound.plays.seconds / 2 ** (semitonesFor(sound, note) / 12)
}

const linesOf = (part: PiecePart, { section }: PlacedSection): readonly Line[] =>
  section.lines.get(part.name) ?? []

/** Whether anything in it is as loud as its recording is, and goes with the swell alone. */
const holdsIn = (part: PiecePart, place: PlacedSection): boolean =>
  linesOf(part, place).some(({ kind }) => kind === 'hold' || kind === 'cut')

// --- Struck -----------------------------------------------------------------------

/** Notes a part plays in a section, before a hand is on them. */
interface Said {
  readonly notes: readonly BeatNote[]
  readonly written: boolean
  readonly ring?: boolean
}

/** A note of a section as it is played, and as it is written there. */
interface Played {
  readonly note: PlayedNote
  readonly of: BeatNote
  readonly ring?: boolean
}

/** A note that is written to go on for longer than this after another begins is heard under that one, in seconds. */
const UNDER = 0.25
/** A note is not struck so softly that it has to become more than this many times as full while it is held. */
const FURTHEST = 3

/**
 * What is struck, and the strokes it is struck in. `dynamics` is how hard the
 * part plays beside what its notes say.
 */
function notesOf(
  part: PiecePart,
  seed: number,
  timeline: Timeline,
  dynamics: readonly Breakpoint[],
  swells: InstrumentSound['swells'],
): { notes: PlayedNote[]; strokes: Stroke[] } {
  const { sound, feel } = part
  const notes: PlayedNote[] = []
  const ringing: PlayedNote[] = []
  const strokes: Stroke[] = []
  const lane = new ParamLane({ breakpoints: dynamics, defaultValue: 1 })
  // Drums are struck as they are written. Everything else goes somewhere.
  const shape = sound.drums ? 0 : feel.shape
  /** What each thing the part does ended on, by its place among them: the chords after it go on from there. */
  const voicings = new Map<number, readonly number[]>()
  for (const place of timeline.places) {
    const { section, beat: start, startSec, endSec } = place
    const said = saidIn(part, place, seed, timeline, voicings)
    const lines = said.map((line) => line.notes)
    // One player plays all of it, so its phrases are those of everything at once.
    const arcs = arcsOf(lines.flat(), section.beatsPerBar)
    /** When a beat of the section is written, in seconds. A pickup of a piece that loops is before its start. */
    const secondsAt = (beat: number): number => timeline.secondsAt(start + beat)
    const struck = inTime(said, part, place, seed, timeline)
    const slurs = swells && slursOf(lines, arcs, section.beatsPerBar, secondsAt)
    const together = togetherIn(slurs ? slurred(struck, slurs, timeline.seconds) : struck)

    /** How hard the section has the part play at a second, beside what its notes say. */
    const markedAt = (sec: number): number =>
      lane.valueAt(Math.min(Math.max(sec, startSec), endSec - JUMP_SEC))
    const turns = dynamics
      .map(({ timeSec }) => timeSec)
      .filter((sec) => sec > startSec && sec < endSec)
    const last = timeline.loop ? timeline.places.at(-1) : undefined
    const before = timeline.places[place.index - 1] ?? last
    const [holdsBefore, holds] = [before, place].map((each) => each && holdsIn(part, each))
    // Of a phrase of one note only the start is heard where the note does not swell, and that is its quietest.
    const lifts = swells && !holds ? arcs : arcs.filter(({ alone }) => !alone)
    /** How full what is held is at a second, here or in the section before it, where a pickup is heard. */
    const heldAt = (sec: number): number | undefined => {
      if (sec >= startSec) return holds ? markedAt(sec) : undefined
      return holdsBefore ? lane.valueAt(sec < 0 ? sec + timeline.seconds : sec) : undefined
    }
    const isOver = together.some(({ notes: its }, i) => {
      const next = together[i + 1]
      return next && its.some(({ of }) => secondsAt(endOf(of)) > secondsAt(next.beat) + UNDER)
    })
    const marks = [startSec, ...turns, endSec].map(markedAt)
    const hardest = struck.reduce((most, { note }) => Math.max(most, note.gain), 0)
    /** The fullest that all of them can be struck: no note is harder than it can be. */
    const most = 1 / (hardest * (1 + shape * HEAVIER))
    /** How full they are struck where one swell goes through several of them. */
    const middle = Math.min(most, Math.sqrt(Math.min(...marks) * Math.max(...marks)))

    together.forEach(({ beat, atSec, endSec: ends, notes: its }, i) => {
      const own = secondsAt(beat)
      /** How far from where it is written a hand plays it, or the round of a piece that loops. */
      const off = atSec - own
      const next = together[i + 1]
      /** A sudden mark on the next stroke is for that one alone, unless something goes on under it. */
      const until = isOver ? Infinity : (next ? secondsAt(next.beat) : endSec) - JUMP_SEC
      const phrasedAt = (sec: number): number =>
        1 + shape * FULLER * liftAt(lifts, timeline.beatAt(sec) - start, beat)
      const fullAt = (sec: number): number => markedAt(Math.min(sec, until)) * phrasedAt(sec)
      const beside = heldAt(own)
      const strike = (): number => {
        // What is held beside it would go up and down with the phrase, so that is in the strokes alone.
        if (beside !== undefined) {
          return Math.min(fullAt(own) / beside, Math.max(phrasedAt(own), most))
        }
        if (swells === undefined) return fullAt(own)
        if (swells === 'whole') return 1
        if (isOver) return middle
        const inside = turns.filter((sec) => sec > own && sec < ends - off)
        return Math.max(fullAt(own), Math.max(...[...inside, ends - off].map(fullAt)) / FURTHEST)
      }
      const full = strike()
      const goes = (sec: number): number => {
        const held = heldAt(sec - off)
        if (beside === undefined || held === undefined) {
          return fullAt(swells ? sec - off : own) / full
        }
        // It goes as what is held does, and lifts that where no stroke is hard enough over it.
        return (held / beside) * (fullAt(own) / full)
      }
      strokes.push({
        ...{ atSec, endSec: ends, fullAt: goes, turns: turns.map((sec) => sec + off) },
        still: beside !== undefined || isOver || !swells,
      })
      const weight = 1 + shape * HEAVIER * weightOf(beat, section.beatsPerBar)
      for (const { note, ring } of its) {
        const gain = Math.min(1, Math.max(SOFTEST, note.gain * full * weight))
        ;(ring ? ringing : notes).push({ ...note, gain })
      }
    })
  }
  const cut = notes.map((note) => ({
    ...note,
    durSec: Math.min(note.durSec, lengthOf(sound, note.note)),
  }))
  return { notes: [...cut, ...rungOut(ringing, sound, timeline)].sort(inOrder), strokes }
}

/** Notes of a section that are struck for one beat: what one stroke plays, from its first note to the end of its last. */
interface Together {
  readonly beat: number
  readonly atSec: number
  readonly endSec: number
  readonly notes: readonly Played[]
}

/** The strokes of a section, in the order they are written. */
function togetherIn(played: readonly Played[]): Together[] {
  return onEachBeat(played, ({ of }) => strokeOf(of)).map((notes) => ({
    ...{ beat: notes[0].of.beat, notes },
    atSec: Math.min(...notes.map(({ note }) => note.atSec)),
    endSec: Math.max(...notes.map(({ note }) => note.atSec + note.durSec)),
  }))
}

/** What is struck in a section as it is played: with the feel of the part, and in seconds. */
function inTime(
  said: readonly Said[],
  { name, feel }: PiecePart,
  place: PlacedSection,
  seed: number,
  timeline: Timeline,
): Played[] {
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
  return struck.map(({ of, high, written, ring }, i) => {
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
    return { of, ring, note: { ...played, written } }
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
    const followed = following(line.options, part, place, seed, timeline, voicings.get(index))
    voicings.set(index, followed.last)
    return [{ notes: followed.notes, written: false }]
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
    const until = next.atSec > atSec + SHORTEST_SEC ? next.atSec : next.until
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
