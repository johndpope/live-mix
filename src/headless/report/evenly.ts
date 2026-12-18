// Five in the time of four: strokes that divide the time between two beats
// evenly are in time, though they fall on none of the parts of a beat. Nobody
// does that by straying.

import { type OnBeat } from './straying'

/** The two beats are no further apart than so many. */
const LASTS = 4
/** How far a stroke may be from where it divides that time, in ms. */
const NEAR = 15

/** Where some strokes in order belong, in parts of a beat: each in the place it was given, or in the one it has in such a row. */
export function evenlyPlaced(
  strokes: readonly OnBeat[],
  given: readonly number[],
  parts: number,
): number[] {
  const places = [...given]
  const isOnBeat = (n: number): boolean => given[n] % parts === 0
  strokes.forEach((first, from) => {
    if (!isOnBeat(from)) return
    for (let to = from + 1; to < strokes.length; to += 1) {
      const lasts = given[to] - given[from]
      if (lasts > LASTS * parts) return
      if (!isOnBeat(to)) continue
      const step = lasts / (to - from)
      const isEven = strokes
        .slice(from, to + 1)
        .every(
          ({ beat, beatMs }, n) => Math.abs(beat - first.beat - (n * step) / parts) * beatMs < NEAR,
        )
      if (isEven) for (let n = 1; from + n < to; n += 1) places[from + n] = given[from] + n * step
    }
  })
  return places
}
