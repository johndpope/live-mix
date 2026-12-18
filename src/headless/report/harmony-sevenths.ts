// Chords with a seventh have a half step in them, or a ninth that makes one:
// what says of two tones that far apart that they are of such a chord, whoever
// plays the rest of it.

import { DEEP } from '../music/rubs'
import { type Meeting } from './harmony-rubs'
import { type PlacedTone, type Scene } from './harmony-scene'
import { around } from './tones-figures'

/** What makes a chord of a major seventh, in half steps over the lower of the two: a third, a fifth, or the root of a ninth. */
const OF_SEVENTH = [3, 4, 7, 9]
/** Whether more of its chord sounds with a major seventh. */
export function isVoiced(scene: Scene, one: PlacedTone, other: PlacedTone, frame: number): boolean {
  const over = scene.over(one.note < other.note ? one : other, frame)
  return OF_SEVENTH.some((step) => over.has(step))
}

/**
 * A major seventh is one that nobody has to write where it is no mud and has
 * an octave between its two notes, as a bass has it with a tune. Without one
 * it is where its upper note is this high, or where more of its chord sounds.
 */
const SEVENTH = 58
export function isSeventh(scene: Scene, { one, other, from, to }: Meeting): boolean {
  const half = Math.abs(one.note - other.note)
  const highest = Math.max(one.note, other.note)
  if (half % 12 <= 10.5 || highest < DEEP) return false
  if (half > 12 || highest >= SEVENTH) return true
  return isVoiced(scene, one, other, Math.trunc((from + to) / 2))
}

/** Whether the upper of two tones is the flat ninth of a chord that has the lower one for its root: the third sounds with them. */
export const isFlatNinth = (
  scene: Scene,
  one: PlacedTone,
  other: PlacedTone,
  frame: number,
): boolean => scene.over(one.note < other.note ? one : other, frame).has(4)

/** What a hand may have over a root whose third and seventh it plays: these two, and the ninth a half step to either side. */
const IN_HAND = [1, 3, 4, 10]
/**
 * Whether a tone is one of a seventh chord that its part plays by itself over
 * a root: the major third and the seventh of it sound in that part. Whoever
 * plays that chord means it, in a key that has none of these as well.
 */
export function isInHand(
  scene: Scene,
  { part, note }: PlacedTone,
  root: PlacedTone,
  frame: number,
): boolean {
  if (!IN_HAND.includes(around(Math.round(note - root.note)))) return false
  const its = scene.during(frame, frame + 1).filter((tone) => tone.part === part)
  return [4, 10].every((step) =>
    its.some((tone) => tone.isThere(frame) && tone.pitchClass === around(root.pitchClass + step)),
  )
}
