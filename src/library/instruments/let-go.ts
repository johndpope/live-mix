// Where a note was let go while it still rang: a finger comes off its string or
// its key, and what was dying away slowly is gone at once. Whatever dies away by
// itself gets softer the fastest at its beginning, so a fall that is far steeper
// than what came before it is somebody's doing.

import { type Levels } from '../hear/level'

/** What is let go is so many dB softer within so many seconds, and does not come up to that again. */
const [GONE_DB, GONE_SEC] = [18, 0.25]
/** For as long before that it was at its level: it had got softer by this share of the fall at most. */
const SHARE = 1 / 4
/** The fall begins where it is so many dB under the loudest of so many seconds before, and that is looked for so far back. */
const [BEGUN_DB, BEFORE_SEC, BACK_SEC] = [1, 0.05, 0.15]
/** What is so many dB under its loudest has rung out by then, and what comes after that is how somebody ended the file. */
const RUNG_OUT_DB = 30
/** In the last seconds of a stroke the next one can have begun: a bow comes on before anybody hears it begin. So a stroke ends where it is the softest in them. */
const NEXT_SEC = 0.1

/** What is heard after a note is the room by now where it is no louder than this over the softest tenth of it, in dB. */
const [ROOM_DB, SOFTEST] = [3, 0.1]

/** What was let go sooner than this says too little of how it would have rung on, in seconds. */
export const LEAST_HELD_SEC = 0.4

/** The second of a stroke at which it was let go while it rang. Undefined where it was not, as far as its levels tell. */
export function letGoIn({ smooth, stepSec, loudest: most }: Levels): number | undefined {
  const levels = Array.from(smooth, (power) => 10 * Math.log10(power + Number.MIN_VALUE))
  const stepsIn = (seconds: number): number => Math.round(seconds / stepSec)
  const loudest = (from: number, to: number): number =>
    levels.slice(Math.max(0, from), to).reduce((top, level) => Math.max(top, level), -Infinity)
  const span = stepsIn(GONE_SEC)
  const rings = 10 * Math.log10(most) - RUNG_OUT_DB
  const last = levels.slice(-stepsIn(NEXT_SEC))
  const end = levels.length - last.length + last.lastIndexOf(Math.min(...last))
  let after = -Infinity
  // From its end back, the first place that all of this is so of is the last one there is.
  for (let at = end - span; at >= span; at -= 1) {
    after = Math.max(after, levels[at + span])
    const falls = levels[at] - after
    if (levels[at] < rings || falls < GONE_DB) continue
    if (loudest(at - span, at + 1) - levels[at] > SHARE * falls) continue
    const first = at - stepsIn(BACK_SEC)
    let begins = at
    while (
      begins > first &&
      loudest(begins - stepsIn(BEFORE_SEC), begins) - levels[begins] > BEGUN_DB
    )
      begins -= 1
    return begins * stepSec
  }
  return undefined
}

/** The second of a stroke at which nothing is left of a note that was let go in it, but the room that it was played in. */
export function goneIn({ smooth, stepSec }: Levels, letGoSec: number): number {
  const first = Math.round(letGoSec / stepSec)
  const rest = smooth.slice(first)
  const softest = [...rest].sort((a, b) => a - b)[Math.floor(SOFTEST * rest.length)]
  return (first + rest.findIndex((power) => power <= softest * 10 ** (ROOM_DB / 10))) * stepSec
}
