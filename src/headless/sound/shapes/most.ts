// Much of a sound is there only where a handle is turned far enough: no foam,
// no hiss of it. Whether it has to be made at all is asked once, of the whole
// way the handle moves.

import { type Over } from './curves'

/** Places that are looked at: several to each point of the longest move there is. */
const PLACES = 256

/** The most that something comes to on its way. */
export function mostOf(over: Over): number {
  let most = -Infinity
  for (let i = 0; i <= PLACES; i += 1) most = Math.max(most, over(i / PLACES))
  return most
}

/** What it comes to on average. */
export function meanOf(over: Over): number {
  let sum = 0
  for (let i = 0; i < PLACES; i += 1) sum += over((i + 0.5) / PLACES)
  return sum / PLACES
}
