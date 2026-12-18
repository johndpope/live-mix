// How the hits of a recording lie against the beat of a piece, for whoever is
// about to use it there: as late each time, astray, or going from one side of
// the beat to the other. A report says the same of a take that a drum plays
// under, but only once the piece is made.

import { behindSaid, driftOf, isAstray, slowerSaid, strayingOf } from '../report/straying'
import { amount, counted } from '../say'

/** Fewer hits than this say nothing of how somebody plays. */
const FEWEST = 8
/** What is said of hits that stray. How loud each of them is, nobody knows here, and an echo comes back in a time of its own. */
const STUMBLES = ', which stumbles beside a drum unless some of them are an echo'
/** What the parts of a beat are called, by how many there are. */
const PARTS: Readonly<Record<number, string>> = {
  ...{ 3: 'triplets', 4: 'sixteenths', 5: 'fifths of a beat', 6: 'sixths of a beat' },
}

/**
 * The line that says it, where there is one. `placed` is how many beats a loop
 * holds in the piece and how long they last in the recording. One with no
 * beats of its own begins on one of the piece.
 */
export function besideBeat(
  onsetsSec: readonly number[],
  bpm: number | undefined,
  { beats = Infinity, seconds = 0 }: { readonly beats?: number; readonly seconds?: number } = {},
): string[] {
  if (bpm === undefined) return []
  const beatMs = 60_000 / bpm
  const aSec = beats < Infinity ? beats / seconds : 1000 / beatMs
  const on = onsetsSec.map((sec) => sec * aSec).filter((beat) => beat < beats)
  const straying = strayingOf(on.map((beat) => ({ beat, beatMs, from: beat })))
  const { parts, middle, spread, strokes } = straying
  if (strokes.length < FEWEST) return []
  const drift = driftOf(straying, beatMs)
  const said = drift
    ? `go from ${behindSaid(drift.from, 'the beat')} at its start to ${behindSaid(drift.to, 'it')} at its end, so it is ${slowerSaid(drift)}`
    : `are ${behindSaid(middle, `the ${PARTS[parts]}`)} on the whole, with ${Math.round(spread)} ms between the early ones and the late ones${isAstray(straying) ? STUMBLES : ''}`
  return [`beside the beat at ${amount(bpm)} BPM: its ${counted(strokes.length, 'hit')} ${said}`]
}
