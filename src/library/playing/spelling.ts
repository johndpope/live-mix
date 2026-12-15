// How notes and keys are called, as the pieces' notation has it: a letter, a
// sharp or a flat and an octave, with 60 as C4. Every black key has two names,
// and the key says which of them is meant: F# in E minor, Bb in F major.

import { type SoundKey } from '../types'

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

const classOf = (note: number): number => ((Math.round(note) % 12) + 12) % 12

/** A note's name with no octave. */
export const className = (note: number, flats: boolean): string =>
  (flats ? FLATS : SHARPS)[classOf(note)]

/** A MIDI note's name: `F#3`. */
export const noteName = (note: number, flats: boolean): string =>
  `${className(note, flats)}${Math.floor(Math.round(note) / 12) - 1}`

/** Whether a key is written with flats, by its own signature. */
export function usesFlats({ root, mode }: SoundKey): boolean {
  const major = (root + (mode === 'minor' ? 3 : 0)) % 12
  // Six sharps and six flats are the same notes: there it is Eb minor and F# major.
  return major === 6 ? mode === 'minor' : [1, 3, 5, 8, 10].includes(major)
}

/** A key's name: `Bb major`. */
export const keyName = (key: SoundKey): string =>
  `${className(key.root, usesFlats(key))} ${key.mode}`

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
 * How well each of the twelve notes over the tonic fits a key, as listeners
 * rated them in the probe-tone experiments of Krumhansl and Kessler (1982).
 */
const FITS: Readonly<Record<SoundKey['mode'], readonly number[]>> = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
}
const SCALES: typeof FITS = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] }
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
