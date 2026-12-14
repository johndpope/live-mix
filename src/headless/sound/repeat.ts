// When a layer comes again. The waits are worked out before anything is made,
// so that a change to what is struck never changes when it is struck.

import { type Chance } from './shape'
import { MOST_TIMES, SHORTEST_WAIT } from './read-layer'
import { type Repeat } from './types'

/** How much a wait differs, up or down, where everything varies as much as it can. */
const LOOSE = 0.15
/** How unlike each other they are when nothing is said. */
export const USUAL_VARY = 0.3

/**
 * When each time begins, in seconds after the first. `until` is how long there
 * is. In a `loop` with no number of times, as many as fit best go round, and
 * their waits are stretched to come out even at the join.
 */
export function timesOf(
  { times, every, quicken = 1, vary = USUAL_VARY }: Repeat,
  until: number,
  loop: boolean,
  chance: Chance,
): number[] {
  const most = Math.min(MOST_TIMES, times ?? MOST_TIMES)
  const at: number[] = []
  let now = 0
  let shrink = 1
  for (let n = 0; n < most && now < until; n += 1) {
    at.push(now)
    const wait = typeof every === 'number' ? every : every[0] + (every[1] - every[0]) * chance()
    const loose = 1 + LOOSE * vary * (2 * chance() - 1)
    now += Math.max(SHORTEST_WAIT, wait * shrink * loose)
    shrink *= quicken
  }
  if (!loop || times !== undefined || now < until) return at
  // `now` is where the next one would be, past the join. One fewer may lie nearer to it.
  const last = at[at.length - 1]
  if (at.length > 1 && until - last < now - until) {
    at.pop()
    now = last
  }
  return at.map((time) => (time * until) / now)
}
