// Which octave is meant. Makers count octaves in more than one way, and which of
// two a note is in is hard to hear, so one recording tells nothing. Where most
// of several are heard as many octaves from the notes they are said to be, the
// others are as well.

import { agreedOn, distanceInWords, type HeardAt } from '../formats/heard-notes'
import { SURE } from './even'
import { type Stroke } from './stroke'

/** So many at least have to agree. */
const AGREED = 2

/** A note that a recording is said to be, and the one that is heard in it. */
export interface SaidNote {
  readonly note: number
  readonly heard: Stroke['note'] | undefined
}

/**
 * How far recordings are heard from the notes they are said to be, in half
 * steps, and those that agree on it: 0 where most are heard as they are said to
 * be. Undefined where nothing tells it.
 */
export function octavesOff<Note extends SaidNote>(
  notes: readonly Note[],
): { readonly by: number; readonly those: readonly (Note & HeardAt)[] } | undefined {
  const all = notes.flatMap((one) =>
    one.heard && one.heard.sure >= SURE ? [{ ...one, off: one.heard.value - one.note }] : [],
  )
  const found = agreedOn(all, (by) => by % 12 === 0)
  return found.those.length >= AGREED && 2 * found.those.length > all.length ? found : undefined
}

/** `an octave over`, `2 octaves under`. */
export const octavesInWords = (by: number): string =>
  `${distanceInWords(by)} ${by > 0 ? 'over' : 'under'}`
