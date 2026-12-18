// What the line of something that may be offered says of what was rejected in
// it: how many recordings of an instrument, or which instrument plays in a thing
// that comes with the package. Whoever takes one of these hears that part of it.

import { type LibraryEntry } from '../../library/types'
import { type CatalogueEntry } from '../catalogue'
import { amount, counted } from '../say'
import { playedBy, type Rejected } from './rejected'
import { partsSaid } from './say-rejected'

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
