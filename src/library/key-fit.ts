// How well a key goes with the notes that sound, and how often the one that
// goes best is the right one.
//
// Three things speak for a key: how like the shares of the twelve notes are to
// what listeners said fits it, how often its root is the lowest note, and how
// much of what sounds lies in its scale. The first alone hears a line that
// leans on its fifth in the key of that fifth. The lowest note tells that key
// from it, and the scale tells a note in passing from one of the key.
//
// What the second and the third count was set by what people wrote. Some two
// thousand real loops, whose name or file says both the root and the mode, were
// heard with that hidden. The numbers were chosen on one half of them and
// proved on the other, where 48 in a hundred of the keys were right, 44 with
// the numbers from before, which eighteen loops made for it had given.

import { FITS, SCALES, signature } from './keys'
import { type Heard, type SoundKey } from './types'

/** What a root that is the lowest note throughout adds to how well a key fits, which is 1 at best. */
const LOWEST_COUNTS = 0.8
/** What the share of the notes that lie in its scale adds to that. */
const INSIDE_COUNTS = 2

const MODES = ['major', 'minor'] as const

/**
 * How often a heard key is right that is `ahead` by so much of the best one
 * with other notes, counted over the same loops: 4 times in 10 where the two
 * are level, and 8 in 10 at best. What counts as right is that the seven notes
 * are. Its relative has the same ones, and a loop is moved the same way by
 * either. The root and the mode are both right about one time in ten less.
 */
export const sureOfKey = (ahead: number): number => Math.min(0.8, 0.35 + 0.7 * ahead)

/**
 * How often the better mode at a root that is known is right, by how far the
 * two are `apart`: one time in two where they are level, as a coin falls, and
 * 9 in 10 from about .7 on.
 */
export const sureOfMode = (apart: number): number => Math.min(0.92, 0.5 + 0.6 * apart)

/** Nearer to each other than this the two modes at a root are not told apart: 53 in a hundred were right. */
const TOO_NEAR = 0.24

/** How well a key goes with the shares of the twelve notes, whatever is the lowest. */
function fitOf({ root, mode }: SoundKey, notes: ArrayLike<number>): number {
  const inside = SCALES[mode].reduce((sum, step) => sum + notes[(root + step) % 12], 0)
  return likeness(notes, FITS[mode], root) + INSIDE_COUNTS * inside
}

/**
 * The key that goes best with what sounds, and how often such a one is right.
 * `notes` has what share of it each of the twelve notes has, from C up, and
 * `lowest` how much of the time each of them is the lowest.
 */
export function bestKey(notes: ArrayLike<number>, lowest: ArrayLike<number>): Heard<SoundKey> {
  const keys = MODES.flatMap((mode) =>
    Array.from({ length: 12 }, (_, root) => {
      const value = { root, mode }
      return { value, fits: fitOf(value, notes) + LOWEST_COUNTS * lowest[root] }
    }),
  )
  keys.sort((a, b) => b.fits - a.fits)
  const [best] = keys
  const other = keys.find(({ value }) => signature(value) !== signature(best.value)) ?? best
  return { value: best.value, sure: sureOfKey(best.fits - other.fits) }
}

/**
 * Whether a key is major or minor whose root is known, as from a letter in a
 * name, or null where both go as well with what sounds. That is much easier to
 * hear than a whole key: the lowest note is the same for both and says nothing.
 */
export function modeAt(root: number, notes: ArrayLike<number>): Heard<SoundKey['mode']> | null {
  const [major, minor] = MODES.map((mode) => fitOf({ root, mode }, notes))
  const apart = Math.abs(major - minor)
  return apart < TOO_NEAR
    ? null
    : { value: major > minor ? 'major' : 'minor', sure: sureOfMode(apart) }
}

/** How alike two rows of twelve are, -1 to 1, the first one begun at `root`. */
function likeness(notes: ArrayLike<number>, profile: readonly number[], root: number): number {
  let meanNotes = 0
  let meanProfile = 0
  for (let i = 0; i < 12; i += 1) {
    meanNotes += notes[i] / 12
    meanProfile += profile[i] / 12
  }
  let both = 0
  let a = 0
  let b = 0
  for (let i = 0; i < 12; i += 1) {
    const x = notes[(i + root) % 12] - meanNotes
    const y = profile[i] - meanProfile
    both += x * y
    a += x * x
    b += y * y
  }
  return a > 0 ? both / Math.sqrt(a * b) : 0
}
