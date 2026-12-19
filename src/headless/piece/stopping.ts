// Drums that end each other. The two plates of a hat are one thing, so a closed
// one ends the open one before it, and the file of a kit says which drums do
// that. A drum that others stop sounds until the first of those is struck after
// it, as both of them are played, and else for all of its recording. One that is
// held, or goes round in its recording, is let go as it is written and is gone by
// then. Parts that play the same kit are one machine, whatever each strikes of it.

import { type Piece, type PiecePart, type Stop } from './format'
import { type Course, coursesOf, pathOf, valueOver } from './lanes'
import { controlsOf } from './pedal'
import { type HeldNote, type PlayedNote, type PlayedPart } from './perform'
import { inRounds, placeAt } from './ringing'
import { SHORTEST_SEC } from './slurs'
import { STOCK_DEVICES } from './sounds'
import { type Timeline } from './timeline'

/** What is struck at a time, and the beat of the piece that it is written on. */
interface Stroke {
  readonly atSec: number
  readonly note: number
  readonly beat: number
}

/** Two beats no further apart than this are one. */
const NEAR = 1e-6
/** The rounds in which something can be struck next after a stroke near one end of a piece that loops. */
const LAPS = [-1, 0, 1, 2]

/**
 * What each part plays, with every drum that others stop as long as they leave it.
 * A part with none is as it was. All of it comes again after `lapSec`, where it is
 * played round and round.
 */
export function stopped(
  parts: readonly PlayedPart[],
  piece: Piece,
  timeline: Timeline,
  lapSec = timeline.loop ? timeline.seconds : undefined,
): PlayedPart[] {
  if (parts.every(({ part }) => !part.sound.stops)) return [...parts]
  const courses = coursesOf(piece, timeline, STOCK_DEVICES)
  /** What is struck of each kit, by whichever part. */
  const struck = new Map<string, Stroke[]>()
  for (const { part, notes, held } of parts) {
    const { id, stops } = part.sound
    if (!stops) continue
    const all = struck.get(id) ?? []
    struck.set(id, all)
    for (const note of notes) all.push(note)
    // What is held all the way round was never struck.
    for (const note of held) if (!note.round) all.push(strokeOf(note, timeline))
  }
  const kits = new Map([...struck].map(([id, all]) => [id, endsIn(all, lapSec)] as const))
  return parts.map((played) => {
    const { stops, id } = played.part.sound
    const endOf = kits.get(id)
    if (!stops || !endOf) return played
    const longer = slowestIn(played.part, courses)
    const letsGoIn = releaseIn(played.part, courses, timeline)
    return {
      ...played,
      notes: played.notes.map((note) => {
        const stop = stops.get(note.note)
        if (!stop) return note
        const endSec = endOf(note, stop)
        // One that goes round has no end of its own, and is let go.
        return stop.wholeSec === Infinity
          ? letGoBy(note, stop, endSec, letsGoIn)
          : leftBy(note, stop, endSec, stop.wholeSec * longer)
      }),
      held: played.held.map((note) => {
        const stop = note.round ? undefined : stops.get(note.note)
        if (!stop) return note
        return letGoBy(note, stop, endOf(strokeOf(note, timeline), stop), letsGoIn)
      }),
    }
  })
}

/** What is held is struck where it begins. */
const strokeOf = ({ atSec, note }: HeldNote, timeline: Timeline): Stroke => ({
  ...{ atSec, note },
  beat: timeline.beatAt(atSec),
})

/** When a stroke is ended by another one of its kit. Never, where nothing ends it. */
type EndOf = (stroke: Stroke, stop: Stop) => number

/** Finds what ends a stroke among all that are struck of its kit. */
function endsIn(strokes: readonly Stroke[], lapSec: number | undefined): EndOf {
  /** The strokes of each drum, one after the other. */
  const drums = new Map<number, Stroke[]>()
  for (const each of inRounds(strokes, lapSec, LAPS).sort((a, b) => a.atSec - b.atSec)) {
    const its = drums.get(each.note)
    if (its) its.push(each)
    else drums.set(each.note, [each])
  }
  /** Whether both are written for the same moment, so that neither was there before the other: a hand can part them. */
  const isTogether = (one: Stroke, other: Stroke): boolean =>
    Math.abs(one.beat - other.beat) < NEAR &&
    // The same moment a round later is another one.
    (lapSec === undefined || other.atSec - one.atSec < lapSec / 2)
  return (stroke, { by }) => {
    let endSec = Infinity
    for (const note of by) {
      const its = drums.get(note) ?? []
      let next = placeAt(its, stroke.atSec + SHORTEST_SEC) + 1
      while (next < its.length && isTogether(stroke, its[next])) next += 1
      if (next < its.length) endSec = Math.min(endSec, its[next].atSec)
    }
    return endSec
  }
}

/** A drum that others stop, for as long as they leave it: until a second, and else for all of its recording. */
function leftBy<N extends PlayedNote | HeldNote>(
  { ringsSec: _, ...note }: N,
  { fadeSec }: Stop,
  endSec: number,
  wholeSec: number,
): N {
  const durSec = Math.max(SHORTEST_SEC, Math.min(endSec - note.atSec, wholeSec))
  return { ...note, durSec, fadeSec } as N
}

/**
 * One that is let go as it is written, unless another one ends it before that.
 * What still sounds of it when the other is struck later has to be gone by then, so
 * it goes faster than the rest of its part. It takes one of a few times for that:
 * what goes in another time takes another sampler.
 */
function letGoBy<N extends PlayedNote | HeldNote>(
  note: N,
  stop: Stop,
  endSec: number,
  letsGoIn: (sec: number) => number,
): N {
  const { ringsSec = note.durSec } = note
  const letGoSec = note.atSec + ringsSec
  if (endSec < letGoSec) return leftBy(note, stop, endSec, Infinity)
  const { fadeSec } = stop
  const hasSec = endSec - letGoSec + fadeSec
  if (letsGoIn(letGoSec) <= hasSec) return note
  return { ...note, fadeSec: fadeSec * 2 ** Math.floor(Math.log2(hasSec / fadeSec)) }
}

/** Whether a piece moves how long a part takes to let a note go. */
export const movesRelease = (name: string, courses: readonly Course[]): boolean =>
  courses.some(
    ({ target }) =>
      target.kind === 'control' &&
      target.of === name &&
      target.device === 0 &&
      target.control === 'release',
  )

/** How long a part takes to let a note go at each second, where that is 60 dB down. */
export function releaseIn(
  { name, sound: { plays } }: PiecePart,
  courses: readonly Course[],
  { loop, seconds }: Timeline,
): (sec: number) => number {
  const { release = 0 } = plays.kind === 'instrument' ? controlsOf(plays) : {}
  const target = { kind: 'control', of: name, device: 0, control: 'release' } as const
  return valueOver(courses, target, release, loop ? seconds : undefined)
}

/** How many times as long as it was recorded a part plays its recordings at most: tuned down they go by more slowly. */
function slowestIn({ name, sound: { plays } }: PiecePart, courses: readonly Course[]): number {
  if (plays.kind !== 'instrument') return 1
  const { tune = 0, fine = 0 } = controlsOf(plays)
  const lowest = (control: string, set: number): number => {
    const target = { kind: 'control', of: name, device: 0, control } as const
    const { base, points } = pathOf(courses, target, set)
    return points.reduce((least, { value }) => Math.min(least, value), base)
  }
  return 2 ** (-(lowest('tune', tune) + lowest('fine', fine) / 100) / 12)
}
