// The wishes for a tempo, a key and a note, and what is asked of a sound that is to
// go into a piece: how little of it has to be changed for that. They are wishes as
// those in ./search-wish.ts are. A sound of another key or note counts against
// itself: what has none that anybody knows comes before it. And they count in full
// for what was asked for alone: a horn at the right note is still no trombone.

import { camelotDistance } from '../core/music/camelot'
import { keyName, noteName, pitchClassName, rootName } from './entry'
import { FARTHEST, keyToLeave, MOST_CHANGED, planFit, semitonesBetween } from './fit'
import { signature } from './keys'
import { loopOf } from './loop'
import { type AskedFamily, type NamedNote } from './names'
import { type Card } from './search-card'
import { CALLED_AFTER, MET_WELL, NOT_MET, trust, WEIGHT, type Wish } from './search-wish'
import { isOtherThan, isThingOf, saysSo, saysWhich } from './search-words'
import { type LibraryEntry, type PieceKey, SOUND_FAMILIES, type SoundKey } from './types'

// --- A tempo, a key and a note ------------------------------------------------------------------

/**
 * What a sound is worth where nobody knows its key: it may be out of tune with the rest. That is
 * less than one is worth that has the right one, and more than one that stays in another.
 */
const NO_KEY_KNOWN = 0.3
/** What a loop is worth whose key begins with the note that was asked for: it comes by that, and is not at it. */
const OF_ITS_KEY = 0.5
/** What counts against a sound that has another key or another note than was asked for. */
const ANOTHER = -0.3
/** What has the notes of the key that was asked for, and is called after another, is worth so much. */
const OF_ITS_NOTES = 0.95
/** Under this the mode of a key is as doubtful as the key is. */
const WITH_MODE = 0.6
/** And so sure it is that a root of which no more is known is that of the one of its two keys that was asked for. */
const EITHER = 0.5

/**
 * Over this a sound is in the key that was asked for, or has its notes. One that has to be brought
 * there from two semitones away, or that is only next to it, goes for it and is no other choice
 * beside one that is.
 */
const IN_KEY = 0.75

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
function placeOf(key: SoundKey): number {
  return ((signature(key) * 7 + 7) % 12) + 1
}

const MODES: readonly SoundKey['mode'][] = ['major', 'minor']

/** The key of an entry: one, or the two that it can be where no more than its root is known. */
interface Keyed {
  readonly root: number
  readonly modes: readonly SoundKey['mode'][]
  readonly sure: number
}

function keyedIn(entry: LibraryEntry): Keyed | null {
  if (entry.type === 'instrument') return null
  const { key, keyRoot } = entry
  if (key) return { root: key.value.root, modes: [key.value.mode], sure: key.sure }
  return keyRoot ? { root: keyRoot.value, modes: MODES, sure: EITHER } : null
}

/** How near the key of an entry is to the one that was asked for: that one of the two it can be which is nearer. */
const nearest = ({ root, modes }: Omit<Keyed, 'sure'>, asked: SoundKey): number =>
  Math.max(...modes.map((mode) => keyGrade({ root, mode }, asked)))

/** Whether the key of an entry is, or can be, the one that was asked for or one near it. */
export function isNearKey(entry: LibraryEntry, asked: SoundKey): boolean {
  const keyed = keyedIn(entry)
  return keyed !== null && nearest(keyed, asked) > 0
}

function keyGrade(key: SoundKey, asked: SoundKey): number {
  const steps = camelotDistance(placeOf(key), placeOf(asked))
  if (steps > 1) return 0
  const same = key.mode === asked.mode
  return steps === 0 ? (same ? 1 : 0.9) : same ? 0.5 : 0.45
}

/**
 * How well something goes into a key that is played once, and so stays in its own: the less
 * the farther that is, and against it where it is another.
 */
function staying({ root, modes, sure }: Keyed, asked: SoundKey): number {
  const near = nearest({ root, modes: sure < WITH_MODE ? MODES : modes }, asked)
  return near === 1 ? 1 : near > 0.5 ? OF_ITS_NOTES : ANOTHER * (1 - near)
}

export function keyWish(asked: SoundKey): Wish {
  return {
    ...{ weight: WEIGHT.fit, over: IN_KEY },
    grade: (card) => {
      const keyed = keyedIn(card.entry)
      if (!keyed) return NO_KEY_KNOWN
      return (card.goes ? nearest(keyed, asked) : staying(keyed, asked)) * trust(keyed.sure)
    },
    why: ({ entry }) => {
      const keyed = keyedIn(entry)
      if (!keyed) return ''
      const { root, modes } = keyed
      if (modes.length > 1) return `in ${rootName(root)}`
      const key = { root, mode: modes[0] }
      const grade = keyGrade(key, asked)
      const said = `in ${grade > 0 ? keyName(key) : pitchClassName(root)}`
      if (grade === 1 || grade === 0) return said
      return grade > 0.5
        ? `${said}, which has the notes of ${keyName(asked)}`
        : `${said}, which is next to ${keyName(asked)}`
    },
  }
}

export function noteWish({ pitchClass, midi }: NamedNote): Wish {
  const asked = midi === null ? pitchClassName(pitchClass) : noteName(midi)
  return {
    // What is at it meets it, however little that counts where it is another instrument.
    ...{ weight: WEIGHT.note, over: 0 },
    grade: ({ entry, goes }) => {
      if (entry.type === 'instrument') {
        return midi === null || (entry.lowNote <= midi && entry.highNote >= midi) ? 1 : 0
      }
      if (entry.note) {
        const { value, sure } = entry.note
        if (value % 12 !== pitchClass) return ANOTHER
        return (midi === null || midi === value ? 1 : 0.6) * trust(sure)
      }
      // Nobody knows what it is at, which is better than another.
      const root = entry.key?.value.root ?? entry.keyRoot?.value
      if (root === undefined) return 0
      if (root !== pitchClass) return ANOTHER
      return (goes === 'round' ? OF_ITS_KEY : 0.9) * trust((entry.key ?? entry.keyRoot)?.sure ?? 0)
    },
    why: ({ entry }) => {
      if (entry.type === 'instrument') return `plays ${asked}`
      if (entry.note) return `at ${noteName(entry.note.value)}`
      if (entry.key) return `in ${keyName(entry.key.value)}`
      return entry.keyRoot ? `in ${rootName(entry.keyRoot.value)}` : ''
    },
  }
}

// --- Whose tempo, key and note that is ----------------------------------------------------------

/**
 * What a tempo is worth that another instrument has than was asked for, and the key of a loop of
 * it: that goes into the same piece.
 */
const FIT_OF_ANOTHER = 0.5
/** And a key or a note of something else that is played once: that only says which of those comes first. */
const PITCH_OF_ANOTHER = 0.15

/** A tempo, a key or a note, which counts for less where an entry is not what was asked for. */
export const fitWish = (wish: Wish, isIt: (card: Card) => boolean, isPitchAlone = false): Wish => ({
  ...wish,
  grade: (card) => {
    const grade = wish.grade(card)
    if (grade === 0 || isIt(card)) return grade
    return (isPitchAlone ? PITCH_OF_ANOTHER : FIT_OF_ANOTHER) * grade
  },
})

/** What a key or a note weighs that only says which of two comes first that are alike. */
const MOVED = 0.1

/** The wish for one where a sound is played at any note, and need not be at it. */
export const movedWish = (wish: Wish): Wish => ({ ...wish, weight: MOVED, of: 'order' })

/**
 * Whether an entry can be what was asked for, by the wishes for the thing and for the words that
 * say which of it. A brass that does not say that it is a trombone is none, and no key makes it
 * one. A bass that does not say that it is a sub may be one, unless it says that it is another:
 * an upright bass is, and an electric guitar for an acoustic one.
 */
export function canBe(
  { family }: AskedFamily,
  thing: Wish,
  words: readonly Wish[],
): (card: Card) => boolean {
  const isOwn = (word: string): boolean => saysSo(word) && isThingOf(family, word)
  const which = words.filter(
    ({ of, word = '' }) => of === 'kind' || (!of && (isOwn(word) || saysWhich(word))),
  )
  const named = which.filter(({ word = '' }) => isOwn(word))
  return (card) => {
    const { tags, family: told } = card.entry
    const isCalled = ({ grade }: Wish): boolean => grade(card) > CALLED_AFTER
    const isOther = (wish: Wish): boolean =>
      !isCalled(wish) && tags.some((tag) => isOtherThan(wish.word ?? '', tag))
    // Percussion that is called a tom or a bell is one, since that is whatever is struck. So is a
    // bass that is called a synth, since one plays it. But an electric piano that is called
    // "Bell Bottom" is no bell.
    const isWide =
      told.value === 'percussion' || (family === 'synth' && SOUND_FAMILIES[told.value] === 'tuned')
    if (thing.grade(card) <= (isWide ? NOT_MET : MET_WELL)) return false
    if (named.length > 0 || which.length === 0) return named.every(isCalled)
    return !which.some(isOther) && (which.some(isCalled) || !tags.some(isOwn))
  }
}

// --- A piece ------------------------------------------------------------------------------------

// What is played once, and rain, go into a piece of any tempo, and what plays
// notes into one of any key. A loop goes into one that is near enough.

/** How much less a loop is worth that has to be changed as much as one can be. */
const CHANGED = 0.8
/** What one is worth whose beats have to be counted at half or at double to go in. */
const RECOUNTED = 0.5
/** What a single note is worth where something that goes on is asked for: it is in no tempo and in no key. */
const SINGLE = 0.5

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
      const changed = Math.min(1, Math.abs(plan.ratio - 1) / MOST_CHANGED)
      const known = trust(Math.max(beats?.sure ?? 0, tempo?.sure ?? 0))
      return (1 - CHANGED * changed) * known * (isRecounted(told, bpm) ? RECOUNTED : 1)
    },
    why: (card) => (planOf(card) ? `goes round at ${String(bpm)} BPM` : ''),
  }
}

export function pieceKeyWish(asked: PieceKey, goesOn: boolean): Wish {
  /** The key it has to leave, null for what goes into any, and undefined where nobody knows which it is in. */
  const keyOf = ({ entry }: Card): Keyed | null | undefined => {
    if (entry.type === 'instrument') return null
    const group = SOUND_FAMILIES[entry.family.value]
    if (group === 'drums' || group === 'effects') return null
    // One note is in no key, and can be played as any other.
    return keyedIn(entry) ?? (entry.note && !entry.loop.value ? null : undefined)
  }
  return {
    ...{ weight: WEIGHT.fit, of: 'order', over: IN_KEY },
    grade: (card) => {
      const key = keyOf(card)
      const most = goesOn && !card.goes ? SINGLE : 1
      if (key === null) return most
      if (key === undefined) return NO_KEY_KNOWN
      const known = trust(key.sure) * most
      // What goes on is moved there, and so is what can be played as another note.
      if (card.goes || (card.entry.type === 'sound' && card.entry.note)) {
        // One of which the root alone is known is moved from there in the mode of the piece.
        const [mode] = key.modes
        const own = key.modes.length > 1 ? undefined : { root: key.root, mode }
        const leaves = keyToLeave({ key: own, keyRoot: key.root }, asked)
        const steps = leaves ? Math.abs(semitonesBetween(leaves, asked)) : 0
        return (1 - (CHANGED * steps) / FARTHEST) * known
      }
      return staying(key, asked) * known
    },
    why: (card) => (keyOf(card) ? `can be in ${keyName(asked)}` : ''),
  }
}
