// An echo that was recorded with what was played. It comes back in a time of
// its own, which can be none of the beat's, and it is softer than what it
// comes from. No hand is late with it: a take with an echo is as much in time
// as the strokes that were played.

import { type OnBeat, STRAYS, type Straying, strayingOf } from './straying'

/** A stroke with how much power it has. */
export interface Loud extends OnBeat {
  readonly power: number
}

/** How soon an echo comes back and how late, in ms. What comes sooner is the next string of a strum. */
const SOONEST = 100
const LATEST = 800
/** Within how many ms each of them comes back after as long. */
const ALIKE = 15
/** It has less than this share of the power of what it comes from. What was played again is hardly ever as loud to a hair. */
const SOFTER = 0.8
/** They are echoes when more than this share of all strokes have a louder one so long before them. Of strokes that stray a tenth do by chance. */
const OFTEN = 0.25
/** Behind a stroke it comes back for so many times. */
const TIMES = 4

/** How some strokes in order lie against the beat, without their echoes where those are most of what strays. */
export function strayingPlayed<Stroke extends Loud>(strokes: readonly Stroke[]): Straying<Stroke> {
  const all = strayingOf(strokes)
  if (all.spread <= STRAYS) return all
  const played = strayingOf(withoutEchoes(strokes))
  return played.spread < all.spread / 2 ? played : all
}

function withoutEchoes<Stroke extends Loud>(strokes: readonly Stroke[]): Stroke[] {
  const back = backAfter(strokes)
  const played: Stroke[] = []
  for (const stroke of strokes) {
    // One of them can be missing, and what comes after it is an echo all the same.
    const isEcho = (ms: number): boolean =>
      Math.abs(ms - back * Math.max(1, Math.round(ms / back))) < ALIKE
    if (!behindLouder(stroke, played, TIMES * back + ALIKE).some(isEcho)) played.push(stroke)
  }
  return played
}

/** How long an echo takes to come back, in ms: as long as the most strokes have a louder one before them. Where there is none it never does. */
function backAfter(strokes: readonly Loud[]): number {
  const all = strokes.flatMap((stroke, n) =>
    behindLouder(stroke, strokes, LATEST, n).filter((ms) => ms > SOONEST),
  )
  all.sort((a, b) => a - b)
  let [from, most, back] = [0, OFTEN * strokes.length, NaN]
  all.forEach((ms, to) => {
    while (ms - all[from] > ALIKE) from += 1
    const count = to - from + 1
    if (count > most) [most, back] = [count, (all[from] + all[to]) / 2]
  })
  return back
}

/** How far a stroke lies behind each louder one of the first `count` others, which are in order, in ms: none further than `within`. */
function behindLouder(
  { beat, beatMs, power }: Loud,
  others: readonly Loud[],
  within: number,
  count = others.length,
): number[] {
  const lags: number[] = []
  for (let n = count - 1; n >= 0; n -= 1) {
    const ms = (beat - others[n].beat) * beatMs
    if (!(ms <= within)) break
    if (power < SOFTER * others[n].power) lags.push(ms)
  }
  return lags
}
