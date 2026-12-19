// What a hand does to exact notes: swing, small shifts in time, and some notes
// harder than others. The shifts are drawn for a place in time and not for a
// note's number in the list, so a change to one bar leaves every other bar as
// it was played, and only the part that was changed has to be rendered again.

import { seededUnit } from '../../core/clips/chance'

/** How notes are played: each of these is left as it is when absent. */
export interface Feel {
  /** The share of a pair of notes that its first half takes: 0.5 is straight, 2/3 a triplet feel. */
  readonly swing?: number
  /** How long one half of a pair is, in beats: 0.5 when absent, which swings eighths. */
  readonly grid?: number
  /** How far a note strays from its place at most, in beats. */
  readonly shift?: number
  /** How far its velocity strays at most. */
  readonly loud?: number
}

/** The softest a note is played: 1 of 127. */
const SOFTEST = 1 / 127
/** The swing of notes that do not swing. */
const STRAIGHT = 0.5

/**
 * A time as a whole number to key a draw by, the same for one time whatever
 * sum it came from. Halves, thirds, fifths and sevenths of a beat go into it.
 */
export const momentOf = (beat: number): number => Math.round(beat * 40_320)

/** Where a time of straight notes comes when they swing: each half of a pair is stretched or pressed evenly. */
export function swung(beat: number, swing: number, grid: number): number {
  if (swing === STRAIGHT) return beat
  const pair = 2 * grid
  const start = Math.floor(beat / pair) * pair
  const inside = beat - start
  // Neither half may come to nothing, or a note in it would.
  const first = pair * Math.min(0.95, Math.max(0.05, swing))
  if (inside < grid) return start + (inside / grid) * first
  return start + first + ((inside - grid) / grid) * (pair - first)
}

/** The time of straight notes that comes to this one when they swing. */
export function unswung(beat: number, swing: number, grid: number): number {
  if (swing === STRAIGHT) return beat
  const pair = 2 * grid
  const start = Math.floor(beat / pair) * pair
  const inside = beat - start
  const first = swung(grid, swing, grid)
  if (inside < first) return start + (inside / first) * grid
  return start + grid + ((inside - first) / (pair - first)) * grid
}

/**
 * Notes as a hand plays them. `seed` and `place` (the part and the section)
 * say which draws these are, and `key` tells notes at one time apart, by
 * their note or their voice. Notes at one time stray from it together, as in
 * a chord, and each is as hard as it happens to be. They stay in the order
 * they were given in, and one at the very start may come out a little under 0.
 */
export function applyFeel<T extends { beat: number; beats: number; velocity: number }>(
  notes: readonly T[],
  { swing = STRAIGHT, grid = 0.5, shift = 0, loud = 0 }: Feel,
  seed: number,
  place: readonly (string | number)[],
  key: (note: T) => string | number,
): T[] {
  // The difference of two even draws: from -1 to 1, and most often near 0.
  const stray = (...parts: (string | number)[]): number =>
    seededUnit(seed, ...place, ...parts, 'a') - seededUnit(seed, ...place, ...parts, 'b')
  return notes.map((note) => {
    const moment = momentOf(note.beat)
    const beat = swung(note.beat, swing, grid)
    const beats =
      swing === STRAIGHT ? note.beats : swung(note.beat + note.beats, swing, grid) - beat
    const velocity = note.velocity + (loud > 0 ? loud * stray('loud', moment, key(note)) : 0)
    return {
      ...note,
      beat: beat + (shift > 0 ? shift * stray('shift', moment) : 0),
      beats,
      velocity: loud > 0 ? Math.min(1, Math.max(SOFTEST, velocity)) : velocity,
    }
  })
}
