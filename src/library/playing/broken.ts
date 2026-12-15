// Where the wave of a note does not go on as it did.
//
// A note that is held is one wave, over and over. Where the same note is
// struck again the pitch stays, and the new wave does not fit on the old one.
// So the wave before a moment is laid on the wave some whole periods after it,
// and how much of the one is missing in the other is what is told.

import { type Ground, HOP_SEC } from './ground'
import { hzOf } from './pitches'

/** The wave is laid on itself at so many places in a moment, and the worst of them counts. */
const PLACES = 2
/** The least that two stretches of the wave are long, and lie apart. */
const STRETCH_SEC = 0.012
/** The pitch there is known to this share of itself. */
const MOVES = 0.015
/** So many samples are enough to lay one on the other. */
const ENOUGH = 400

/** The log of what is missing where nothing sounds: less than it is anywhere else. */
const WHOLE = -9

/**
 * How badly the wave goes on at each moment, as the log of what is missing:
 * from -7 to 0. `track` is the pitch at each moment, and 0 in a rest: a vibrato
 * takes it half a semitone from its note and back, and the wave with it.
 */
export function brokenOf(ground: Ground, track: Float32Array): Float32Array {
  const out = new Float32Array(ground.hops).fill(WHOLE)
  track.forEach((note, h) => {
    if (note <= 0) return
    for (let place = 0; place < PLACES; place += 1) {
      const at = (h + place / PLACES) * HOP_SEC * ground.rate
      out[h] = Math.max(out[h], missingAt(ground, at, ground.rate / hzOf(note)))
    }
  })
  return out
}

/** The log of how much of the wave before a place is not in the wave after it. */
function missingAt({ samples, rate, round }: Ground, at: number, period: number): number {
  const count = samples.length
  const read = (i: number): number => {
    if (i >= 0 && i < count) return samples[i]
    return round && count > 0 ? samples[((i % count) + count) % count] : 0
  }
  const least = STRETCH_SEC * rate
  const length = Math.round(Math.max(least, 2 * period))
  const apart = Math.round(Math.max(1, (length + Math.max(least, period)) / period)) * period
  // Low notes are read at every other sample or fewer: their partials leave room for it.
  const by = Math.max(1, Math.floor(length / ENOUGH))
  const start = Math.round(at - apart / 2 - length / 2)
  let before = 0
  for (let i = 0; i < length; i += by) before += read(start + i) ** 2
  let best = 0
  for (let lag = Math.floor(apart * (1 - MOVES)); lag <= Math.ceil(apart * (1 + MOVES)); lag += 1) {
    let both = 0
    let after = 0
    for (let i = 0; i < length; i += by) {
      const value = read(start + i + lag)
      both += read(start + i) * value
      after += value * value
    }
    best = Math.max(best, both / Math.sqrt(before * after + 1e-18))
  }
  return Math.log(1.001 - best)
}
