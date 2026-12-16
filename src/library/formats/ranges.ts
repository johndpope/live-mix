// Keys and velocities from the lowest to the highest, as the file of every
// instrument has them.

export type Range = readonly [first: number, last: number]

export const ALL: Range = [0, 127]

/** What all of these have in common, or undefined when that is nothing. */
export function shared(...ranges: readonly Range[]): Range | undefined {
  const first = Math.max(...ranges.map((range) => range[0]))
  const last = Math.min(...ranges.map((range) => range[1]))
  return first <= last ? [first, last] : undefined
}
