// How notes and keys are called, as the pieces' notation has it: a letter, a
// sharp or a flat and an octave, with 60 as C4. Every black key has two names,
// and the key says which of them is meant: F# in E minor, Bb in F major.

import { classOf, className, FITS, SCALES } from '../keys'
import { type SoundKey } from '../types'

/** A MIDI note's name: `F#3`. */
export const noteName = (note: number, flats: boolean): string =>
  `${className(note, flats)}${Math.floor(Math.round(note) / 12) - 1}`

/** A note, and how much it counts beside others: for how long it sounds, say. */
export interface Weighed {
  readonly note: number
  readonly seconds: number
}

/**
 * How far all of it is from the usual tuning, in semitones from -0.5 to 0.5: a
 * recording that is 40 cents high has its notes named as they were fingered.
 */
export function tuningOf(notes: readonly Weighed[]): number {
  let along = 0
  let across = 0
  for (const { note, seconds } of notes) {
    along += seconds * Math.cos(2 * Math.PI * note)
    across += seconds * Math.sin(2 * Math.PI * note)
  }
  return Math.atan2(across, along) / (2 * Math.PI)
}

/**
 * The key that was heard in the whole of a sound, where every note that was read
 * lies in its scale. Fewer than three notes say no key of their own, and one that
 * lies outside of the key that was heard says that this is not theirs.
 */
export function keyHeardIn(
  notes: readonly Weighed[],
  heard: SoundKey | undefined,
): SoundKey | null {
  if (!heard) return null
  const tuning = tuningOf(notes)
  const scale = SCALES[heard.mode]
  const isIn = ({ note }: Weighed): boolean => scale.includes(classOf(note - tuning - heard.root))
  return notes.every(isIn) ? heard : null
}

/** What the likeness to what listeners said counts for, beside the share of the notes that are in the scale. */
const LIKENESS = 0.1

/**
 * The key that notes are in, by how long each of the twelve sounds: the one
 * whose scale holds the most of them, since that is what its sharps and flats
 * are there for. Of two keys with the same scale it is the one whose tonic and
 * fifth sound the longest. Nothing for fewer than three notes.
 */
export function keyOfNotes(notes: readonly Weighed[]): SoundKey | null {
  const tuning = tuningOf(notes)
  const long = new Float64Array(12)
  for (const { note, seconds } of notes) long[classOf(note - tuning)] += seconds
  if (long.filter((seconds) => seconds > 0).length < 3) return null
  const all = long.reduce((sum, value) => sum + value, 0)
  const spread = Math.hypot(...long.map((value) => value - all / 12)) || 1
  let best: SoundKey = { root: 0, mode: 'major' }
  let most = -Infinity
  for (const mode of ['major', 'minor'] as const) {
    const usual = FITS[mode].reduce((sum, value) => sum + value, 0) / 12
    const own = Math.hypot(...FITS[mode].map((value) => value - usual))
    for (let root = 0; root < 12; root += 1) {
      let alike = 0
      FITS[mode].forEach((value, i) => {
        alike += (long[(root + i) % 12] - all / 12) * (value - usual)
      })
      const inside = SCALES[mode].reduce((sum, i) => sum + long[(root + i) % 12], 0)
      const fits = inside / all + (LIKENESS * alike) / (own * spread)
      if (fits <= most) continue
      most = fits
      best = { root, mode }
    }
  }
  return best
}
