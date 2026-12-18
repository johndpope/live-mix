// What could not be had, each under a key. It is left alone for a while and may
// then be asked for again: a cue that comes ten times a second would else ask for
// its file ten times a second.
//
// How long that is goes by a clock that never stops. The time of the sound stands
// still until somebody has pressed something, and for as long as the game pauses.
// Counted in that, what failed while a title was looked at would still be missing
// half a minute into the game.

/** How long it is left alone, in seconds. */
const WHILE = 30

export interface Lost {
  /** It could not be had just now. */
  add(key: string): void
  /** Whether it is to be left alone. */
  has(key: string): boolean
  /** It may be asked for again. Answers whether it was ever lost. */
  forget(key: string): boolean
  /** All of them may be. */
  clear(): void
}

/** Makes the list of what could not be had, with nothing in it. `now` is in seconds. */
export function createLost(now: () => number): Lost {
  const since = new Map<string, number>()
  return {
    add: (key) => void since.set(key, now()),
    has: (key) => now() - (since.get(key) ?? -Infinity) < WHILE,
    forget: (key) => since.delete(key),
    clear: () => void since.clear(),
  }
}
