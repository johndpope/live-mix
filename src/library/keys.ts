// What holds of every key, wherever it was heard or read. A key and its relative
// have the same seven notes, so what goes by the notes of a key, and not by what
// it is called after, asks for its signature.

import { type SoundKey } from './types'

/** The root of the major key with the same seven notes: C for A minor as for C major. */
export const signature = ({ root, mode }: SoundKey): number =>
  mode === 'major' ? root : (root + 3) % 12

/** The notes of a key over its tonic. */
export const SCALES: Readonly<Record<SoundKey['mode'], readonly number[]>> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
}

/**
 * How well each of the twelve notes over the tonic fits a key, as listeners
 * rated them in the probe-tone experiments of Krumhansl and Kessler (1982).
 */
export const FITS: Readonly<Record<SoundKey['mode'], readonly number[]>> = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
}

const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const

/** Which of the twelve notes one is, in any octave. */
export const classOf = (note: number): number => ((Math.round(note) % 12) + 12) % 12

/** A note's name with no octave. */
export const className = (note: number, flats: boolean): string =>
  (flats ? FLATS : SHARPS)[classOf(note)]

/** Whether a key is written with flats, by its own signature. */
export function usesFlats(key: SoundKey): boolean {
  const major = signature(key)
  // Six sharps and six flats are the same notes: there it is Eb minor and F# major.
  return major === 6 ? key.mode === 'minor' : [1, 3, 5, 8, 10].includes(major)
}

/** A key's name: `Bb major`. */
export const keyName = (key: SoundKey): string =>
  `${className(key.root, usesFlats(key))} ${key.mode}`
