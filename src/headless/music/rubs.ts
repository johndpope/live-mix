// Which two notes rub so low that no chord excuses them: a half step apart, or
// one and an octave, and lower still a major seventh. What sets chords out
// keeps clear of them, and what looks through a piece tells of them, so both
// go by this.

/** Two tones are no further than this from the half steps that count, in half steps. */
export const NEAR_HALF = 0.42
/** Under D4 a half step is mud, and with an octave between them two notes still rub as long as the lower one lies under it. */
export const LOW = 61.5
/** Under D3 a major seventh is mud as well. */
export const DEEP = 49.5
/** From E3 up a half step is a way to play a chord, of so many different notes. */
export const VOICED = { from: 51.5, notes: 3 } as const

/** Whether two notes so many half steps apart rub where one of them is low: one, one and an octave, or a major seventh. */
export const areClose = (half: number): boolean =>
  [1, 11, 13].some((step) => Math.abs(half - step) <= NEAR_HALF)

/** Whether two notes are so close and so low that no chord excuses them. */
export function areMud(one: number, other: number): boolean {
  const half = Math.abs(one - other)
  const highest = Math.max(one, other)
  if (!areClose(half)) return false
  if (half > 12) return Math.min(one, other) < LOW
  return (half < 2 || highest < DEEP) && highest < LOW
}

/**
 * Whether two notes that `areMud` says are mud are so inside of what one hand
 * strikes: `over` is all of that, in half steps over the lower of the two. The
 * flat ninth of a chord with its third is none, nor a half step in a chord
 * that is no longer low.
 */
export function areMudInHand(one: number, other: number, over: ReadonlySet<number>): boolean {
  const half = Math.abs(one - other)
  if (half > 12) return !over.has(4)
  return half > 2 || Math.min(one, other) < VOICED.from || over.size < VOICED.notes
}
