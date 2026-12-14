// Which phrase of a piece sounds when. The phrases follow each other round and
// round, each from where the one before it ends. Whoever plays them asks a
// little ahead, so a phrase is only chosen when it is about to come: what is
// there by then can be another than what was there when the piece began.

/** Two times this close are one. */
export const HAIR = 1e-6

/** How long a phrase that is over is remembered, in seconds: who asks what is heard now is behind who plays. */
const REMEMBERED = 10

/** A phrase on the timeline, in the time of the context. */
export interface PhraseTime {
  /** Its place in the piece. */
  readonly index: number
  readonly start: number
  readonly end: number
}

export interface PhraseClock {
  /** The first phrase begins at `at`. */
  begin(at: number): void
  /** The phrase that sounds at `time`, or null: it has not begun, or there is none to come. */
  at(time: number): PhraseTime | null
}

/**
 * Makes the clock of phrases that take `seconds`. `next` says which comes after
 * the one at a place, or after none at -1, and null when there is none.
 */
export function createPhraseClock(
  seconds: readonly number[],
  next: (index: number) => number | null,
): PhraseClock {
  const known: PhraseTime[] = []
  let origin = Infinity

  const extend = (): boolean => {
    const last = known.at(-1)
    const index = next(last?.index ?? -1)
    if (index === null) return false
    // Not on a whole frame: whoever plays rounds each beginning by itself, so nothing of that adds up.
    const start = last?.end ?? origin
    known.push({ index, start, end: start + seconds[index] })
    while (known[0].end < start - REMEMBERED) known.shift()
    return true
  }

  return {
    begin(at) {
      origin = at
    },
    at(time) {
      if (time < origin - HAIR) return null
      while ((known.at(-1)?.end ?? -Infinity) <= time + HAIR) if (!extend()) return null
      for (let i = known.length - 1; i >= 0; i -= 1) {
        if (known[i].start <= time + HAIR) return known[i]
      }
      return null
    },
  }
}
