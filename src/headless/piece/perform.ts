// What is played: every note of a piece in seconds, as a hand plays it. A
// document says what each part does in a section. Here the sections come one
// after another, so a held note lasts through all of them that hold it, a drum
// rings until it is struck again, and chords go on from where the ones before
// them left off.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { arcsOf, endOf, liftAt, type MusicKey, strokeOf, VELOCITY, weightOf } from '../music'
import { type InstrumentSound, type PartSound, type Piece, type PiecePart } from './format'
import { dynamicsOf, JUMP_SEC, valueAt } from './lanes'
import { cutsOf, type PlayedCut } from './play-cut'
import { type FootPoint } from './foot'
import { powerOf } from './range'
import { oneAtATime } from './one-voice'
import { pedalled } from './ringing'
import { onEachBeat, SHORTEST_SEC, slurred, slursOf } from './slurs'
import { stopped } from './stopping'
import { linesOf, type Strike, strikesOf, type StruckIn } from './strikes'
import { secondsIn, type Stroke, swellOf } from './swell'
import { type PlacedSection, type Timeline } from './timeline'

/** How much harder than its notes say a phrase is played where it is fullest at most, and the first beat of a bar. */
const FULLER = 0.42
const HEAVIER = 0.16
/** The softest a note is struck: 1 of 127. */
const SOFTEST = 1 / 127
/** How long a drum is given to ring out, in seconds. */
const DRUM_RINGS = 8
/** More than two times that are the same come to lie apart where one of them was worked out from another. */
const HAIR_SEC = 1e-6

export interface PlayedNote {
  /** When it is struck, in seconds from the start of the piece. */
  readonly atSec: number
  /** How long it is until it is let go, or has rung out. */
  readonly durSec: number
  /**
   * How long that is as it is written, where somebody performs it. A hand holds a note
   * into the next, or lets it go before its end. The report goes by what is written.
   */
  readonly writtenSec?: number
  readonly note: number
  /** How hard it is struck, 0 to 1. */
  readonly gain: number
  /** The beat of the piece it is written on, before a hand moved it. */
  readonly beat: number
  /** It is a pickup: the place in the form of the section that it leads into. */
  readonly leadsInto?: number
  /** The document says it note by note, where one that follows the chords is made of them. */
  readonly written: boolean
  /** It goes on from the notes before it, which end where it begins, on the same bow or breath. */
  readonly slurred?: boolean
  /** Another goes on from it. */
  readonly goesOn?: boolean
  /** It goes over into the next chord: once that begins it is held on under it, for longer than it is written. */
  readonly carried?: boolean
  /** How long it sounds, where a pedal has it ring on after it is let go. */
  readonly ringsSec?: number
  /**
   * How long it takes to go once it ends, in seconds, where that is not as long as its
   * instrument takes: for a drum that others stop, and for a note that the next one of its
   * voice takes over from.
   */
  readonly fadeSec?: number
  /** It is no note but a piece of a recording, as it was recorded there. */
  readonly cut?: PlayedCut
}

/**
 * How long a note is one of its own chord, in seconds. One that goes over into the next
 * is held on under that until it has come up, and is none of its notes.
 */
export const ownSec = ({
  durSec,
  carried,
  writtenSec = durSec,
}: Pick<PlayedNote, 'durSec' | 'carried' | 'writtenSec'>): number =>
  carried ? Math.min(durSec, writtenSec) : durSec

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
  /** How hard it is struck, 0 to 1. Left out, as hard as a note is that says nothing about it. */
  readonly gain?: number
  /** As for a note that is struck. */
  readonly ringsSec?: number
  readonly fadeSec?: number
}

/** Everything one part plays. */
export interface PlayedPart {
  readonly part: PiecePart
  /** In the order they are struck. */
  readonly notes: readonly PlayedNote[]
  readonly held: readonly HeldNote[]
  /** How it grows and falls while its notes are held, as gains over the piece. Absent where it does not. */
  readonly swell?: readonly Breakpoint[]
  /** Where the dampers of its strings are, for one that uses a pedal. */
  readonly pedal?: readonly FootPoint[]
}

/** What each part plays from the start of the piece to its end. */
export function perform(piece: Piece, timeline: Timeline): PlayedPart[] {
  const footed = beforePedals(piece, timeline).map((played) =>
    pedalled(played, timeline, piece.seed, (note) => lengthOf(played.part.sound, note)),
  )
  return oneAtATime(stopped(footed, piece, timeline), piece, timeline)
}

/** The same before a foot does anything: every note ends with its key. */
function beforePedals(piece: Piece, timeline: Timeline): PlayedPart[] {
  const lapSec = timeline.loop ? timeline.seconds : undefined
  return piece.parts.map((part) => {
    const held = heldBy(part, timeline)
    const cuts = cutsOf(part, timeline, piece.seed)
    const { plays } = part.sound
    const swells = plays.kind === 'instrument' ? plays.swells : undefined
    const dynamics = dynamicsOf(part.name, timeline, piece)
    const all = strikesOf(piece, part, timeline)
    const { notes: struck, strokes } = notesOf(part, all, timeline, dynamics, swells)
    const notes = [...struck, ...cuts].sort(inOrder)
    const still = stillOf([...held, ...cuts], dynamics, lapSec)
    if (swells === undefined && still.length === 0) return { part, notes, held }
    const swell = swellOf(
      [...strokes, ...still].sort((a, b) => a.atSec - b.atSec),
      { depth: part.feel.shape, lapSec, louder: powerOf(part.rangeDb) },
    )
    return { part, notes, held, ...(swell.length > 0 ? { swell } : {}) }
  })
}

/** The least and the most of some numbers, which can be too many to hand to `Math.min` at once. */
const leastOf = (all: readonly number[]): number => all.reduce((a, b) => Math.min(a, b))
const mostOf = (all: readonly number[]): number => all.reduce((a, b) => Math.max(a, b))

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
  const marked = { base: 1, points: dynamics }
  const turns = dynamics.flatMap(({ timeSec }) => [timeSec, timeSec + lapSec]).sort((a, b) => a - b)
  const turnsIn: Stroke['turnsIn'] = (from, to) => secondsIn(turns, from, to)
  return all.map(({ atSec, durSec }) => {
    const endSec = atSec + durSec
    return {
      ...{ atSec, endSec, turnsIn, still: true },
      // What comes after its end is nothing to it. Over the end of a piece that loops it is at its start.
      fullAt: (sec) => valueAt(marked, Math.min(sec, endSec - JUMP_SEC) % lapSec),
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
export function lengthOf(sound: PartSound, note: number): number {
  if (sound.plays.kind !== 'recording') return Infinity
  return sound.plays.seconds / 2 ** (semitonesFor(sound, note) / 12)
}

/** Whether anything in it is as loud as its recording is, and goes with the swell alone. */
const holdsIn = (part: PiecePart, place: PlacedSection): boolean =>
  linesOf(part, place).some(({ kind }) => kind === 'hold' || kind === 'cut')

// --- Struck -----------------------------------------------------------------------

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
  all: readonly StruckIn[],
  timeline: Timeline,
  dynamics: readonly Breakpoint[],
  swells: InstrumentSound['swells'],
): { notes: PlayedNote[]; strokes: Stroke[] } {
  const { sound, feel } = part
  const notes: PlayedNote[] = []
  const ringing: PlayedNote[] = []
  const strokes: Stroke[] = []
  const marked = { base: 1, points: dynamics }
  // A player who strikes has the phrases in how hard each note is struck already, and
  // leans on no first beat: pianists do not.
  const byHand = swells === undefined ? Math.min(1, part.performing?.amount ?? 0) : 0
  // Drums are struck as they are written. Everything else goes somewhere.
  const shape = sound.drums ? 0 : feel.shape * (1 - byHand)
  for (const { place, lines, strikes: struck } of all) {
    const { section, beat: start, startSec, endSec } = place
    // One player plays all of it, so its phrases are those of everything at once.
    const arcs = arcsOf(lines.flat(), section.beatsPerBar)
    /** When a beat of the section is written, in seconds. A pickup of a piece that loops is before its start. */
    const secondsAt = (beat: number): number => timeline.secondsAt(start + beat)
    const slurs = swells && slursOf(lines, arcs, section.beatsPerBar, secondsAt)
    const together = togetherIn(slurs ? slurred(struck, slurs, timeline.seconds) : struck)

    /** How hard the section has the part play at a second, beside what its notes say. */
    const markedAt = (sec: number): number =>
      valueAt(marked, Math.min(Math.max(sec, startSec), endSec - JUMP_SEC))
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
      return holdsBefore ? valueAt(marked, sec < 0 ? sec + timeline.seconds : sec) : undefined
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
    const middle = Math.min(most, Math.sqrt(leastOf(marks) * mostOf(marks)))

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
        const inside = secondsIn(turns, own, ends - off).filter((sec) => sec > own)
        return Math.max(fullAt(own), mostOf([...inside, ends - off].map(fullAt)) / FURTHEST)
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
        ...{ atSec, endSec: ends, fullAt: goes },
        // A part can have thousands of strokes and of turns, so each is asked only for those that it is under way at.
        turnsIn: (from, to) =>
          secondsIn(turns, from - off - HAIR_SEC, to - off + HAIR_SEC)
            .map((sec) => sec + off)
            .filter((sec) => sec >= from && sec < to),
        still: beside !== undefined || isOver || !swells,
      })
      const weight = 1 + shape * HEAVIER * weightOf(beat, section.beatsPerBar)
      for (const { note, of, ring, carried, writtenSec } of its) {
        const gain =
          byHand > 0 ? pressed(note.gain, full * weight) : struckAt(note.gain * full * weight)
        const played = {
          ...{ ...note, gain },
          ...(of.beat < 0 && { leadsInto: place.index }),
          ...(carried && { carried }),
          // What another goes on from is over there, and what rings is not let go at all.
          ...(writtenSec !== undefined &&
            !note.goesOn &&
            !ring && { writtenSec: Math.min(writtenSec, lengthOf(sound, note.note)) }),
        }
        ;(ring ? ringing : notes).push(played)
      }
    })
  }
  const cut = notes.map((note) => ({
    ...note,
    durSec: Math.min(note.durSec, lengthOf(sound, note.note)),
  }))
  return { notes: [...cut, ...rungOut(ringing, sound, timeline)].sort(inOrder), strokes }
}

/** How hard a note is struck, which is never past full. */
const struckAt = (gain: number): number => Math.min(1, Math.max(SOFTEST, gain))

/**
 * The same for a player who is asked for so many times as much: the nearer a
 * note is to a full strike the less of it it takes. What is played loud has its
 * line and its chords as far apart as they can be, and is not all struck full.
 */
function pressed(gain: number, times: number): number {
  const room = 1 - gain
  if (times <= 1 || room <= 0) return struckAt(gain * times)
  return struckAt(gain + room * Math.tanh((gain * (times - 1)) / room))
}

/** Notes of a section that are struck for one beat: what one stroke plays, from its first note to the end of its last. */
interface Together {
  readonly beat: number
  readonly atSec: number
  readonly endSec: number
  readonly notes: readonly Strike[]
}

/** The strokes of a section, in the order they are written. */
function togetherIn(played: readonly Strike[]): Together[] {
  return onEachBeat(played, ({ of }) => strokeOf(of)).map((notes) => ({
    ...{ beat: notes[0].of.beat, notes },
    atSec: Math.min(...notes.map(({ note }) => note.atSec)),
    endSec: Math.max(...notes.map(({ note }) => note.atSec + note.durSec)),
  }))
}

/**
 * Hits that are not let go: each sounds until the next of its kind, or until it
 * has rung out. What rings on when it is struck again does so every time.
 */
function rungOut(
  notes: readonly PlayedNote[],
  sound: PartSound,
  { loop, seconds }: Timeline,
): PlayedNote[] {
  // Each drum of a kit rings by itself. A recording is one thing, and is struck again.
  const kind = (note: PlayedNote): number => (sound.drums ? note.note : 0)
  const last = [...notes].sort((a, b) => b.atSec - a.atSec)
  const { plays } = sound
  if (plays.kind === 'recording' && plays.ringsOn) {
    return last.map((note) => ({ ...note, durSec: lengthOf(sound, note.note) }))
  }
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
    const rings = plays.kind === 'recording' ? lengthOf(sound, note.note) : DRUM_RINGS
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
