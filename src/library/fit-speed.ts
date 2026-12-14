// A loop read faster or slower, its pitch moving with it: how a loop that is
// within half a percent of the piece is brought to its length, and the first
// half of a change of key.
//
// It is read with the package's resampler, which wants two whole rates and
// works out a set of weights for every step of the second. A loop's old and new
// lengths would do for rates and take hundreds of megabytes, so smaller ones
// are found for it. What they make has to be a whole number of frames, since a
// part of a frame over is a step where the loop's end meets its start. And the
// resampler hears silence about what it is given, so it is given the loop with
// its own other end on each side.

import { resample } from '../separation/resample'
import { around } from './fit-round'

/** Frames of the loop's other end on each side, for each frame made: more than the resampler looks at. */
const BESIDE = 64
/** The largest rate: some 3 MB of weights. */
const LARGEST_RATE = 4096
/** How far a change of key may be off: half a cent. */
const SAME_PITCH = 0.0003

interface Rates {
  readonly from: number
  readonly to: number
}

/** The first `frames` of `x`, which goes round, read so that `from` frames make `to`. */
function read(x: Float32Array, frames: number, { from, to }: Rates): Float32Array {
  const beside = Math.ceil(BESIDE * Math.max(1, from / to))
  // Whole turns of the two rates, so that what is dropped again is a whole number of frames.
  const turns = Math.ceil(beside / from)
  const before = turns * from
  const round = new Float32Array(before + frames + beside)
  for (let i = 0; i < round.length; i += 1) round[i] = x[around(i - before, x.length)]
  const dropped = turns * to
  return resample(round, from, to, dropped + Math.round((frames * to) / from)).slice(dropped)
}

/**
 * A loop made `frames` long, which is not far from what it was. Every so many
 * frames it gains one or loses one, until it has as many as it was to have, and
 * what is left of it then stays as it is.
 */
export function atLength(audio: readonly Float32Array[], frames: number): Float32Array[] {
  const length = audio[0].length
  const turns = Math.abs(frames - length)
  if (turns === 0) return audio.map((x) => x.slice())
  const from = Math.min(LARGEST_RATE, Math.floor(length / turns))
  const to = from + Math.sign(frames - length)
  return audio.map((x) => {
    const y = new Float32Array(frames)
    y.set(read(x, turns * from, { from, to }))
    y.set(x.subarray(turns * from), turns * to)
    return y
  })
}

/** A loop moved by `semitones`, and shorter or longer by as much. */
export function atPitch(
  audio: readonly Float32Array[],
  semitones: number,
): readonly Float32Array[] {
  if (semitones === 0) return audio
  const length = audio[0].length
  const goal = 2 ** (-semitones / 12)
  let best: Rates = { from: 1, to: 1 }
  let least = Infinity
  for (let from = 1; from <= LARGEST_RATE; from += 1) {
    const to = Math.max(1, Math.round(from * goal))
    if (Math.abs(to / from / goal - 1) > SAME_PITCH) continue
    const made = (length * to) / from
    const apart = Math.abs(made - Math.round(made))
    if (apart < least) [least, best] = [apart, { from, to }]
  }
  return audio.map((x) => read(x, length, best))
}
