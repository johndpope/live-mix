// What the makers of sound files write beside the samples, made fit to keep:
// texts short and printable, and numbers left out where nobody set them.

import { parseCamelot } from '../../core/music/camelot'
import { type FileFacts, type SoundKey } from '../types'

/** Facts while they are being gathered. */
export type GatheredFacts = { -readonly [Name in keyof FileFacts]: FileFacts[Name] }

const MOST_TEXTS = 20
const LONGEST_TEXT = 300
// An index keeps what a file says, and a recording cut into slices can have tens of thousands.
export const MOST_MARKERS = 1000

/**
 * Bytes as a text: in UTF-8, or in Latin-1 where they are not UTF-8, with the
 * letters and the signs that Windows has beside that. `isCut` is for the start
 * of a longer text, so that a letter the cut went through is no error.
 */
export function lettersOf(bytes: Uint8Array, isCut = false): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: isCut })
  } catch {
    return new TextDecoder('latin1').decode(bytes)
  }
}

/**
 * All of a file that is a text. Whoever wrote it wrote it for another program,
 * which can be of a time before every system wrote UTF-8. One in UTF-16 says so
 * in its first two bytes.
 */
export function textOf(bytes: Uint8Array): string {
  const [first, second] = bytes
  if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  return lettersOf(bytes)
}

/** A text as a file holds it: up to its first zero byte. What cannot be printed is taken out. */
export function readText(bytes: Uint8Array): string {
  const end = bytes.indexOf(0)
  const whole = end < 0 ? bytes : bytes.subarray(0, end)
  // No letter takes more than four bytes, so the rest would be cut off anyway.
  const used = whole.subarray(0, 4 * LONGEST_TEXT)
  return lettersOf(used, used.length < whole.length)
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim()
    .slice(0, LONGEST_TEXT)
    .replace(/[\uD800-\uDBFF]$/, '')
}

/** Adds a text to those a file carries, unless it is empty, there already, or one too many. */
export function addText(facts: GatheredFacts, text: string): void {
  const texts = facts.texts ?? []
  if (text === '' || texts.length >= MOST_TEXTS || texts.includes(text)) return
  facts.texts = [...texts, text]
}

/** What a music program files a loop under. A field it left open is an empty text. */
export interface Filing {
  readonly category: string
  readonly subcategory: string
  readonly genre: string
  readonly descriptors: readonly string[]
}

/** Adds what a loop is filed under: its kinds by themselves, and all of it among the texts. */
export function addFiling(facts: GatheredFacts, filing: Filing): void {
  const kinds = [filing.subcategory, filing.category].filter((kind) => kind !== '')
  if (kinds.length > 0) facts.kinds = kinds
  for (const text of [...kinds, filing.genre, ...filing.descriptors]) addText(facts, text)
}

/** A count or a tempo someone could have meant, or undefined for what is left when nobody did. */
export function within(value: number, least: number, most: number): number | undefined {
  return value >= least && value <= most ? value : undefined
}

export const asTempo = (value: number): number | undefined => within(value, 20, 400)
export const asBeats = (value: number): number | undefined => within(value, 1, 10_000)
/** Note 0 lies under what can be heard: it is there where no note was set. */
export const asNote = (value: number): number | undefined => within(value, 1, 127)

export function asMeter(beats: number, unit: number): readonly [number, number] | undefined {
  return within(beats, 1, 64) && within(unit, 1, 64) ? [beats, unit] : undefined
}

/** A tempo written as text: "92.5", "92,5 BPM". */
export function readTempo(text: string): number | undefined {
  const digits = /^\s*(\d+(?:[.,]\d+)?)/.exec(text)
  return digits ? asTempo(Number(digits[1].replace(',', '.'))) : undefined
}

const PITCH_CLASSES: Readonly<Record<string, number>> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}

/**
 * A key written as text: by its name ("F#m", "Bb major", "C", which is C
 * major), or by its place on a wheel of fifths, where A minor is 8A or 1m and
 * C major is 8B or 1d.
 */
export function readKey(text: string): SoundKey | undefined {
  const key = text.trim()
  const named = /^([A-G])\s*([#♯b♭]?)\s*(m|min|minor|maj|major)?\.?$/i.exec(key)
  // A small letter alone means a minor key to some and is careless to others, so it is left.
  if (named && (named[3] || /^[A-G]/.test(key))) {
    const [, letter, sign, mode = 'M'] = named
    const shift = sign === '' ? 0 : '#♯'.includes(sign) ? 1 : -1
    return {
      root: (PITCH_CLASSES[letter.toUpperCase()] + shift + 12) % 12,
      mode: mode === 'm' || /^min/i.test(mode) ? 'minor' : 'major',
    }
  }
  const open = /^(1[0-2]|[1-9])([dm])$/.exec(key)
  const wheel = open
    ? { number: ((Number(open[1]) + 6) % 12) + 1, letter: open[2] === 'm' ? 'A' : 'B' }
    : parseCamelot(key)
  if (!wheel) return undefined
  // One step round the wheel is a fifth up, which is seven semitones.
  const fifths = (wheel.number + 4) % 12
  return wheel.letter === 'A'
    ? { root: (9 + 7 * fifths) % 12, mode: 'minor' }
    : { root: (7 * fifths) % 12, mode: 'major' }
}
