// Where a line is around a beat. One note of it says little about that: it may
// be an accent or a leap that comes back at once. What a listener follows is
// what the notes around a beat come to, the nearer ones more than the others,
// and each for as long as it is the one that is heard.

/** A note of a line. */
export interface InLine {
  readonly beat: number
  /** How long it is where the line is, in beats. */
  readonly lasts: number
}

/** How many widths away a note no longer counts for where the line is. */
const FAR = 3.5

/**
 * The notes of a line, in the order they are struck, each with how long it is
 * where the line is: until the next one, and no longer than a bar.
 */
export function lasting<T extends { readonly beat: number }>(
  notes: readonly T[],
  beatsPerBar: number,
): (T & InLine)[] {
  return notes.map((note, n) => {
    const next = notes[n + 1]
    const until = next ? next.beat - note.beat : beatsPerBar / 2
    return { ...note, lasts: Math.min(until, beatsPerBar) }
  })
}

/** What the values of a line are around a beat, the nearer notes counted for more. `width` is in beats. */
export function meanNear(
  line: readonly InLine[],
  values: readonly number[],
  width: number,
): (beat: number) => number {
  return (beat) => {
    let [sum, all] = [0, 0]
    const first = firstFrom(line, beat - FAR * width)
    for (let n = first; n < line.length && line[n].beat <= beat + FAR * width; n++) {
      const weight = line[n].lasts * Math.exp(-0.5 * ((beat - line[n].beat) / width) ** 2)
      sum += weight * values[n]
      all += weight
    }
    // Far from any other it is what the last one was, which is held.
    return all > 0 ? sum / all : values[Math.max(0, first - 1)]
  }
}

/** The place of the first note of a line that begins at this beat or later. */
function firstFrom(line: readonly InLine[], beat: number): number {
  let [low, high] = [0, line.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (line[middle].beat < beat) low = middle + 1
    else high = middle
  }
  return low
}
