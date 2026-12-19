// What the hits of a recording say of the beat, for whoever is about to use
// it. A loop goes straight, swings or goes in triplets, and next to one that
// goes otherwise it stumbles. A take that nobody gave a tempo keeps one of its
// own, or none. And beside the beat of a piece either is as late each time,
// astray, or goes from one side of it to the other. A report says the same of
// a take that a drum plays under, but only once the piece is made.

import { goesHow } from '../music/off-beats'
import { ownBeat } from '../music/own-beat'
import { behindSaid, driftOf, isAstray, slowerSaid, STRAYS, strayingOf } from '../report/straying'
import { amount, counted } from '../say'

/** Fewer hits than this say nothing of how somebody plays. */
const FEWEST = 8
/** What is said of hits that stray. How loud each of them is, nobody knows here, and an echo comes back in a time of its own. */
const STUMBLES = ', which stumbles beside a drum unless some of them are an echo'
/** What the parts of a beat are called, by how many there are. */
const PARTS: Readonly<Record<number, string>> = {
  ...{ 3: 'triplets', 4: 'sixteenths', 5: 'fifths of a beat', 6: 'sixths of a beat' },
}

/** How many beats a loop holds in the piece, and how long they last in the recording. */
interface Placed {
  readonly beats?: number
  readonly seconds?: number
}

/**
 * The lines that say it, where there is something to say. What has no beats,
 * or a loop of which nobody knows how many, has its own beat looked for. In a
 * piece it begins on one of the beats there.
 */
export function besideBeat(
  onsetsSec: readonly number[],
  bpm: number | undefined,
  { beats = Infinity, seconds = 0 }: Placed = {},
): string[] {
  const own = beats < Infinity ? goesSaid(onsetsSec, beats, seconds) : ownSaid(onsetsSec)
  return [...own, ...(bpm === undefined ? [] : besideSaid(onsetsSec, bpm, beats, seconds))]
}

/** How a loop goes by its own beats. */
function goesSaid(onsetsSec: readonly number[], beats: number, seconds: number): string[] {
  const goes = goesHow(onsetsSec.map((sec) => (sec * beats) / seconds).filter((on) => on < beats))
  if (!goes) return []
  if (goes.how === 'swung') {
    const { swing, grid } = goes
    return [`goes: swung, as "feel": {"swing": ${swing}, "grid": ${grid}} swings what is written`]
  }
  return [`goes: ${goes.how === 'triplets' ? 'in triplets' : 'straight'}`]
}

/** The beat of a take by itself. It is told as it was heard, and nothing goes by it. */
function ownSaid(onsetsSec: readonly number[]): string[] {
  const own = ownBeat(onsetsSec)
  if (!own) return []
  const [bpm, slowest, fastest] = [own.bpm, own.slowest, own.fastest].map((each) => each.toFixed(1))
  const [within, strays] = [own.within, own.strays].map(Math.round)
  const hits = `nine of ten of its ${counted(own.strokes.length, 'hit')}`
  if (!own.keeps) {
    return [`keeps no beat of its own: at the best, at ${bpm} BPM, ${hits} within ${within} ms`]
  }
  const parts = own.parts === 3 ? ' in triplets' : ''
  // What stays near the beat around it and not to an even one goes faster and slower.
  return strays > STRAYS && strays > 2 * within
    ? [
        `keeps a beat of its own that wanders: ${bpm} BPM${parts} on the whole and from ${slowest} to ${fastest}, ${hits} within ${within} ms of the beat around them`,
      ]
    : [`keeps a beat of its own: ${bpm} BPM${parts}, ${hits} within ${strays} ms`]
}

/** How the hits lie against the beat of a piece. */
function besideSaid(
  onsetsSec: readonly number[],
  bpm: number,
  beats: number,
  seconds: number,
): string[] {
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
