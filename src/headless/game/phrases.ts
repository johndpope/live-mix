// A piece cut into the phrases of a game's music, before any of it is made
// into sound. Music changes in a game where a section ends, so whatever sounds
// there has to belong to one side of it or to the other. What is struck
// belongs whole to the section it is written in, and rings on over the next
// one. What is held through several sections, or cut out of one recording in
// all of them, is made once, and each section has its share of it: a layer
// that comes in there has it from there on.

import { timelineOf } from '../piece/clock'
import { type Course, coursesOf } from '../piece/lanes'
import {
  HELD_GAIN,
  type HeldNote,
  perform,
  type PlayedNote,
  type PlayedPart,
} from '../piece/perform'
import { loopIn, type Piece, type PiecePart, type Section } from '../piece/format'
import { oneAtATime } from '../piece/one-voice'
import { SHORTEST_SEC } from '../piece/slurs'
import { STOCK_DEVICES } from '../piece/sounds'
import { stopped } from '../piece/stopping'
import { planLoop } from '../piece/takes'
import { type PlacedSection, type Timeline } from '../piece/timeline'
import { footedRound } from './goes-on'

/** Two times, and two beats, this near each other are the same one. */
const SAME = 1e-6
/** What goes over the end of a section by no more than this rings on, and is not held there. */
const RINGS_SEC = 0.05

/** Something that a part plays through more than one section. */
export interface Span {
  /** Where in the piece it begins, which is where a section does. */
  readonly startSec: number
  readonly seconds: number
  /** In seconds from there. */
  readonly notes: readonly PlayedNote[]
  readonly held: readonly HeldNote[]
  /** It goes all the way round a piece that loops, and has no start and no end. */
  readonly round: boolean
}

/** What a phrase has of a span. */
export interface Share {
  readonly span: Span
  /** How far into it the phrase begins. */
  readonly fromSec: number
  /** The next phrase has some of it as well. */
  readonly goesOn: boolean
}

/** What a part plays in a phrase, in seconds from where that begins. */
export interface PhrasePart {
  readonly part: PiecePart
  readonly notes: readonly PlayedNote[]
  readonly held: readonly HeldNote[]
  readonly shares: readonly Share[]
}

/** A phrase that is to be made into sound. */
export interface PlannedPhrase {
  /** What its section is called. `place` has the first one that is the same. */
  readonly section: string
  readonly place: PlacedSection
  readonly seconds: number
  /** The parts that play something in it. */
  readonly parts: readonly PhrasePart[]
}

/**
 * A piece as its phrases have it. Where nobody performs it, a section is
 * played the same way each time it comes.
 */
export interface PlannedMusic {
  readonly piece: Piece
  readonly timeline: Timeline
  readonly courses: readonly Course[]
  /** How long the phrases are together. */
  readonly seconds: number
  readonly played: readonly PlayedPart[]
  readonly phrases: readonly PlannedPhrase[]
}

/** Says what each part of a piece plays on a timeline. */
export type Performs = (
  piece: Piece,
  timeline: Timeline,
) => readonly PlayedPart[] | Promise<readonly PlayedPart[]>

/** What each part plays in a round of so many seconds, for whoever plays it another way than the piece does. */
export type PlayedOtherwise = (played: PlayedPart, roundSec: number) => PlayedPart

/**
 * Cuts a piece into its phrases. `performs` says what its instruments are
 * given. Without it that is what is played, and none of them was heard.
 */
export async function planMusic(
  written: Piece,
  performs: Performs = perform,
  otherwise: PlayedOtherwise = (played) => played,
): Promise<PlannedMusic> {
  const piece = { ...written, form: firstsOf(written.form) }
  const timeline = timelineOf(piece, true)
  const { places } = timeline
  const seconds = timeline.seconds - places[0].startSec
  const courses = coursesOf(piece, timeline, STOCK_DEVICES)
  const struck = await performs(piece, timeline)
  const footed = footedRound(struck, timeline, piece).map((each) => otherwise(each, seconds))
  // Music goes round in a game also where its piece ends: a drum of its last bar is ended by one of its first,
  // and what has one voice goes from its last note over to its first.
  const played = piece.loop
    ? footed
    : oneAtATime(stopped(footed, piece, timeline, seconds), piece, timeline, seconds)
  const split = played.map((each) => ({ part: each.part, ...splitUp(each, timeline, seconds) }))
  const phrases = places.map((place, index): PlannedPhrase => {
    const lasts = place.endSec - place.startSec
    const parts = split.map(({ part, inside, spans }) => ({
      ...{ part, ...inside[index] },
      shares: spans.flatMap((span) => shareOf(span, place, lasts, timeline, seconds) ?? []),
    }))
    return {
      ...{ section: written.form[index].name, place, seconds: lasts },
      parts: parts.filter((each) => each.notes.length + each.held.length + each.shares.length > 0),
    }
  })
  return { piece, timeline, courses, seconds, played, phrases }
}

/** The phrases that a piece is cut into and how long each is, with nothing of it played. */
export function phraseLengths(written: Piece): Pick<PlannedPhrase, 'section' | 'seconds'>[] {
  const { places } = timelineOf({ ...written, form: firstsOf(written.form) }, true)
  return places.map(({ startSec, endSec }, index) => ({
    ...{ section: written.form[index].name, seconds: endSec - startSec },
  }))
}

/** All that something of a piece says, as text. JSON by itself has nothing of what is in a map or a set. */
export const inText = (it: object): string =>
  JSON.stringify(it, (_, value: unknown) =>
    value instanceof Map || value instanceof Set ? [...(value as Iterable<unknown>)] : value,
  )

/** The sections of a form, with the first one that is the same in the place of each that only has another name. */
function firstsOf(form: readonly Section[]): Section[] {
  const known = new Map<string, Section>()
  return form.map((section) => {
    const content = inText({ ...section, name: '' })
    const first = known.get(content) ?? section
    known.set(content, first)
    return first
  })
}

/** What of a part is inside of each section, and what goes through several. */
function splitUp(
  { notes, held }: PlayedPart,
  timeline: Timeline,
  seconds: number,
): { inside: { notes: PlayedNote[]; held: HeldNote[] }[]; spans: Span[] } {
  const { places, loop } = timeline
  const inside = places.map(() => ({ notes: [] as PlayedNote[], held: [] as HeldNote[] }))
  const lengthOf = (index: number): number => places[index].endSec - places[index].startSec
  /** How many sections it is heard in, from the one it begins in on. */
  const reach = (index: number, untilSec: number): number => {
    let count = 1
    let left = untilSec - lengthOf(index)
    while (left > RINGS_SEC && count < places.length && (loop || index + count < places.length)) {
      left -= lengthOf((index + count) % places.length)
      count += 1
    }
    return count
  }

  const cuts: { index: number; note: PlayedNote }[] = []
  for (const each of notes) {
    const { index, note } = placedIn(each, timeline, seconds)
    if (note.cut) cuts.push({ index, note })
    else inside[index].notes.push(note)
  }

  const spans: Span[] = []
  const chords = new Map<string, Span & { held: HeldNote[] }>()
  for (const each of held) {
    const { atSec, durSec, round } = each
    const index = places.findIndex(({ startSec }) => Math.abs(startSec - atSec) < SAME)
    const note = { ...each, atSec: 0 }
    if (!round && reach(index, durSec) === 1) {
      inside[index].held.push(note)
      continue
    }
    // What begins and ends together is one sound.
    const name = `${index} ${durSec} ${round}`
    const chord = chords.get(name) ?? {
      ...{ startSec: atSec, seconds: round ? seconds : durSec, notes: [], held: [], round },
    }
    chord.held.push(note)
    chords.set(name, chord)
  }
  spans.push(...chords.values())

  // Pieces of a recording take over from each other where they follow on, also over a border.
  const isCut = places.map((_, index) =>
    cuts.some(({ index: first, note }) => {
      const after = (index - first + places.length) % places.length
      return after < reach(first, note.atSec + note.durSec)
    }),
  )
  for (const run of runsOf(isCut, loop)) {
    const its = cuts.filter(({ index }) => run.includes(index))
    if (run.length === 1) {
      inside[run[0]].notes.push(...its.map(({ note }) => note))
      continue
    }
    const begins = new Map<number, number>()
    let sec = 0
    for (const index of run) {
      begins.set(index, sec)
      sec += lengthOf(index)
    }
    const round = loop && run.length === places.length
    spans.push({
      ...{ startSec: places[run[0]].startSec, seconds: sec, held: [], round },
      notes: its
        .map(({ index, note }) => ({ ...note, atSec: note.atSec + (begins.get(index) ?? 0) }))
        .sort((a, b) => a.atSec - b.atSec),
    })
  }
  for (const each of inside) each.notes.sort((a, b) => a.atSec - b.atSec || a.note - b.note)
  return { inside, spans }
}

/**
 * The section a note is written in, and the note in seconds from where that
 * begins. A pickup stands at the end of the section before, and what of it comes
 * before the first beat of all at the end of the last. What a hand plays before
 * its section begins is struck where it does: the music can begin there.
 */
function placedIn(
  note: PlayedNote,
  timeline: Timeline,
  seconds: number,
): { index: number; note: PlayedNote } {
  const { places, beats } = timeline
  const beat = note.beat < -SAME ? note.beat + beats : note.beat
  let index = places.length - 1
  while (index > 0 && places[index].beat > beat + SAME) index -= 1
  const from = note.atSec - places[index].startSec
  // It may be played a round before or after where it is written.
  const written = timeline.secondsAt(beat) - places[index].startSec
  const at = from + Math.round((written - from) / seconds) * seconds
  const atSec = Math.max(0, at)
  const { durSec, ringsSec } = note
  return {
    index,
    note: {
      ...{ ...note, atSec, durSec: Math.max(SHORTEST_SEC, at + durSec - atSec) },
      ...(ringsSec !== undefined && { ringsSec: at + ringsSec - atSec }),
    },
  }
}

/** The places that follow on each other and of which `which` is true, over the end as well where they go `round`. */
function runsOf(which: readonly boolean[], round: boolean): number[][] {
  const runs: number[][] = []
  which.forEach((is, index) => {
    if (!is) return
    if (index > 0 && which[index - 1]) runs[runs.length - 1].push(index)
    else runs.push([index])
  })
  const last = runs.at(-1)
  if (round && runs.length > 1 && runs[0][0] === 0 && last?.at(-1) === which.length - 1) {
    runs.pop()
    runs[0] = [...last, ...runs[0]]
  }
  return runs
}

/** What a phrase of `lasts` seconds has of a span, where it has any. */
function shareOf(
  span: Span,
  { startSec }: PlacedSection,
  lasts: number,
  { loop }: Timeline,
  seconds: number,
): Share | undefined {
  const after = startSec - span.startSec
  const fromSec = after < -SAME && loop ? after + seconds : Math.max(0, after)
  const isBefore = after < -SAME && !loop
  if (isBefore || (!span.round && fromSec > span.seconds - RINGS_SEC)) return undefined
  return {
    ...{ span, fromSec },
    goesOn: span.round || fromSec + lasts < span.seconds - RINGS_SEC,
  }
}

const rounded = (value: number): number => Math.round(value / SAME)
/** How hard a note that is held is struck, as a name has it. */
const strikeOf = ({ gain = HELD_GAIN }: HeldNote): number => rounded(gain)

/**
 * What tells the sound of some parts in a phrase from every other, but for
 * where it stands in the piece, of which `isAlike` knows. Two phrases in which
 * they play the same way have the same one. How the next section moves what a
 * room has left of them is as it is at the first of them.
 */
export function soundOf(
  { seconds, place }: PlannedPhrase,
  parts: readonly PhrasePart[],
  { piece }: PlannedMusic,
): string {
  const until = (sec: number): number => rounded(Math.min(sec, seconds))
  /** Where a drum that another one ends is gone, also after the border: what comes there decides it. */
  const goneAt = (sec: number, fadeSec?: number): number[] | undefined =>
    fadeSec === undefined ? undefined : [sec, fadeSec].map(rounded)
  return JSON.stringify([
    piece.form.indexOf(place.section),
    parts.map(({ part, notes, held, shares }) => [
      part.name,
      notes.map(({ atSec, durSec, note, gain, slurred, goesOn, cut, fadeSec }) => [
        ...[rounded(atSec), until(atSec + durSec), note, rounded(gain), slurred, goesOn],
        cut && [cut.from, cut.to, cut.semitones].map(rounded),
        goneAt(atSec + durSec, fadeSec),
      ]),
      held.map((each) => [
        ...[each.note, until(each.durSec), strikeOf(each)],
        goneAt(each.durSec, each.fadeSec),
      ]),
      shares.map((share) => shareName(share, seconds, part)),
    ]),
  ])
}

/** What a phrase hears of a span, where it is in what goes round. */
function shareName({ span, fromSec, goesOn }: Share, seconds: number, part: PiecePart): unknown {
  const loop = loopIn(part.sound)
  const toSec = fromSec + seconds
  return [
    ...[fromSec < SAME && !span.round, goesOn],
    span.held.map((each) => {
      const { note, bpm, key } = each
      const plan = loop && planLoop(loop, bpm, key)
      const turn = plan && 'beats' in plan ? (plan.beats * 60) / bpm : Infinity
      return [note, bpm, key, placeIn(fromSec, turn), strikeOf(each)]
    }),
    span.notes.flatMap(({ atSec, durSec, gain, cut }) => {
      const [from, to] = [Math.max(atSec, fromSec), Math.min(atSec + durSec, toSec)]
      if (!cut || to - from < SAME) return []
      const speed = (cut.to - cut.from) / durSec
      const start = placeIn(cut.from + (from - atSec) * speed, cut.loop?.plan.beats ?? Infinity)
      return [[from - fromSec, to - fromSec, speed, gain, cut.semitones].map(rounded).concat(start)]
    }),
  ]
}

/** A place in something that begins again after `turn`, where a hair before its end is its start. */
function placeIn(at: number, turn: number): number {
  if (turn === Infinity) return rounded(at)
  return rounded(at - Math.floor(at / turn + SAME) * turn)
}
