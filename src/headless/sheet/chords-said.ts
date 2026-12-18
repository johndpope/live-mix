// How the chords of a recording are laid, in words. A chord by its name can be
// any of its inversions, close or wide, and what is written beside it has to
// keep out of its way. So each is told note by note, in the brackets a piece
// has it in, and can be copied there as it is.

import { listedShort } from '../report/say'
import { CLEAR, namesOf, UNSURE_SAID } from './rows'
import { type SheetChord, type SheetNote, type SheetPart } from './types'

/** The most of them that are told. */
const MOST = 12

/** The notes of each chord of a part, once for each way it is laid. Nothing where it has none. */
export function laidSaid(part: SheetPart): string {
  const nameOf = namesOf(part, {})
  const laid = part.chords.flatMap((chord) => {
    const names = new Set(fullestOf(chord, part.notes).map(nameOf))
    const mark = chord.sure < CLEAR ? '?' : ''
    // One note at a time is a chord that is broken into them, and they are in its row.
    return names.size < 2 ? [] : [`${chord.symbol}${mark} [${[...names].join(' ')}]`]
  })
  if (laid.length === 0) return ''
  const told = `Its chords from the lowest note up: ${listedShort([...new Set(laid)], MOST)}.`
  return told.includes('?') ? `${told} ${UNSURE_SAID}` : told
}

/** What sounds of a chord at the first moment when the most of its notes do, the lowest first. */
function fullestOf(chord: SheetChord, notes: readonly SheetNote[]): SheetNote[] {
  const end = chord.atSec + chord.durSec
  const within = notes.filter(({ atSec, durSec }) => atSec < end && atSec + durSec > chord.atSec)
  const moments = within.map(({ atSec }) => Math.max(atSec, chord.atSec)).sort((a, b) => a - b)
  const most = moments.reduce<SheetNote[]>((best, sec) => {
    const its = within.filter(({ atSec, durSec }) => atSec <= sec && atSec + durSec > sec)
    return its.length > best.length ? its : best
  }, [])
  return most.sort((a, b) => a.note - b.note)
}
