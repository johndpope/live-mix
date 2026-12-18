// The sentences a playing is told in, beside its rows: how it is counted, what
// key its notes fit, how it is tuned, and where in it something is.

import { className, keyName, usesFlats } from '../keys'
import { type Count } from './beats'
import { noteName, tuningOf } from './spelling'
import { strokesSure } from './sure'
import { type DrumHeard, type Playing } from './types'

/** What a text is put together from, with as many of its rows as there is room for. */
export interface Told {
  /** What it is, in a sentence. */
  readonly head: string
  /** How many bars, or stretches of a free recording, there are rows for. */
  readonly parts: number
  /** The rows of so many of them. */
  readonly rows: (parts: number) => readonly string[]
  /** What is said after the rows, when so many of them are written. */
  readonly after: (parts: number) => readonly string[]
}

/** What is this far from its place is said to be late or early, in ms. */
const LATE_MS = 10
/** And what is this far from the usual tuning is said to be tuned high or low, in cents. */
const TUNED_CENTS = 15
/** So many places that were not clear are named, and the rest are counted. */
const NAMED = 6

export const counted = (count: number, word: string): string =>
  `${count} ${word}${count === 1 ? '' : 's'}`

export const percent = (share: number): string => `${Math.round(100 * share)} percent`

/** `kick, snare and hat`. */
export function listed(words: readonly string[]): string {
  const last = words.length - 1
  return last < 1 ? words.join('') : `${words.slice(0, last).join(', ')} and ${words[last]}`
}

const STEP_NAMES: Readonly<Record<number, string>> = {
  1: 'quarters',
  2: 'eighths',
  3: 'triplets of eighths',
  4: 'sixteenths',
}

/** What something counts in, how it is played beside that, and how much of it no step has. `more` goes on with the first sentence. */
export function timing(what: string, count: Count, more = ''): string {
  const { step, swing, lateSec, looseSec, between, places } = count
  const late = Math.round(1000 * lateSec)
  const loose = Math.round(1000 * looseSec)
  const words = [`${what} in ${STEP_NAMES[Math.round(1 / step)]}`]
  if (swing > 0.5) words.push(`swung, ${percent(swing)}`)
  if (Math.abs(late) >= LATE_MS) {
    words.push(`${late > 0 ? 'late' : 'early'} by ${Math.abs(late)} ms on average`)
  }
  if (loose > 0) words.push(`give or take ${loose} ms`)
  const counts = `${words.join(', ')}${more}.`
  if (between === 0) return counts
  return `${counts} Between these steps, and so written on the nearest: ${between} of ${places.length}.`
}

/** Which keys its notes fit: the one and its relative, which has the same notes. */
function keyed({ key }: Playing): string {
  if (!key) return ''
  const minor = key.mode === 'minor'
  const other = className(key.root + (minor ? 3 : 9), usesFlats(key))
  return `Its notes fit ${keyName(key)} and ${other} ${minor ? 'major' : 'minor'} best.`
}

/** How far it is from the usual tuning, from its offset in semitones. */
function tuned(offset: number): string {
  const cents = Math.round(100 * offset)
  if (Math.abs(cents) < TUNED_CENTS) return ''
  const way = cents > 0 ? 'high' : 'low'
  return `It is tuned ${Math.abs(cents)} cents ${way}, and its notes are named without that.`
}

/** How the notes of a playing are named, and what is said of that beside its rows. */
export function named(playing: Playing): {
  readonly name: (note: number) => string
  readonly said: readonly string[]
} {
  const flats = playing.key !== null && usesFlats(playing.key)
  const tuning = tuningOf(
    playing.notes.map(({ note, atSec, endSec }) => ({ note, seconds: endSec - atSec })),
  )
  return {
    name: (note) => noteName(note - tuning, flats),
    said: [keyed(playing), playing.notes.length > 0 ? tuned(tuning) : ''],
  }
}

/** From the lowest of some notes to the highest: `A3 to E4`, or the one there is. */
export function rangeOf(
  notes: readonly { readonly note: number }[],
  name: (note: number) => string,
): string {
  let low = Infinity
  let high = -Infinity
  for (const { note } of notes) {
    low = Math.min(low, note)
    high = Math.max(high, note)
  }
  return [...new Set([name(low), name(high)])].join(' to ')
}

/** Whether its chords are broken into their notes, which are then one row and no two voices. */
export const isBroken = ({ kind, notes }: Playing): boolean =>
  kind === 'chords' && notes.length > 0 && notes.every(({ voice }) => voice === undefined)

/** How chords are played, as the first words on them. */
export const chordsAre = (playing: Playing): string =>
  isBroken(playing) ? 'Chords broken into their notes' : 'Several notes at once'

/** The drums that are struck over notes, as the end of the sentence on these. */
export function overIt({ kind, strokes }: Playing): string {
  if (strokes.length === 0) return ''
  const them = kind === 'line' ? 'it' : 'them'
  return `, with drums over ${them}: ${counted(strokes.length, 'stroke')}, ${percent(strokesSure(strokes))} sure`
}

/** The drums in the order they are told in. */
export const DRUMS: readonly DrumHeard[] = [
  'kick',
  'snare',
  'hat',
  'open hat',
  'tom',
  'cymbal',
  'percussion',
]

/** How often each drum is struck over notes that go by no beat. */
export function drumsOver({ strokes }: Playing): string {
  if (strokes.length === 0) return ''
  const each = DRUMS.flatMap((drum) => {
    const count = strokes.filter(({ drums }) => drums.includes(drum)).length
    return count > 0 ? [counted(count, drum)] : []
  })
  return `Drums are struck over it: ${listed(each)}.`
}

/** The sentence on what was not clear, or none. */
export const unclear = (what: readonly string[]): string =>
  what.length === 0 ? '' : `Not clear: ${what.join('; ')}.`

/** Something that was not clear, by what and where it is. */
export interface Doubt {
  readonly what: string
  readonly sure: number
}

/** What was not clear by name: the least sure of it, in order, and how much more there is. */
export function placesOf(doubts: readonly Doubt[]): string[] {
  const all = doubts.map(({ what }) => what)
  if (all.length <= NAMED + 1) return all
  const least = [...doubts].sort((a, b) => a.sure - b.sure).slice(0, NAMED)
  const named = doubts.filter((doubt) => least.includes(doubt)).map(({ what }) => what)
  return [...named, `${all.length - NAMED} more`]
}
