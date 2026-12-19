// What a small speaker leaves of a piece. One like that of a phone plays next to
// nothing under 200 Hz. Of a bass it leaves what that has over its lowest
// partials, or whoever plays the same line further up, and of a beginning that is
// all bass it leaves nothing. That can be meant, so it is told and no more.

import { BANDS } from '../piece/bands'
import { type PlayedPart } from '../piece/perform'
import { groupOf } from '../piece/roles'
import { type HeardPiece, meanOf } from './heard'
import { median } from './median'
import { inDb } from './rounds'
import { type PartRows } from './rows'
import { rounded } from './say'
import { powerIn, sharesIn } from './strength'
import { type PartReport } from './types'

/** What such a speaker leaves, in Hz. Hats and a shaker lose nothing on it. */
const LEFT = sharesIn([200, Infinity])
/** A piece is as loud there as in its loudest tenth. */
const LOUD = 0.9

/** A bass is what plays under C3 in the middle of its notes. */
const BASS = 48
/** What it has down here lies too low for such a speaker, in Hz. */
const TOO_LOW = sharesIn([20, 250])
const WHOLE = TOO_LOW.map(() => 1)
/** Whoever strikes so much of its notes with it, an octave higher or two, plays the same line. */
const MOST = 0.5
const HIGHER = [12, 24]
/** Notes that begin within so many seconds of each other are struck together. */
const TOGETHER_SEC = 0.06

/** How strong each section is there beside the loudest tenth of the piece, in dB. */
export function smallIn({ measures: { bands }, places }: HeardPiece): number[] {
  const rows = Array.from({ length: bands.length / BANDS }, (_, row) =>
    powerIn(bands.subarray(row * BANDS, (row + 1) * BANDS), LEFT),
  )
  const loud = [...rows].sort((a, b) => a - b)[Math.floor(LOUD * rows.length)]
  return places.map(({ from, to }) => rounded(inDb(meanOf(rows, from, to)) - inDb(loud)))
}

/** How much of a bass lies too low for it, in per cent, and who plays its line higher. Nothing of what is no bass. */
export function bassIn(
  { part, bands }: PartRows,
  parts: readonly PartRows[],
): Pick<PartReport, 'low' | 'higher'> {
  const { notes } = part
  if (isDrum(part) || notes.length === 0 || median(notes.map(({ note }) => note)) >= BASS) return {}
  const higher = parts.flatMap(({ part: other }) => {
    const together = notes.filter(({ atSec, note }) =>
      other.notes.some(
        (its) => Math.abs(its.atSec - atSec) < TOGETHER_SEC && HIGHER.includes(its.note - note),
      ),
    )
    return !isDrum(other) && together.length >= MOST * notes.length ? [other.part.name] : []
  })
  return {
    low: Math.round((100 * powerIn(bands, TOO_LOW)) / powerIn(bands, WHOLE)),
    ...(higher.length > 0 && { higher }),
  }
}

const isDrum = ({ part: { role, sound } }: PlayedPart): boolean =>
  sound.drums !== undefined || groupOf(role) === 'drums'
