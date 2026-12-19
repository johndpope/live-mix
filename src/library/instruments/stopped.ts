// Where a note of a take was stopped by a hand: a finger that leaves its fret, a
// damper that falls back on its string. No string gets softer like that by itself.
// What it does by itself is slow beside it, before the fall and at its very
// beginning, where the noise of the finger dies away.
//
// ./let-go.ts finds the same in any recording once a quarter of a second went by
// before it and after it. In a take the next note comes sooner than that, and many
// are stopped sooner after they were struck.

import { type Levels } from '../hear/level'

/** A hand takes so many dB off it in so many seconds. A plucked string that dies away the fastest loses half of that. */
const FALLS = [
  [9, 0.05],
  [14, 0.1],
] as const
/** It is not looked for before the noise of the stroke is over, in seconds. */
const STRUCK_SEC = 0.08
/** In as long before that it lost this share of it at most. */
const SHARE = 1 / 3
/** The fall begins at the last place where it is no more than so many dB softer than before. */
const BEGUN_DB = 2
/** Its level is taken over so many waves of its note, or it would go up and down with each of them. */
const WAVES = 1.2
/** What is so many dB under its loudest has rung out by then. */
const RUNG_OUT_DB = 30

/** The second of a stroke at which a hand stopped it. Undefined where it rings for as long as it is there, or dies away by itself. */
export function stoppedIn({ power, stepSec, loudest }: Levels, hz: number): number | undefined {
  const count = power.length
  const steps = (seconds: number): number => Math.max(1, Math.round(seconds / stepSec))
  const beside = Math.max(1, Math.round(WAVES / hz / stepSec / 2))
  const levels = Array.from(power, (_, n) => {
    const those = power.subarray(Math.max(0, n - beside), n + beside + 1)
    return 10 * Math.log10(those.reduce((sum, one) => sum + one, 0) / those.length + 1e-15)
  })
  const least = 10 * Math.log10(loudest) - RUNG_OUT_DB
  // How loud it still is from each step on: what comes up again was not stopped.
  const later = levels.slice()
  for (let n = count - 2; n >= 0; n -= 1) later[n] = Math.max(later[n], later[n + 1])
  for (let at = steps(STRUCK_SEC); at < count - 2; at += 1) {
    if (levels[at] < least) return undefined
    for (const [db, seconds] of FALLS) {
      const span = steps(seconds)
      const falls = levels[at] - later[Math.min(count - 1, at + span)]
      const top = Math.max(...levels.slice(Math.max(0, at - span), at + 1))
      if (falls < db || top - levels[at] > SHARE * falls) continue
      let begins = at
      for (let n = at; n < at + span; n += 1) if (levels[n] > levels[at] - BEGUN_DB) begins = n
      return begins * stepSec
    }
  }
  return undefined
}
