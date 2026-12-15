// Which note of a part carries it. A player does not play every note of a
// chord alike: one of them is the line a listener follows, and the rest stand
// under it. Which one that is, is a fact of the part. In a right hand it is the
// highest note, in a bass the lowest, and in a kit no note carries at all.

import { momentOf } from '../feel'
import { type PerformedNote, type PerformingContext } from './types'

/** Notes struck for one beat, from the lowest note to the highest. */
export interface Stroke<T extends PerformedNote = PerformedNote> {
  /** The beat they are written on. */
  readonly beat: number
  readonly notes: readonly T[]
  /** Which of them carries the line: its place in `notes`. -1 where none does. */
  readonly carries: number
}

/** Which end of a chord carries the line, by what the part is in the mix. */
export type Carrier = 'top' | 'bottom' | 'none'

/** The roles whose lowest note is the one a listener follows. */
const FROM_BELOW = ['bass', 'sub', 'low']

/** What carries a part: nothing in a kit, the lowest note of a bass, the highest of the rest. */
export function carrierOf({ role, drums }: Pick<PerformingContext, 'role' | 'drums'>): Carrier {
  if (drums) return 'none'
  return FROM_BELOW.some((low) => role === low || role.endsWith(`-${low}`)) ? 'bottom' : 'top'
}

/**
 * The strokes of a part, in the order they are written. Notes written on one
 * beat are one stroke, whatever sum that beat came from, and inside it they
 * stand from the lowest note to the highest.
 */
export function strokesOf<T extends PerformedNote>(
  notes: readonly T[],
  carrier: Carrier,
): Stroke<T>[] {
  const byBeat = new Map<number, T[]>()
  for (const note of notes) {
    const moment = momentOf(note.beat)
    byBeat.set(moment, [...(byBeat.get(moment) ?? []), note])
  }
  return [...byBeat]
    .sort(([a], [b]) => a - b)
    .map(([, together]) => {
      const sorted = [...together].sort((a, b) => a.note - b.note || a.gain - b.gain)
      const carries = carrier === 'none' ? -1 : carrier === 'top' ? sorted.length - 1 : 0
      return { beat: sorted[0].beat, notes: sorted, carries }
    })
}

/** The note of a stroke that carries the line, where one does. */
export const carrying = <T extends PerformedNote>({ notes, carries }: Stroke<T>): T | undefined =>
  carries < 0 ? undefined : notes[carries]

/** How many notes of a stroke stand under the one that carries it. */
export const underOf = (stroke: Stroke<PerformedNote>): number =>
  stroke.carries < 0 ? stroke.notes.length : stroke.notes.length - 1
