// What the strokes between the beats lie on: whether a row of them goes
// straight, swings or goes in triplets. It is read off where they are heard,
// so it holds for a recording that nobody wrote down.

/** Where a stroke is, in beats. */
interface OnABeat {
  readonly beat: number
}

/** The parts of a beat, in twelfths, on which something is struck that goes straight, and that goes in triplets. The beat itself goes with both. */
const STRAIGHT: readonly number[] = [3, 6, 9]
const TRIPLETS: readonly number[] = [2, 4, 8, 10]
/** A row goes in one of them when so large a share of its strokes off the beat lie there. */
const PLAINLY = 0.9

/** Fewer strokes off the beat than this say nothing of how a loop goes. */
const FEWEST = 4
/** So many strokes on the beat say how late all of them are. They are no further from it than this, in beats. */
const ENOUGH = 3
const NEAR = 0.12
/** The second of two halves of a pair begins between these two shares of it, and from the third on it swings. */
const EARLIEST = 0.42
const LATEST = 0.72
const SWINGS = 0.53
/** A stroke is on an eighth of a row that goes in sixteenths when it is so near to one, in beats. */
const ON_EIGHTH = 0.05
/** The halves of a pair in a swing: sixteenths, and eighths. */
const GRIDS = [0.25, 0.5] as const

/** The strokes off the beat of a row that is `late` by so many beats, and the parts of a beat that they go in. No parts where they are on both, or on neither. */
export function offBeats<Stroke extends OnABeat>(
  strokes: readonly Stroke[],
  late: number,
): { readonly parts?: 3 | 4; readonly off: readonly Stroke[] } {
  const on = strokes.map((stroke) => ({ stroke, twelfth: twelfthOf(stroke.beat - late) }))
  const [off, fours, threes] = [
    on.filter(({ twelfth }) => twelfth !== 0),
    on.filter(({ twelfth }) => STRAIGHT.includes(twelfth)),
    on.filter(({ twelfth }) => TRIPLETS.includes(twelfth)),
  ].map((those) => those.map(({ stroke }) => stroke))
  if (off.length === 0) return { off }
  if (threes.length >= PLAINLY * off.length) return { parts: 3, off: threes }
  return fours.length >= PLAINLY * off.length ? { parts: 4, off: fours } : { off }
}

const twelfthOf = (beat: number): number => Math.round(12 * modulo(beat, 1)) % 12

/** How a row of strokes goes: straight, in triplets, or with a swing as the `feel` of a piece has it. */
export type Goes =
  | { readonly how: 'straight' | 'triplets' }
  | { readonly how: 'swung'; readonly swing: number; readonly grid: 0.25 | 0.5 }

/** How some strokes at these beats go. Nothing where hardly any is off the beat, and where they are here and there. */
export function goesHow(beats: readonly number[]): Goes | undefined {
  const near = beats.map((beat) => beat - Math.round(beat)).filter((off) => Math.abs(off) < NEAR)
  const late = near.length >= ENOUGH ? middleOf(near) : 0
  const { parts, off } = offBeats(
    beats.map((beat) => ({ beat })),
    late,
  )
  if (off.length < FEWEST) return undefined
  if (parts === 3) return { how: 'triplets' }
  const swung = GRIDS.map((grid) => ({ grid, swing: swingOf(beats, late, grid) })).find(
    ({ swing }) => swing !== undefined,
  )
  if (swung?.swing !== undefined && swung.swing >= SWINGS) {
    return { how: 'swung', swing: swung.swing, grid: swung.grid }
  }
  return parts === 4 ? { how: 'straight' } : undefined
}

/** The share of a pair that its first half takes, where most of what is off the beat begins such a second half. */
function swingOf(beats: readonly number[], late: number, grid: number): number | undefined {
  const pair = 2 * grid
  const off = beats
    .map((beat) => modulo(beat - late, 1))
    .filter((beat) => Math.min(beat, 1 - beat) > ON_EIGHTH)
    // A row in sixteenths has its eighths as well, and those are where a pair begins.
    .filter((beat) => grid === 0.5 || Math.abs(beat - 0.5) > ON_EIGHTH)
  const halves = off
    .map((beat) => modulo(beat, pair) / pair)
    .filter((share) => share >= EARLIEST && share <= LATEST)
  if (halves.length < FEWEST || halves.length < PLAINLY * off.length) return undefined
  return Math.round(100 * middleOf(halves)) / 100
}

const modulo = (value: number, by: number): number => ((value % by) + by) % by

function middleOf(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}
