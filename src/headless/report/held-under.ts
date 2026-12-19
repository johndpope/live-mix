// Whether a note is still held when a space gives it back. A sound that dies
// away is over, however long its key is held, and what a room gives back of it
// half a second later stands by itself. An organ, a drone or a bowed string goes
// on as it was. What comes back under that is the same note once more, and is
// late for nobody. It is late once another note is played, or none.

import { HOP_SEC } from '../piece/series'
import { type PartRows } from './rows'

/** A sound goes on where it has this much of itself half a second later, in dB, */
const KEEPS = -3
const LATER = 5
/** in all of its places but so many: a swell or a tremolo dips now and then. */
const BUT = 1 / 4
/** What strikes as short as this is over before it can be told, in places of a tenth of a second. */
const FEW = 5

/** How much of what a part plays in a tenth of a second is still held so many of them later, from 0 to 1. */
export type StillHeld = (row: number, later: number) => number

const NOTHING: StillHeld = () => 0

/** The same for one part of a piece of so many tenths of a second, whose sound may go on or die away. */
export function stillHeld(
  { part, made }: Pick<PartRows, 'part' | 'made'>,
  hops: number,
  round: boolean,
): StillHeld {
  const notes = [...part.notes, ...part.held]
  // A piece of a recording has no key that says when what is in it changes.
  if (part.part.sound.drums || part.notes.some(({ cut }) => cut)) return NOTHING
  const begins = new Uint8Array(hops)
  const keys = new Map<number, Uint8Array>()
  for (const { atSec, durSec, ringsSec = durSec, note } of notes) {
    const its = keys.get(note) ?? new Uint8Array(hops)
    keys.set(note, its)
    const [from, to] = [atSec, atSec + Math.max(durSec, ringsSec)].map(rowAt)
    for (let row = Math.max(0, from); row < to && (round || row < hops); row += 1) {
      its[row % hops] = 1
      if (row === from) begins[row % hops] = 1
    }
  }
  const runs = [...keys.values()].map((its) => runsIn(its, round))
  if (!goesOn(made, runs, begins)) return NOTHING
  return (row, later) => {
    let [now, still] = [0, 0]
    for (const run of runs) {
      if (run[row] > 0) now += 1
      if (run[row] > later) still += 1
    }
    return now > 0 ? still / now : 0
  }
}

const rowAt = (sec: number): number => Math.round(sec / HOP_SEC)

/** For how many tenths of a second a key is held on from each. */
function runsIn(its: Uint8Array, round: boolean): Uint32Array {
  const runs = new Uint32Array(its.length)
  let run = 0
  // One that goes round is held on over its end.
  for (let at = (round ? 2 : 1) * its.length - 1; at >= 0; at -= 1) {
    run = its[at % its.length] ? run + 1 : 0
    runs[at % its.length] = run
  }
  return runs
}

/** Whether a sound is as strong half a second later, where the same keys are held and none is struck. */
function goesOn(made: Float64Array, runs: readonly Uint32Array[], begins: Uint8Array): boolean {
  const falls: number[] = []
  for (let row = 1; row + LATER < begins.length; row += 1) {
    const held = runs.filter((run) => run[row] > 0)
    const isStill =
      held.length > 0 &&
      held.every((run) => run[row] > LATER) &&
      begins.subarray(row - 1, row + LATER + 1).every((begun) => begun === 0)
    if (isStill && made[row] > 0) falls.push(10 * Math.log10(made[row + LATER] / made[row]))
  }
  if (falls.length < FEW) return false
  falls.sort((a, b) => a - b)
  return falls[Math.floor(falls.length * BUT)] >= KEEPS
}
