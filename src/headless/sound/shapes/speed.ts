// A sound read faster or slower than it was made, its pitch moving with it: a
// recording tuned, a car that passes. Between two frames the sound is worked
// out from the 24 on each side, weighted by a low-pass that closes as the
// reading gets faster, so that nothing folds over.

import { type Moving, valueAt } from './curves'

/** Frames looked at on each side at a speed of 1 or less. */
const REACH = 24
/** Places between two frames the weights are worked out for. What lies between two of them is drawn from both. */
const PLACES = 256
/** Where the low-pass begins, as a share of the top frequency. */
const OPEN = 0.94

/** The weights at `PLACES` distances a frame, from 0 to the end of the reach. */
const weights = /* @__PURE__ */ (() => {
  let made: Float64Array | undefined
  return (): Float64Array => {
    if (made) return made
    made = new Float64Array(REACH * PLACES + 2)
    for (let i = 0; i <= REACH * PLACES; i += 1) {
      const far = i / PLACES
      const x = Math.PI * OPEN * far
      const along = far / REACH
      // A window of two cosines: about 80 dB down at its sides.
      const window = 0.42 + 0.5 * Math.cos(Math.PI * along) + 0.08 * Math.cos(2 * Math.PI * along)
      made[i] = (x === 0 ? 1 : Math.sin(x) / x) * window * OPEN
    }
    return made
  }
})()

export interface SpeedOptions {
  /** How many frames to make. */
  frames: number
  /** The frame to begin at (0). */
  start?: number
}

/**
 * `x` read at `speed` times the speed it was made at: 2 is an octave up and
 * half as long. A speed that moves glides. Before and after `x` is silence.
 */
export function atSpeed(
  x: Float32Array,
  speed: Moving,
  { frames, start = 0 }: SpeedOptions,
): Float32Array {
  const out = new Float32Array(frames)
  const table = weights()
  let place = start
  for (let i = 0; i < frames; i += 1) {
    const now = Math.max(1e-3, valueAt(speed, i / frames))
    // Read faster, the low-pass closes by as much: its weights lie further apart.
    const close = now > 1 ? 1 / now : 1
    const reach = REACH / close
    const first = Math.max(0, Math.ceil(place - reach))
    const last = Math.min(x.length - 1, Math.floor(place + reach))
    let sum = 0
    for (let n = first; n <= last; n += 1) {
      const far = Math.abs(n - place) * close * PLACES
      const at = Math.floor(far)
      const along = far - at
      sum += x[n] * (table[at] + (table[at + 1] - table[at]) * along)
    }
    out[i] = sum * close
    place += now
  }
  return out
}
