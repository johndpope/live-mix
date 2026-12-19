// Which note of a part carries it. A player does not play every note of a
// chord alike: one of them is the line a listener follows, and the rest stand
// under it. Which one that is, is a fact of the part. In a right hand it is the
// highest note, in a bass the lowest, and in a kit no note carries at all.
//
// A line goes on for as long as its note is held. What is struck under that
// while it sounds is no line of its own, though it is the highest of its
// stroke: it is what the left hand does while the right one holds a note. In
// the melodies of four pieces that were marked by hand the highest note of each
// stroke took 139 notes of the accompaniment for the tune. This takes 4, and
// finds 507 of the 515 that are the tune.

import { momentOf } from '../feel'
import { type PlayerAt, type StruckAt } from './types'

/** Notes struck for one beat, from the lowest note to the highest. */
export interface Stroke<T extends StruckAt = StruckAt> {
  /** The beat they are written on. */
  readonly beat: number
  readonly notes: readonly T[]
  /** Which of them carries the line: its place in `notes`. -1 where none does, as under one that is still held. */
  readonly carries: number
}

/** Which end of a chord carries the line, by what the part is in the mix. */
export type Carrier = 'top' | 'bottom' | 'none'

/** The roles whose lowest note is the one a listener follows. */
const FROM_BELOW = ['bass', 'sub', 'low']
/** A note that is held for less than this once the next is struck is let go for it: two of them stray from each other by no more. */
const LET_GO_SEC = 0.06

/** What carries a part: nothing in a kit, the lowest note of a bass, the highest of the rest. */
export function carrierOf({ role, drums }: Pick<PlayerAt, 'role' | 'drums'>): Carrier {
  if (drums) return 'none'
  return FROM_BELOW.some((low) => role === low || role.endsWith(`-${low}`)) ? 'bottom' : 'top'
}

/**
 * The strokes of a part, in the order they are written. Notes written on one
 * beat are one stroke, whatever sum that beat came from, and inside it they
 * stand from the lowest note to the highest.
 */
export function strokesOf<T extends StruckAt>(notes: readonly T[], carrier: Carrier): Stroke<T>[] {
  const byBeat = new Map<number, T[]>()
  for (const note of notes) {
    const moment = momentOf(note.beat)
    byBeat.set(moment, [...(byBeat.get(moment) ?? []), note])
  }
  /** The note that carried last. */
  let line: T | undefined
  return [...byBeat]
    .sort(([a], [b]) => a - b)
    .map(([, together]) => {
      const sorted = [...together].sort((a, b) => a.note - b.note || a.gain - b.gain)
      const end = carrier === 'top' ? sorted.length - 1 : 0
      const goesOn = line !== undefined && isBehind(sorted[end], line, carrier)
      const carries = carrier === 'none' || goesOn ? -1 : end
      if (carries >= 0) line = sorted[carries]
      return { beat: sorted[0].beat, notes: sorted, carries }
    })
}

/**
 * Whether a note is struck under one that carries, or over it in a bass, while that one is
 * still held: for no longer than it is written, whatever holds it on over the next.
 */
const isBehind = (own: StruckAt, line: StruckAt, carrier: Carrier): boolean =>
  (carrier === 'top' ? own.note < line.note : own.note > line.note) &&
  line.atSec + Math.min(line.durSec, line.writtenSec ?? Infinity) > own.atSec + LET_GO_SEC

/** The note of a stroke that carries the line, where one does. */
export const carrying = <T extends StruckAt>({ notes, carries }: Stroke<T>): T | undefined =>
  carries < 0 ? undefined : notes[carries]
