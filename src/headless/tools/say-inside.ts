// What the line of something that may be offered says of what was rejected in
// it: how many recordings of an instrument, or which instrument plays in a thing
// that comes with the package. Whoever takes one of these hears that part of it.
// And of a preset it says that they turned that down with effects behind it.

import { type LibraryEntry } from '../../library/types'
import { type CatalogueEntry } from '../catalogue'
import { amount, counted } from '../say'
import { madeOfIt } from './made-of'
import { playedBy, type Rejected } from './rejected'
import { partsSaid, turnedDownSaid } from './say-rejected'

/** How many recordings of an instrument were rejected. Nothing of all else. */
export function recordingsMark(entry: LibraryEntry, rejected: Rejected): string {
  const { length } = rejected.partsOut(entry)
  if (entry.type !== 'instrument' || length === 0) return ''
  const all = counted(playedBy(entry).length, 'recording')
  return `, ${amount(length)} of its ${all} ${length === 1 ? 'was' : 'were'} rejected`
}

/** Which instruments that were rejected play in something that comes with the package. Nothing of all else. */
export function insideMark(entry: CatalogueEntry, rejected: Rejected): string {
  const out = rejected.partsOut(entry)
  return out.length === 0 ? '' : ` It plays ${partsSaid({ out })}.`
}

/** What they turned down that is this preset with effects behind it. Nothing of all else. */
export async function behindMark(entry: CatalogueEntry, rejected: Rejected): Promise<string> {
  const made = await madeOfIt(entry, rejected)
  // The line of a preset ends with its figures, and no sentence.
  return made ? `${entry.preset === undefined ? '' : '.'} They ${turnedDownSaid(made)}.` : ''
}
