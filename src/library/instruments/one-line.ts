// The line in what was read of a recording. One bow or one breath can be read as
// several notes at once: the room hums under it, or an overtone stands out like a
// note of its own, or the room is read as a low note before a soft one is there.
// In chords two notes that do not go together sound for a large part of the time,
// and there they do for next to none of it.

import { type NoteHeard, type Playing } from '../playing'
import { median } from './sentences'

/** In a line two notes that are no overtones of each other sound for no more than this share of the time: one runs into the next. */
const TOGETHER = 0.15
/** A tone is an overtone of another where it is so near to a whole number of times as fast. */
const NEAR = 0.03
/** A note that lies in one that counts for more, for more than this share of itself, is no note of the line. */
const INSIDE = 0.5
/** One that lies so many half steps under the middle one of them all is none either. */
const UNDER = 30

/** The notes of the one voice that a recording has. Undefined where it has several, or none. */
export function lineOf({
  kind,
  notes,
}: Pick<Playing, 'kind' | 'notes'>): readonly NoteHeard[] | undefined {
  if (kind === 'line') return notes
  if (kind !== 'chords' || togetherIn(notes) > TOGETHER) return undefined
  const line: NoteHeard[] = []
  const worth = (one: NoteHeard): number => (one.endSec - one.atSec) * one.sure
  for (const one of [...notes].sort((a, b) => worth(b) - worth(a))) {
    const inside = line.reduce((sum, other) => sum + sharedBy(one, other), 0)
    if (inside <= INSIDE * (one.endSec - one.atSec)) line.push(one)
  }
  const middle = median(line.map(({ note }) => note))
  return line.filter(({ note }) => note > middle - UNDER).sort((a, b) => a.atSec - b.atSec)
}

/** For which share of the time that anything sounds two notes do that are no overtones of each other. */
function togetherIn(notes: readonly NoteHeard[]): number {
  const edges = notes.flatMap(({ atSec, endSec }) => [atSec, endSec]).sort((a, b) => a - b)
  let [together, all] = [0, 0]
  edges.slice(1).forEach((to, i) => {
    const from = edges[i]
    const those = notes.filter(({ atSec, endSec }) => atSec <= from && endSec >= to)
    if (to === from || those.length === 0) return
    all += to - from
    const low = Math.min(...those.map(({ note }) => note))
    if (!those.every(({ note }) => isOvertone(note - low))) together += to - from
  })
  return all > 0 ? together / all : 0
}

/** Whether a tone so many half steps over another is one of its overtones. */
function isOvertone(halfSteps: number): boolean {
  const times = 2 ** (halfSteps / 12)
  return Math.abs(times - Math.round(times)) < NEAR * times
}

/** For how many seconds two notes sound at once. */
const sharedBy = (one: NoteHeard, other: NoteHeard): number =>
  Math.max(0, Math.min(one.endSec, other.endSec) - Math.max(one.atSec, other.atSec))
