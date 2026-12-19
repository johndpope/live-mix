// What the line of something that may be offered says of what was rejected in
// it: how many recordings of an instrument, how many takes of what was made here,
// or which instrument plays in a thing that comes with the package. Whoever takes
// one of these hears that part of it. And of a preset it says that they turned
// that down with effects behind it.

import { type LibraryEntry } from '../../library/types'
import { type CatalogueEntry } from '../catalogue'
import { amount, counted } from '../say'
import { type ToolHost } from './host'
import { playedBy } from './library'
import { madeOfIt } from './made-of'
import { type Rejected } from './rejected'
import { partsOut } from './rejected-parts'
import { partsSaid, turnedDownSaid } from './say-rejected'
import { type Offered } from './sound-names'

/** `, 1 of its 3 takes was rejected`: how many of its parts were. Nothing where none was. */
const someMark = (count: number, of: string): string =>
  count === 0 ? '' : `, ${amount(count)} of its ${of} ${count === 1 ? 'was' : 'were'} rejected`

/** How many recordings of an instrument were rejected. Nothing of all else. */
export const recordingsMark = (entry: LibraryEntry, rejected: Rejected): string =>
  entry.type === 'instrument'
    ? someMark(rejected.partsOut(entry).length, counted(playedBy(entry).length, 'recording'))
    : ''

/** How many takes of something that was made here were rejected. */
export async function takesMark(
  its: Offered,
  rejected: Rejected,
  works: ToolHost['works'],
): Promise<string> {
  const { out, left = [] } = await partsOut(its, rejected, { works })
  return someMark(out.length, counted(out.length + left.length, 'take'))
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
