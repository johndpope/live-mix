// Whose a line is, where two tones of a part reach for it. The octave of one
// tone and the seventh partial of another can lie a third of a half step apart,
// and the stronger tone, which takes its lines first, would have both. So it is
// asked before that which partial every line lies on.

import { JUDGED } from './tones-course'
import { PARTIAL, toEven } from './tones-figures'
import { cellNear, FINE, type Grid } from './tones-lines'
import { type Reading } from './tones-readings'

/** A line this near to a partial lies on it, in half steps. */
const ON = 0.3
/** It is left to another tone when it lies this much nearer to a partial of that. */
const NEARER = 0.15
/** Where the overtones of a tone lie over it that it is judged by. */
const OVER = PARTIAL.subarray(1, JUDGED)

/** Of every line the partial that is nearest to it: how far off, and of which tone. */
export interface Claims {
  readonly off: Float32Array
  readonly tone: Int32Array
}

/** Whether a tone lies on a partial of one that sounds with it: it may be nothing but that. */
function isOver({ frames, note }: Reading, others: readonly Reading[]): boolean {
  const [from, to] = [frames[0], frames[frames.length - 1]]
  return others.some((low) => {
    const both = Math.min(to, low.frames[low.frames.length - 1]) - Math.max(from, low.frames[0])
    if (both < 0.5 * (to - from)) return false
    const reach = ON + 0.5 * low.wide
    return OVER.some((over) => Math.abs(note - low.note - over) < reach)
  })
}

/**
 * Which partials the lines of a part lie on, of those that a tone is judged
 * by. The readings are in order, the strongest first, and one that may be a
 * partial of a stronger one has no say.
 */
export function claimsOf(readings: readonly Reading[], grid: Grid): Claims {
  const off = new Float32Array(grid.cell.length).fill(Infinity)
  const tone = new Int32Array(grid.cell.length)
  const reach = Math.ceil(ON * FINE)
  readings.forEach((one, which) => {
    if (isOver(one, readings.slice(0, which))) return
    const { frames, notes } = one
    for (let h = 0; h < JUDGED; h += 1) {
      for (let x = 0; x < frames.length; x += 1) {
        const place = notes[x] + PARTIAL[h]
        const at = cellNear(place, toEven)
        const end = grid.end(frames[x])
        for (
          let y = grid.from(frames[x], at - reach);
          y < end && grid.cell[y] <= at + reach;
          y += 1
        ) {
          const far = Math.abs(grid.note[y] - place)
          if (far >= off[y]) continue
          off[y] = far
          tone[y] = which
        }
      }
    }
  })
  return { off, tone }
}

/** Whether a line that lies `far` from a partial of the tone `which` is another's. */
export const isOthers = (
  { off, tone }: Claims,
  line: number,
  which: number,
  far: number,
): boolean => tone[line] !== which && off[line] + NEARER < far
