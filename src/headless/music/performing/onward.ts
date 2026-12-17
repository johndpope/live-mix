// What a line is counted from where it goes on from one section into the next.
// Each section is taken by itself: what a hand adds to its line comes to
// nothing over the whole of it, and where the line is fullest it is as loud as
// its instrument makes it. So each has something of its own that its line is
// counted from, and that is another one after the bar line where two of them
// meet. A line that goes on over that bar line would jump there though nothing
// in it does: one that grows through both would fall back and grow again.

/** What the line of a section is counted from, and where that line comes in and goes out. */
export interface Counted {
  /** What it is counted from where the section is taken by itself. */
  readonly from: number
  /** The beat of the piece at which that holds, whatever is beside the section. */
  readonly at: number
  /** Where the line is with its first note and with its last, counted as `from` is. */
  readonly first: number
  readonly last: number
}

/** What goes evenly from one section to the next, and over how many beats. */
interface Onward {
  readonly rest: number
  readonly beats: number
}

/**
 * What the line of each section is counted from at a beat of the piece. From
 * one section to the next that steps by no more than the line itself does
 * there, and never the other way. The rest of what lies between the two goes
 * evenly, from the beat at which the one holds to the beat at which the other
 * does. A line that goes on over the bar line does so then, and a section that
 * sets in softer or louder than the last one ended is as if it stood alone.
 *
 * `sections` are in the order they are played, with nothing for one in which
 * the part does nothing: over that no line goes on. `round` is how many beats
 * the piece has where it goes round, so that its last section meets its first.
 */
export function countedFrom(
  sections: readonly (Counted | undefined)[],
  round?: number,
): ((beat: number) => number)[] {
  const last = sections.length - 1
  const onward = sections.map((one, n) => {
    if (n < last) return onwardTo(one, sections[n + 1])
    return round === undefined ? undefined : onwardTo(one, sections[0], round)
  })
  return sections.map((own, n) => {
    if (!own) return () => 0
    const [before, after] = [onward[n === 0 ? last : n - 1], onward[n]]
    return (beat) => {
      const past = beat - own.at
      if (past > 0 && after) return own.from + (after.rest * past) / after.beats
      if (past < 0 && before) return own.from + (before.rest * past) / before.beats
      return own.from
    }
  })
}

function onwardTo(
  one: Counted | undefined,
  next: Counted | undefined,
  later = 0,
): Onward | undefined {
  if (!one || !next) return undefined
  const beats = next.at + later - one.at
  if (beats <= 0) return undefined
  const [apart, line] = [next.from - one.from, next.first - one.last]
  const step = Math.min(Math.max(apart, Math.min(0, line)), Math.max(0, line))
  return { rest: apart - step, beats }
}
