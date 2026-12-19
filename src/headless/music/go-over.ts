// Chords that go over into each other. What is bowed, blown or sung takes a
// while to come up and to die away, so with every chord let go where the next
// begins there is a hole at each change. A player keeps the note that both
// chords have, and leaves the others only once the new ones are there.

import { endOf } from './arcs'
import { NEAR } from './bars'
import { type FollowOptions } from './follow'
import { type BeatNote } from './types'

/** Whether chords can go over into each other: nothing says how they are struck, or for how long each is held. */
export const goOver = ({
  style,
  rhythm,
  every,
  hold,
}: Pick<FollowOptions, 'style' | 'rhythm' | 'every' | 'hold'>): boolean =>
  style === 'chords' && [rhythm, every, hold].every((each) => each === undefined)

/**
 * Chords that go over into each other. A voice that keeps its note goes on for as long as the
 * chords have it, and every other is held until what takes its place has come up.
 */
export function goneOver(
  chords: readonly (readonly BeatNote[])[],
  carried: (beat: number) => number,
): BeatNote[] {
  const notes: BeatNote[] = []
  /** Where among those the notes are that sound up to a chord. */
  let sounding: readonly number[] = []
  const leave = (at: number, beat: number): void => {
    const [given, over] = [notes[at].beats, carried(beat)]
    if (over > 0) notes[at] = { ...notes[at], beats: given + over, given }
  }
  for (const chord of chords) {
    const [{ beat, beats }] = chord
    const before = sounding.filter((at) => Math.abs(endOf(notes[at]) - beat) < NEAR)
    sounding = chord.map((each) => {
      const kept = before.find((at) => notes[at].note === each.note)
      if (kept === undefined) return notes.push(each) - 1
      notes[kept] = { ...notes[kept], beats: notes[kept].beats + beats }
      return kept
    })
    for (const at of before) if (!sounding.includes(at)) leave(at, beat)
  }
  const [{ beat, beats }] = chords[chords.length - 1]
  for (const at of sounding) leave(at, beat + beats)
  return notes.sort((a, b) => a.beat - b.beat)
}
