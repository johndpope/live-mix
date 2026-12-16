// Filters whose corner can move. They are state variable filters after
// Zavalishin, which stay quiet and stable while they are turned, work in
// place, and in a loop begin with what they would remember of its end.
//
// Each takes 12 dB an octave. A steeper one is the same one twice.

import { type Moving, type Span, valueAt } from './curves'

/** Frames between two looks at a corner that moves. */
const STEP = 32
/** Frames between two looks at what is remembered, where the corner stands still. */
const LONG_STEP = 4096
/** As high as a corner goes, as a share of the rate. */
const TOP = 0.49
/** As low as one goes, in hertz. */
const BOTTOM = 2

/** A resonance of none: the flattest there is. */
const FLAT = Math.SQRT1_2

/**
 * What is remembered from one frame to the next, or nothing where it is next
 * to that. Left to die away in silence it would come to numbers so small that
 * a processor takes ten times as long over each.
 */
export const remembered = (held: number): number => (Math.abs(held) < 1e-30 ? 0 : held)

type Pass = 'low' | 'high' | 'band'

/** Nothing over `hz`, in place. `q` over 0.7 lifts what is at the corner. */
export function lowPass(x: Float32Array, span: Span, hz: Moving, q: Moving = FLAT): Float32Array {
  return passed(x, span, hz, q, 'low')
}

/** Nothing under `hz`, in place. */
export function highPass(x: Float32Array, span: Span, hz: Moving, q: Moving = FLAT): Float32Array {
  return passed(x, span, hz, q, 'high')
}

/**
 * What is around `hz`, in place, at the level it had there. `q` is how narrow:
 * 1 is more than an octave wide, 30 rings as a tone.
 */
export function bandPass(x: Float32Array, span: Span, hz: Moving, q: Moving = 1): Float32Array {
  return passed(x, span, hz, q, 'band')
}

function passed(x: Float32Array, span: Span, hz: Moving, q: Moving, pass: Pass): Float32Array {
  const frames = x.length
  const { rate } = span
  const still = typeof hz === 'number' && typeof q === 'number'
  const step = still ? LONG_STEP : STEP
  const memory = new Float64Array(2)

  const run = (from: number, keep: boolean): void => {
    for (let start = from; start < frames; start += step) {
      const share = still ? 0 : (start + STEP / 2) / frames
      const corner = Math.min(rate * TOP, Math.max(BOTTOM, valueAt(hz, share)))
      const damp = 1 / Math.max(0.05, valueAt(q, share))
      turned(x, start, Math.min(frames, start + step), corner / rate, damp, pass, memory, keep)
    }
  }

  if (span.round) {
    const lowest = Math.max(BOTTOM, Math.min(valueAt(hz, 1), valueAt(hz, 0)))
    const long = (4 * Math.max(1, valueAt(q, 1)) * rate) / lowest
    // From a whole step on, so that the corner is looked at where it is in the loop.
    const from = Math.max(0, frames - Math.ceil(long))
    run(still ? from : Math.floor(from / STEP) * STEP, false)
  }
  run(0, true)
  return x
}

/**
 * A stretch of it with a corner that stands still. What it remembers is read
 * once and written once: kept in the array, each frame would wait for it.
 */
function turned(
  x: Float32Array,
  start: number,
  end: number,
  corner: number,
  damp: number,
  pass: Pass,
  memory: Float64Array,
  keep: boolean,
): void {
  const g = Math.tan(Math.PI * corner)
  const a1 = 1 / (1 + g * (g + damp))
  const a2 = g * a1
  const a3 = g * a2
  const dry = pass === 'high' ? 1 : 0
  const band = pass === 'low' ? 0 : pass === 'band' ? damp : -damp
  const low = pass === 'low' ? 1 : pass === 'band' ? 0 : -1
  let [held, heldToo] = memory
  for (let i = start; i < end; i += 1) {
    const into = x[i]
    const v3 = into - heldToo
    const v1 = a1 * held + a2 * v3
    const v2 = heldToo + a2 * held + a3 * v3
    held = 2 * v1 - held
    heldToo = 2 * v2 - heldToo
    if (keep) x[i] = dry * into + band * v1 + low * v2
  }
  memory[0] = remembered(held)
  memory[1] = remembered(heldToo)
}

/** A soft slope of 6 dB an octave down from `hz`, in place: what distance and cloth do. */
export function dull(x: Float32Array, span: Span, hz: Moving): Float32Array {
  return sloped(x, span, hz, false)
}

/** A soft slope of 6 dB an octave up to `hz`, in place: what a small thing cannot radiate. */
export function thin(x: Float32Array, span: Span, hz: Moving): Float32Array {
  return sloped(x, span, hz, true)
}

function sloped(x: Float32Array, span: Span, hz: Moving, high: boolean): Float32Array {
  const frames = x.length
  const { rate } = span
  const step = typeof hz === 'number' ? LONG_STEP : STEP
  let held = 0
  const run = (from: number, keep: boolean): void => {
    for (let start = from; start < frames; start += step) {
      const end = Math.min(frames, start + step)
      const corner = Math.min(rate * TOP, Math.max(BOTTOM, valueAt(hz, (start + 0.5) / frames)))
      const g = Math.tan((Math.PI * corner) / rate)
      const a = g / (1 + g)
      for (let i = start; i < end; i += 1) {
        const v = (x[i] - held) * a
        const low = v + held
        held = low + v
        if (keep) x[i] = high ? x[i] - low : low
      }
      held = remembered(held)
    }
  }
  if (span.round) {
    const memory = (2 * rate) / Math.max(BOTTOM, Math.min(valueAt(hz, 1), valueAt(hz, 0)))
    run(Math.floor(Math.max(0, frames - Math.ceil(memory)) / STEP) * STEP, false)
  }
  run(0, true)
  return x
}
