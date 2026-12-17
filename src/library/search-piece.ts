// The wishes for a tempo, a key and a note, and what is asked of a sound that is to
// go into a piece: how little of it has to be changed for that. They are wishes as
// those in ./search-wish.ts are.

import { camelotDistance } from '../core/music/camelot'
import { keyName, noteName, pitchClassName } from './entry'
import { planFit, semitonesBetween } from './fit'
import { loopOf } from './loop'
import { type Named, type NamedNote } from './names'
import { type Card } from './search-card'
import { trust, WEIGHT, type Wish } from './search-wish'
import { type LibraryEntry, type LibrarySound, SOUND_FAMILIES, type SoundKey } from './types'

// --- A tempo, a key and a note ------------------------------------------------------------------

/** Two tempos this far apart are still near: a loop follows that much without harm. */
const NEAR_TEMPO = 0.06

/** One tempo, or from one to another. */
type AskedTempo = number | readonly [low: number, high: number]

export const within = (value: number, [low, high]: readonly [number, number]): boolean =>
  value >= low && value <= high

/** How near the tempo of an entry is to the one that was asked for, or whether it is in a range. */
export function tempoGrade(entry: LibraryEntry, asked: AskedTempo): number {
  if (entry.type === 'instrument' || !entry.tempo) return 0
  const near = (bpm: number) => {
    if (typeof asked !== 'number') return within(bpm, asked) ? 1 : 0
    const off = Math.abs(bpm / asked - 1)
    return off <= NEAR_TEMPO ? 1 - (0.5 * off) / NEAR_TEMPO : 0
  }
  const { value } = entry.tempo
  // A beat at 170 is one at 85 to whoever counts it so. A range leaves no doubt of how the rest is counted.
  const isOneBeat = typeof asked === 'number' || SOUND_FAMILIES[entry.family.value] === 'drums'
  return Math.max(near(value), isOneBeat ? 0.5 * Math.max(near(value * 2), near(value / 2)) : 0)
}

export function tempoWish(asked: AskedTempo): Wish {
  const tempoOf = ({ entry }: Card) => (entry.type === 'sound' ? entry.tempo : null)
  return {
    weight: WEIGHT.fit,
    grade: (card) => tempoGrade(card.entry, asked) * trust(tempoOf(card)?.sure ?? 0),
    why: (card) => `${String(Math.round((tempoOf(card)?.value ?? 0) * 10) / 10)} BPM`,
  }
}

/** Where a key stands on the circle of fifths, 1 to 12. A key and its relative share a place. */
function placeOf({ root, mode }: SoundKey): number {
  const major = mode === 'major' ? root : root + 3
  return ((major * 7 + 7) % 12) + 1
}

export function keyGrade(key: SoundKey, asked: SoundKey): number {
  const steps = camelotDistance(placeOf(key), placeOf(asked))
  if (steps > 1) return 0
  const same = key.mode === asked.mode
  return steps === 0 ? (same ? 1 : 0.9) : same ? 0.5 : 0.45
}

export function keyWish(asked: SoundKey): Wish {
  const keyOf = ({ entry }: Card) => (entry.type === 'sound' ? entry.key : null)
  return {
    weight: WEIGHT.fit,
    grade: (card) => {
      const key = keyOf(card)
      return key ? keyGrade(key.value, asked) * trust(key.sure) : 0
    },
    why: (card) => {
      const key = keyOf(card)?.value ?? asked
      const grade = keyGrade(key, asked)
      const said = `in ${keyName(key)}`
      if (grade === 1) return said
      return grade > 0.5
        ? `${said}, which has the notes of ${keyName(asked)}`
        : `${said}, which is next to ${keyName(asked)}`
    },
  }
}

export function noteWish({ pitchClass, midi }: NamedNote): Wish {
  const asked = midi === null ? pitchClassName(pitchClass) : noteName(midi)
  return {
    weight: WEIGHT.fit,
    grade: ({ entry }) => {
      if (entry.type === 'instrument') {
        return midi === null || (entry.lowNote <= midi && entry.highNote >= midi) ? 1 : 0
      }
      if (entry.note) {
        const { value, sure } = entry.note
        if (value % 12 !== pitchClass) return 0
        return (midi === null || midi === value ? 1 : 0.6) * trust(sure)
      }
      return entry.key?.value.root === pitchClass ? 0.9 * trust(entry.key.sure) : 0
    },
    why: ({ entry }) => {
      if (entry.type === 'instrument') return `plays ${asked}`
      if (entry.note) return `at ${noteName(entry.note.value)}`
      return entry.key ? `in ${keyName(entry.key.value)}` : ''
    },
  }
}

// --- A piece ------------------------------------------------------------------------------------

// What is played once, and rain, go into a piece of any tempo, and what plays
// notes into one of any key. A loop goes into one that is near enough.

/** How much less a loop is worth that has to be changed as much as one can be. */
const CHANGED = 0.8
/** What one is worth whose beats have to be counted at half or at double to go in. */
const RECOUNTED = 0.5
/** What one is worth that nobody knows the key of: it is left where it is, and may be out of tune with the rest. */
const NO_KEY_KNOWN = 0.3
/** What a single note is worth where something that goes on is asked for: it is in no tempo and in no key. */
const SINGLE = 0.5
/** From here on a name has said more of a key than its letter, which leaves open whether it is minor. */
const WITH_MODE = 0.6
/** As much as the length of a loop can be changed, as a part of it, and its pitch, in semitones. */
const MOST = { length: 0.25, pitch: 6 }

/** Whether a tempo is another one counted at half or at double. */
const isRecounted = (told: number, bpm: number): boolean => Math.abs(Math.log2(bpm / told)) > 0.5

export function pieceTempoWish(bpm: number, goesOn: boolean): Wish {
  const planOf = ({ entry }: Card) => {
    const loop = entry.type === 'sound' ? loopOf(entry) : undefined
    return loop === undefined || loop === 'bed' ? null : planFit(loop, { bpm })
  }
  // Nobody knows the tempo of a phrase that was played through once, but by its own word.
  const ofPhrase = ({ entry }: Card): number =>
    entry.type === 'sound' && entry.tempo ? tempoGrade(entry, bpm) * trust(entry.tempo.sure) : 0
  return {
    ...{ weight: WEIGHT.fit, of: 'order' },
    grade: (card) => {
      const { entry } = card
      const plan = planOf(card)
      if (!plan || entry.type === 'instrument') {
        const isBed = entry.type === 'sound' && loopOf(entry) === 'bed'
        return goesOn && !isBed ? Math.max(SINGLE, card.goes ? ofPhrase(card) : 0) : 1
      }
      if ('refused' in plan) return 0
      const { beats, tempo, heard } = entry
      const told = tempo?.value ?? (beats ? (beats.value * 60) / heard.seconds : bpm)
      const changed = Math.min(1, Math.abs(plan.ratio - 1) / MOST.length)
      const known = trust(Math.max(beats?.sure ?? 0, tempo?.sure ?? 0))
      return (1 - CHANGED * changed) * known * (isRecounted(told, bpm) ? RECOUNTED : 1)
    },
    why: (card) => (planOf(card) ? `goes round at ${String(bpm)} BPM` : ''),
  }
}

/** How much less a chord of a key is worth than the one the key is called after. */
const OF_THE_KEY = 0.05

/**
 * How far a chord has to be moved to be one of those on the seven notes of a key, as a part
 * of the most that a sound can be: not at all, or by a semitone or two.
 */
function chordChange({ value: { root, mode }, sure }: Named<SoundKey>, asked: SoundKey): number {
  const modes: readonly SoundKey['mode'][] = sure < WITH_MODE ? ['major', 'minor'] : [mode]
  const graded = (steps: number): number =>
    Math.max(
      ...modes.map((each) => keyGrade({ root: (root + steps + 12) % 12, mode: each }, asked)),
    )
  if (graded(0) === 1) return 0
  const steps = [0, 1, 2].find((each) => Math.max(graded(each), graded(-each)) > 0) ?? MOST.pitch
  return steps === 0 ? OF_THE_KEY : steps / MOST.pitch
}

export function pieceKeyWish(asked: SoundKey, goesOn: boolean): Wish {
  /** The key it has to leave, null for what goes into any, and undefined where nobody knows which it is in. */
  const keyOf = ({ entry }: Card): LibrarySound['key'] | undefined => {
    if (entry.type === 'instrument' || (entry.note && !entry.loop.value)) return null
    const group = SOUND_FAMILIES[entry.family.value]
    return group === 'drums' || group === 'effects' ? null : (entry.key ?? undefined)
  }
  return {
    ...{ weight: WEIGHT.fit, of: 'order' },
    grade: (card) => {
      const key = keyOf(card)
      const most = goesOn && !card.goes ? SINGLE : 1
      if (key === null) return most
      if (key === undefined) return NO_KEY_KNOWN
      // What is struck once is a chord, and no music in the key that its name says.
      const changed = card.goes
        ? Math.abs(semitonesBetween(key.value, asked)) / MOST.pitch
        : chordChange(key, asked)
      return (1 - CHANGED * changed) * trust(key.sure) * most
    },
    why: (card) => (keyOf(card) ? `can be in ${keyName(asked)}` : ''),
  }
}
