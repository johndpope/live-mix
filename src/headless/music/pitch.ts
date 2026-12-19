// The names of notes and of keys, read and written. A note is a letter, what
// raises or lowers it and an octave, and C4 is MIDI 60: a name means one note
// here, whatever octave another program calls middle C. Reading answers with
// nothing when a text is no name. What to say about that is the business of
// whoever knows where the text stood.

import { mod, noteAt } from '../../core/makers/key'
import { FACTORY_MODES } from '../../dsp/factory/key'
import { editDistance } from '../names'
import { type MusicKey } from './types'

const LETTERS: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

// A letter, then one or two sharps or flats, as typed or as printed. An `x` is
// how a double sharp is printed.
const CLASS = '([A-Ga-g])([#♯]{1,2}|[b♭]{1,2}|x|)'
const PITCH_CLASS = new RegExp(`^${CLASS}$`)
const PITCH = new RegExp(`^${CLASS}(-1|\\d)$`)
const KEY = new RegExp(`^${CLASS}([^]*)$`)

const trimmed = (text: unknown): string => (typeof text === 'string' ? text.trim() : '')

/** The semitones from C of a letter with its sharps or flats: under 0 for Cb, over 11 for B#. */
function fromC(letter: string, accidentals: string): number {
  const each = accidentals === 'x' ? 2 : /[b♭]/.test(accidentals) ? -1 : 1
  return LETTERS[letter.toUpperCase()] + each * accidentals.length
}

/** The MIDI note of a name (`C4`, `F#3`, `E♭4`) or of a whole number from 0 to 127. */
export function readPitch(text: string): number | undefined {
  const name = trimmed(text)
  const match = PITCH.exec(name)
  const note = match
    ? 12 * (Number(match[3]) + 1) + fromC(match[1], match[2])
    : /^\d{1,3}$/.test(name)
      ? Number(name)
      : NaN
  return note >= 0 && note <= 127 ? note : undefined
}

/** The pitch class of a name with no octave (`D`, `F#`, `Bb`): 0 for C to 11 for B. */
export function readPitchClass(text: string): number | undefined {
  const match = PITCH_CLASS.exec(trimmed(text))
  return match ? mod(fromC(match[1], match[2]), 12) : undefined
}

/** The name of a MIDI note in plain letters: `A#2`, or `Bb2` with `flats`. */
export function pitchName(note: number, flats = false): string {
  const whole = Math.round(note)
  return `${(flats ? FLATS : SHARPS)[mod(whole, 12)]}${Math.floor(whole / 12) - 1}`
}

/** Every note by both of its names, from the middle outwards, to hold a mistyped one against. */
const EVERY_NAME: readonly string[] = [
  ...new Set(
    Array.from({ length: 128 }, (_, note) => note)
      .sort((a, b) => Math.abs(a - 60) - Math.abs(b - 60))
      .flatMap((note) => [pitchName(note), pitchName(note, true)]),
  ),
]

/** A note and something more, as `C4/4` is. */
const BEGUN = new RegExp(`^${CLASS}(-1|\\d)(?!\\d)`)
/** A note with its sharps or flats on the wrong side of the octave: `D4#`. */
const TURNED = /^([A-G])(-1|\d)([#♯]{1,2}|[b♭]{1,2})$/
/** The name of a note with an octave of any number. */
const ANY_OCTAVE = new RegExp(`^(${CLASS})(-?\\d+)$`)

/** Up to three notes a text that names none was most likely meant to be, the likeliest first. */
export function nearestPitches(text: string): string[] {
  // The letter is taken as meant: the slip is in what follows it, or is a sign before it.
  const meant = /^[^a-z]*([a-h].*)/is.exec(trimmed(text).slice(0, 8))?.[1]
  if (meant === undefined) return []
  // Where B flat is called B, B is called H. A flat written as a capital is one all the same.
  const letter = meant[0].toUpperCase().replace('H', 'B')
  const name = (letter + meant.slice(1).replace(/^B/, 'b')).replace(TURNED, '$1$3$2')
  if (readPitch(name) !== undefined) return [name]
  if (readPitchClass(name) !== undefined) return [`${name}4`]
  const begun = BEGUN.exec(name)?.[0]
  if (begun !== undefined && readPitch(begun) !== undefined) return [begun]
  const high = ANY_OCTAVE.exec(name)
  if (high) {
    // An octave there is none of: the last one on that side that has the note.
    const octaves = Number(high[4]) > 4 ? [9, 8] : [-1, 0]
    const inside = octaves.map((octave) => `${high[1]}${octave}`)
    return inside.filter((note) => readPitch(note) !== undefined).slice(0, 1)
  }
  const near = EVERY_NAME.filter(
    (note) =>
      note.startsWith(name[0]) &&
      Math.abs(note.length - name.length) < 2 &&
      editDistance(name, note) === 1,
  )
  // The shortest first: a sign too many is a likelier slip than a wrong one.
  return near.sort((a, b) => a.length - b.length).slice(0, 3)
}

/** The scales a key can have, as semitones above its tonic. */
export const SCALES: Readonly<Record<string, readonly number[]>> = {
  ...FACTORY_MODES,
  locrian: [0, 1, 3, 5, 6, 8, 10],
  'harmonic minor': [0, 2, 3, 5, 7, 8, 11],
  'melodic minor': [0, 2, 3, 5, 7, 9, 11],
  'major pentatonic': [0, 2, 4, 7, 9],
  'minor pentatonic': [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
}

/** What else people call some of them. */
const OTHER_NAMES: Readonly<Record<string, string>> = {
  maj: 'major',
  ionian: 'major',
  min: 'minor',
  aeolian: 'minor',
  'natural minor': 'minor',
}

/** A scale's name in `SCALES`, from what stood after a tonic: nothing is major, as in `Bb`. */
function scaleName(written: string): string | undefined {
  // Of the single letters, and of those alone, the case tells the two apart.
  if (written === '' || written === 'M') return 'major'
  if (written === 'm') return 'minor'
  const words = written.toLowerCase().split(/[\s_-]+/)
  const name = words.filter((word) => word !== '').join(' ')
  if (Object.hasOwn(OTHER_NAMES, name)) return OTHER_NAMES[name]
  return Object.hasOwn(SCALES, name) ? name : undefined
}

/** The key a text names: `D minor`, `Dm`, `Bb`, `F# major`, `D dorian`, `A minor pentatonic`. */
export function readKey(text: string): MusicKey | undefined {
  const match = KEY.exec(trimmed(text))
  const scale = match ? scaleName(match[3].trim()) : undefined
  if (!match || scale === undefined) return undefined
  return { root: mod(fromC(match[1], match[2]), 12), scale, steps: SCALES[scale] }
}

/** How far a scale's tonic stands above the tonic of the major key that shares its signature. */
const ABOVE_MAJOR: Readonly<Record<string, number>> = {
  major: 0,
  'major pentatonic': 0,
  dorian: 2,
  phrygian: 4,
  lydian: 5,
  mixolydian: 7,
  locrian: 11,
}
/** Every scale that is not named above is a minor one, and is signed as its minor key is. */
const MINOR_ABOVE_MAJOR = 9

/** Whether a key is usually written with flats, by its own signature or its relative major's. */
export function usesFlats(key: MusicKey): boolean {
  const major = mod(key.root - (ABOVE_MAJOR[key.scale] ?? MINOR_ABOVE_MAJOR), 12)
  // Six sharps and six flats are the same notes. There the tonic goes by its more usual name:
  // Eb minor and F# major.
  if (major === 6) return [3, 5, 8, 10].includes(key.root)
  return [1, 3, 5, 8, 10].includes(major)
}

/** The major or minor key with the same notes: for a mode of a major key that one, and for a minor scale its tonic's own. */
export function plainKey({ root, scale }: MusicKey): { root: number; mode: 'major' | 'minor' } {
  const above = Object.hasOwn(ABOVE_MAJOR, scale) ? ABOVE_MAJOR[scale] : undefined
  if (above === undefined) return { root, mode: 'minor' }
  return { root: mod(root - above, 12), mode: 'major' }
}

/** A key for what is brought to it: the major or minor one with its notes, and its own beside that where the two begin on other notes. */
export function keyToMeet(key: MusicKey): ReturnType<typeof plainKey> & {
  readonly own?: { readonly root: number; readonly scale: string }
} {
  const plain = plainKey(key)
  return plain.root === key.root ? plain : { ...plain, own: { root: key.root, scale: key.scale } }
}

/** A key's name, which `readKey` reads back: `Bb major`, `F# dorian`. */
export function keyName(key: MusicKey): string {
  return `${(usesFlats(key) ? FLATS : SHARPS)[mod(key.root, 12)]} ${key.scale}`
}

/** Whether a note is one of the key's, in any octave. */
export function inKey(key: MusicKey, note: number): boolean {
  return key.steps.includes(mod(note - key.root, 12))
}

/**
 * Where a note stands in a key, counted in steps of the scale from the tonic
 * over MIDI 0. One that is not in the scale stands where the note under it does.
 */
export function stepUnder(key: MusicKey, note: number): number {
  const octave = Math.floor((note - key.root) / 12)
  const above = note - key.root - 12 * octave
  return octave * key.steps.length + key.steps.filter((step) => step <= above).length - 1
}

/**
 * The note `steps` of the scale away from `note`, up or down. A note that is
 * not in the scale keeps its distance above the scale note under it, so a
 * passing note is still one where the tune has moved to.
 */
export function stepInKey(key: MusicKey, note: number, steps: number): number {
  const under = stepUnder(key, note)
  return noteAt(key, under + steps) + note - noteAt(key, under)
}
