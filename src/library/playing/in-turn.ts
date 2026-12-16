// A chord that is broken into its notes, one after another.
//
// Each note is struck alone and rings on under the next ones. So the lowest
// note that sounds and the highest are the same notes, only found at other
// moments, and told as two voices they read as two things that are played. What
// both voices found is one note, and what only one of them found lies between.
// Held against 21 broken chords, the two together had 92 of a hundred written
// notes, and 95 of a hundred of theirs were right.

import { type NoteHeard } from './types'
import { type VoiceNote } from './voices'

/** Notes that begin this near to each other are struck together. */
const TOGETHER_SEC = 0.06
/** No more than this share of the notes of a broken chord are struck together with another. */
const STRUCK_TOGETHER = 0.3
/** At least this share of them come as long after the one before as most do, to within a quarter of it. */
const IN_STEP = 0.55
const STEP_OFF = 0.25
/** At least this share of what the two voices have is in both. */
const IN_BOTH = 0.2
/** A chord is broken into so many notes at least. */
const TO_A_CHORD = 3
/** What is less likely struck than this is a note that rings on, found where another ends. */
const LEAST_STRUCK = 0.5

/**
 * The notes of the lowest and the highest voice as one row, where they are
 * `chords` broken into their notes, or nothing where they are two voices.
 * `notes` are in the order they begin.
 */
export function inTurn(notes: readonly VoiceNote[], chords: number): NoteHeard[] | undefined {
  const found: { its: VoiceNote; twice: boolean }[] = []
  for (const note of notes) {
    const twin = found.find(
      ({ its, twice }) =>
        !twice &&
        its.voice !== note.voice &&
        its.note === note.note &&
        its.endSec > note.atSec - TOGETHER_SEC,
    )
    if (!twin) {
      found.push({ its: note, twice: false })
      continue
    }
    const { its } = twin
    const endSec = Math.max(its.endSec, note.endSec)
    twin.its = { ...its, endSec, struck: Math.max(its.struck, note.struck) }
    twin.twice = true
  }
  const both = 2 * found.filter(({ twice }) => twice).length
  const row = found.flatMap(({ its }) => (its.struck >= LEAST_STRUCK ? [its] : []))
  const beside = (i: number, other: number): boolean =>
    Math.abs((row[other]?.atSec ?? Infinity) - row[i].atSec) < TOGETHER_SEC
  const together = row.filter((_, i) => beside(i, i - 1) || beside(i, i + 1)).length
  const steps = row.slice(1).map(({ atSec }, i) => atSec - row[i].atSec)
  const step = [...steps].sort((a, b) => a - b)[steps.length >> 1] ?? 0
  const inStep = steps.filter((each) => Math.abs(each - step) <= STEP_OFF * step).length
  if (
    row.length < TO_A_CHORD * chords ||
    together > STRUCK_TOGETHER * row.length ||
    inStep < IN_STEP * steps.length ||
    both < IN_BOTH * notes.length
  ) {
    return undefined
  }
  return row.map(({ voice: _, struck, ...note }) => ({ ...note, sure: struck }))
}
