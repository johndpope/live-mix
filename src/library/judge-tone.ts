// The note of a sound that has one, and the key of one that has several. A letter
// in a name can be either, a label or a word, and what was heard tells which.
//
// A letter that is a key gives its root, and what was heard whether it is major
// or minor. Where that was not heard nobody knows it, and it is not guessed:
// a minor loop that is taken for a major one is moved three semitones wrong.

import { type Claim, CLEARLY, type Evidence, GUESS, settle, told } from './judge-claims'
import { modeAt } from './key-fit'
import { signature } from './keys'
import {
  type Fact,
  type FactSource,
  type Heard,
  type HeardSound,
  type LibrarySound,
  type SoundFamily,
  type SoundGroup,
  type SoundKey,
} from './types'

/** How far a pitch is from the nearest note of a pitch class, in semitones, -6 to 6. */
export function offClass(pitch: number, pitchClass: number): number {
  const above = (((pitch - pitchClass) % 12) + 12) % 12
  return above > 6 ? above - 12 : above
}

/** A recording is seldom farther than this from the note it is named for. */
export const SAME_NOTE = 0.6

/** A note that a file or a name gives, as one of twelve or as a key of a keyboard. */
export interface Root {
  readonly pitchClass: number
  readonly midi: number | null
  readonly from: FactSource
  readonly sure: number
}

/**
 * Whether a note that is written was heard, in whatever octave: as the one of a sound, or in the
 * major chord on it that the overtones of one stroke are, where its octave says that it is a note.
 */
export function wasHeard(
  { pitchClass, midi }: Pick<Root, 'pitchClass' | 'midi'>,
  { pitch, key, noteShares = [], onsetsSec }: HeardSound,
): boolean {
  if (pitch) {
    return pitch.sure >= GUESS && Math.abs(offClass(pitch.value, pitchClass)) <= SAME_NOTE
  }
  // The seventh of the overtones is a note of the minor key on that root. Their third is not.
  const [minorThird, third] = [3, 4].map((up) => noteShares[(pitchClass + up) % 12])
  const isMajor = key?.value.mode === 'major' || third > minorThird
  return key?.value.root === pitchClass && isMajor && midi !== null && onsetsSec.length < 2
}

/** How sure a letter is that only the sound speaks for. */
const LOOSE = 0.45

/** The notes that a file and a name give, but for a 60 that nobody chose. */
export function rootsOf({ header: { facts }, heard, named }: Evidence): Root[] {
  const roots: Root[] = []
  const midi = facts.rootNote
  const said = named.note?.value
  // Programs that write this field put 60 in it when there was nothing to write. It stands
  // when the name says so too, which is C3 to those who count from there, or the sound does.
  const agrees =
    (said?.pitchClass === 0 && [null, 48, 60].includes(said.midi)) ||
    (heard.pitch !== null && Math.abs(heard.pitch.value - 60) <= SAME_NOTE)
  if (midi !== undefined && (midi !== 60 || agrees)) {
    roots.push({ pitchClass: midi % 12, midi, from: 'file', sure: 0.9 })
  }
  if (named.note) roots.push({ ...named.note.value, from: 'name', sure: named.note.sure })
  // A letter that could be anything is the note of one stroke that has it.
  const loose = heard.onsetsSec.length < 2 && named.letters.find((each) => wasHeard(each, heard))
  if (loose) roots.push({ ...loose, from: 'name', sure: LOOSE })
  return roots
}

/** The note that a sound plays at its own speed. */
export function noteOf(
  evidence: Evidence,
  roots: readonly Root[],
  loop: boolean,
): Fact<number> | null {
  const { pitch } = evidence.heard
  const claims: Claim<number | null>[] = told(evidence.corrections, 'note')
  // Of a file and a name that say two notes, the one that was clearly heard comes first.
  const isHeard = ({ pitchClass }: Root): boolean =>
    pitch !== null &&
    pitch.sure >= CLEARLY &&
    Math.abs(offClass(pitch.value, pitchClass)) <= SAME_NOTE
  const inOrder = [...roots].sort((a, b) => Number(isHeard(b)) - Number(isHeard(a)))
  for (const { pitchClass, midi, from, sure } of inOrder) {
    if (pitch && (midi === null || pitch.sure >= GUESS)) {
      // The letter is theirs and the octave is the one heard: makers count octaves in two ways.
      const off = offClass(pitch.value, pitchClass)
      const agrees = Math.abs(off) <= SAME_NOTE
      const value = agrees || midi === null ? Math.round(pitch.value - off) : midi
      claims.push({ value, from, sure })
    } else if (midi !== null && !loop) {
      // The letter on a loop is its key. What is hit once is played from the note it is named for,
      // also when it has several, as a bell has and a chord.
      claims.push({ value: midi, from, sure })
    }
  }
  if (pitch) {
    const nearest = claims.find(
      ({ value }) => value !== null && Math.abs(value - pitch.value) <= SAME_NOTE,
    )
    claims.push({
      value: nearest?.value ?? Math.round(pitch.value),
      from: 'sound',
      sure: pitch.sure,
    })
  }
  return settle(claims, (a, b) => (a === b ? 1 : (a - b) % 12 === 0 ? 0 : -1))
}

/** How many notes of one key are not in the other, which is how far apart they are on the circle of fifths. */
function apart(a: SoundKey, b: SoundKey): number {
  const fifths = ((((signature(a) - signature(b)) * 7) % 12) + 12) % 12
  return Math.min(fifths, 12 - fifths)
}

/**
 * Whether the key of a letter is major or minor, or null where nobody knows. The letter is the
 * word of whoever made the sound, and the notes that were heard tell the mode at it. A program
 * from before they were kept has left the key it heard: the mode is then the one that has the
 * notes of that, or more of them.
 */
function modeOf(root: number, { key, noteShares }: HeardSound): Heard<SoundKey['mode']> | null {
  if (noteShares) return modeAt(root, noteShares)
  if (!key) return null
  const toMajor = apart({ root, mode: 'major' }, key.value)
  const toMinor = apart({ root, mode: 'minor' }, key.value)
  const value = toMinor < toMajor ? 'minor' : 'major'
  if (Math.min(toMajor, toMinor) === 0) return { value, sure: 0.75 }
  return key.sure >= GUESS ? { value, sure: 0.6 } : null
}

/** What is one chord, or lasts on one: the letter in its name is its key as much as its note. */
const CHORDAL: ReadonlySet<SoundFamily> = new Set(['pad', 'stab', 'choir', 'texture', 'ambience'])
/** What plays one note each time that it is struck. */
const SINGLE: ReadonlySet<SoundFamily> = new Set(['bass', 'mallet', 'bell'])
/** But where its name says that it is several: "Bell Chord", "Vibes Min7". */
const CHORDS = new Set('chord min maj minor major sus dim aug'.split(' '))

/** A name is this sure of a key in full that stands in it, and less of the one of a folder. */
export const OWN_KEY = 0.88
/**
 * And no surer than this where it is of drums, which have none: it is the key of the piece
 * that they were made for. The one of their folder is that of what else lies there.
 */
const OF_DRUMS = 0.6

/**
 * A letter is never surer of a key than this, however clearly its mode was heard. How often such a
 * mode is right was counted at roots that are known, and a letter can be something else. So the
 * key in full that a name or a folder says stays above it.
 */
const OF_LETTER = 0.75

/** What was found of a sound before its key is looked for. */
interface Found {
  readonly family: SoundFamily
  /** The group of the family, or the one that its name says where nothing says which of it. */
  readonly group: SoundGroup
  readonly loop: boolean
  /** Whether it has a tempo, as a line that is sung once can have. */
  readonly isInTime: boolean
}

/** A letter that is a key: its root, how sure that is, and its mode, null where nobody knows it. */
interface Lettered extends Claim<number> {
  readonly mode: Heard<SoundKey['mode']> | null
}

/**
 * The letters that are a key, those of the name first. A letter on what goes round
 * is its key. On what is played once it is the note, unless that is a chord, a pad,
 * or a line in time with a piece, or another note was heard where somebody sings.
 * The letter of the kit that it lies in is a key of what is in time with the others.
 */
function letters(
  { header: { facts }, heard, named }: Evidence,
  roots: readonly Root[],
  { family, group, loop, isInTime }: Found,
): Lettered[] {
  const isKey = ({ pitchClass, midi, from }: Root): boolean => {
    // A file with no tempo has its root note for whoever makes an instrument of it.
    if (from === 'file') return loop && (facts.tempo ?? facts.beats) !== undefined
    if (named.key) return false
    if (loop) return true
    if (midi !== null) return false
    if (CHORDAL.has(family) || named.tags.includes('chord')) return true
    if (heard.pitch && Math.abs(offClass(heard.pitch.value, pitchClass)) <= SAME_NOTE) return false
    return isInTime || heard.key !== null || (heard.pitch !== null && group === 'voice')
  }
  const own = [...roots].reverse().filter(isKey)
  const kit =
    named.kit?.mode === null && !named.key && isInTime
      ? [{ pitchClass: named.kit.root, from: 'name' as const, sure: GUESS }]
      : []
  return [...own, ...kit].map(({ pitchClass, from, sure }) => ({
    ...{ value: pitchClass, from, mode: modeOf(pitchClass, heard) },
    // Where it was taken for a key it is more than any letter.
    sure: Math.max(GUESS, sure),
  }))
}

/** Whether a sound is one note, whose overtones are what was heard of a key in it. */
function isOneNote({ heard, named }: Evidence, roots: readonly Root[], found: Found): boolean {
  if (found.loop || heard.onsetsSec.length > 1) return false
  if (named.tags.some((tag) => CHORDS.has(tag))) return false
  const isWritten = roots.some(({ midi }) => midi !== null) && !CHORDAL.has(found.family)
  return isWritten || SINGLE.has(found.family)
}

/** The key of a sound of several notes, or the root of it alone where nobody knows the mode. */
export function keyOf(
  evidence: Evidence,
  roots: readonly Root[],
  found: Found,
): Pick<LibrarySound, 'key' | 'keyRoot'> {
  const { header, heard, named, corrections } = evidence
  const claims: Claim<SoundKey | null>[] = told(corrections, 'key')
  if (header.facts.key) claims.push({ value: header.facts.key, from: 'file', sure: 0.9 })
  const isDrums = found.group === 'drums'
  if (named.key && (!isDrums || named.key.sure >= OWN_KEY)) {
    const { value, sure } = named.key
    claims.push({ value, from: 'name', sure: isDrums ? Math.min(sure, OF_DRUMS) : sure })
  }
  // A letter by drums tells two of them apart, and what is heard of a key in them is their tuning.
  if (!isDrums) {
    const lettered = letters(evidence, roots, found)
    const isSaid = claims.some(({ sure }) => sure >= GUESS)
    if (!isSaid && lettered.at(0)?.mode === null) {
      const root = settle(lettered, (a, b) => (a === b ? 1 : -1))
      return { key: null, ...(root && { keyRoot: root }) }
    }
    for (const { value: root, from, mode } of lettered) {
      if (!mode) continue
      const sure = Math.min(mode.sure, OF_LETTER)
      claims.push({ value: { root, mode: mode.value }, from, sure })
    }
    const isKey = heard.key && heard.key.sure >= GUESS && !isOneNote(evidence, roots, found)
    if (isKey) claims.push({ ...heard.key, from: 'sound' })
  }
  const key = settle(claims, (a, b) => {
    if (a.root === b.root && a.mode === b.mode) return 1
    return signature(a) === signature(b) ? 0 : -1
  })
  return { key }
}
