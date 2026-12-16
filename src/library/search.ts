// Finding a sound by what a person would call it. The words are read the way
// names are, each becomes a wish, and every entry is graded by how much of the
// wishes it meets: its family counts most, then what it is called and tagged,
// its tempo and its key. What was measured helps where a name says nothing, so
// "warm" also finds what is darker than most of its kind.
//
// A wish is never a condition: the nearest are found when nothing fits, and
// the words that no entry meets are handed back. What is given as a field is a
// condition and always holds, but for the piece that a sound is for.

import { camelotDistance } from '../core/music/camelot'
import { keyName, noteName, pitchClassName } from './entry'
import { planFit, semitonesBetween } from './fit'
import { loopOf } from './loop'
import { readWords, wordsOf, type NamedNote } from './names'
import {
  SOUND_FAMILIES,
  type HeardSound,
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
  type SoundKey,
} from './types'
import { alikeTo, characterOf, stem, type Figure } from './words'

/** What to look for. `text` and `piece` are wished for, and every other field has to hold. */
export interface SoundQuery {
  readonly text?: string
  /** The piece it is for. What has to be changed least to go round in it comes first. */
  readonly piece?: { readonly bpm?: number; readonly key?: SoundKey }
  /** What it is called, however that is written: `dusty-kick-01` is "Dusty Kick 01". */
  readonly named?: string
  /** An instrument, or a recording. */
  readonly type?: LibraryEntry['type']
  readonly family?: SoundFamily
  readonly loop?: boolean
  /** The key itself first, then its relative, then the keys next to it. */
  readonly key?: SoundKey
  /** Near a tempo, or at half or double of it, or from one to another, where half and double count for drums alone. */
  readonly tempo?: number | readonly [low: number, high: number]
  readonly seconds?: readonly [least: number, most: number]
  /** In Hz. */
  readonly brightness?: readonly [low: number, high: number]
  /** The id of an entry: others of its group that measure like it. */
  readonly like?: string
  /** Where it lies: in a folder that was named, by its id, and in one whose path has these words, such as the name of a pack. */
  readonly within?: {
    readonly folder?: string
    readonly path?: string
    /** Only in a folder that is called this and nothing more. */
    readonly whole?: boolean
  }
  /** 10 unless given. */
  readonly limit?: number
}

export interface SearchHit {
  readonly entry: LibraryEntry
  /** The share of what was wished for that it meets, 0 to 1. What is silent meets nothing. */
  readonly score: number
  /**
   * How well it is the thing that was asked for, whatever else was said of it
   * and whatever piece it is for, 0 to 1: for "sad cello" all there is to say of
   * a cello. A door is none of "footsteps", though both are foley. Where no thing
   * was named it is the share of the words, and 1 without any.
   */
  readonly meets: number
  /** What of it was met, in a few words each. */
  readonly why: readonly string[]
  /** The instrument that it is one of the recordings of, by its id. */
  readonly partOf?: string
  /** Whether it was not there when it was last looked for. */
  readonly away: boolean
}

export interface SearchResult {
  readonly hits: readonly SearchHit[]
  /** Words that no entry meets, among them a kind of sound the library has none of. */
  readonly unused: readonly string[]
}

/** What a search needs of a library. */
export interface Searchable {
  sounds(): readonly LibrarySound[]
  instruments(): readonly LibraryInstrument[]
  get(id: string): LibraryEntry | undefined
}

const DEFAULT_LIMIT = 10
/** An entry meets a wish that it is graded over this for. Any drum is graded so much for a snare. */
const NOT_MET = 0.25

/** One thing asked for. */
interface Wish {
  readonly weight: number
  /** How well an entry meets it, 0 to 1. */
  readonly grade: (card: Card) => number
  /** In words, for an entry that meets it. */
  readonly why: (card: Card) => string
  /** What to hand back when no entry meets it. */
  readonly word?: string
  /** Whether it says what thing is wanted, or how that goes into a piece. The others say what it is like. */
  readonly of?: 'thing' | 'piece'
}

// --- What is read of an entry ---------------------------------------------------------------

interface Card {
  readonly entry: LibraryEntry
  /** The stems of its tags, and of its name, each with a space on both sides. */
  readonly tags: string
  readonly name: string
  /** What was heard in it. An instrument is measured by the recording in its middle. */
  readonly heard: HeardSound | null
  readonly away: boolean
  readonly silent: boolean
  /** How far back it comes: what is away may be there again, and what is silent is of no use to anyone. */
  readonly back: number
}

// An entry is never changed, only replaced, so what was read of it stays true.
const cards = new WeakMap<LibraryEntry, Card>()

/** A "no" is one word with what its phrase refuses, or a search for a kick would find "No Kick". */
const stems = (phrases: readonly string[]): string =>
  phrases
    .map((phrase) => ` ${phrase.split(' ').map(stem).join(' ')} `)
    .map((phrase) => phrase.replace(/ (?:no|not|without|less) (?=\D)/g, ' no_'))
    .join('')

/** A text as written, and the words a request reads in it: whoever asks for "lo-fi" wants "lofi". */
const askedAs = (text: string): string[] => [wordsOf(text).join(' '), ...readWords(text).words]

/** Reads how an entry is called by a word, or by the first of several, and null where it is not. */
function calling(...words: readonly string[]): (card: Card) => string | null {
  const all = words.map((word) => ({ word, asked: stems([word]) }))
  return ({ tags, name }) => {
    for (const { word, asked } of all) {
      if (name.includes(asked)) return `named ${word}`
      if (tags.includes(asked)) return `tagged ${word}`
    }
    return null
  }
}

function cardOf(library: Searchable, entry: LibraryEntry): Card {
  const known = cards.get(entry)
  if (known) return known
  const recording =
    entry.type === 'sound'
      ? entry
      : library.get(entry.zones.at(Math.floor(entry.zones.length / 2))?.sound ?? '')
  const away = isAway(library, entry)
  const silent = isAll(library, entry, ({ heard }) => heard.silent)
  const card: Card = {
    entry,
    tags: stems(entry.tags.flatMap(askedAs)),
    name: stems(askedAs(entry.name)),
    heard: recording?.type === 'sound' ? recording.heard : null,
    ...{ away, silent, back: silent ? 2 : away ? 1 : 0 },
  }
  cards.set(entry, card)
  return card
}

/** Whether something is true of a sound, or of every recording of an instrument. */
const isAll = (
  library: Searchable,
  entry: LibraryEntry,
  test: (sound: LibrarySound) => boolean,
): boolean =>
  entry.type === 'sound'
    ? test(entry)
    : entry.zones.every(({ sound }) => {
        const recording = library.get(sound)
        return recording?.type === 'sound' && test(recording)
      })

function isAway(library: Searchable, entry: LibraryEntry): boolean {
  const isGone = ({ places }: LibraryEntry): boolean => places.every(({ away }) => away)
  if (entry.places.length > 0) return isGone(entry)
  // An instrument with no file of its own lies where its recordings do.
  return entry.type === 'instrument' && isAll(library, entry, isGone)
}

// --- Figures, against others of the same kind --------------------------------------------------

const FIGURES: Readonly<Record<Figure, (heard: HeardSound) => number | null>> = {
  brightness: ({ brightnessHz }) => brightnessHz,
  low: ({ shares }) => shares[0],
  air: ({ shares }) => shares[3],
  tail: ({ tailSec }) => tailSec,
  attack: ({ attackSec }) => attackSec,
  length: ({ seconds }) => seconds,
  clear: ({ tonal }) => tonal,
  loudness: ({ lufs, loudestDb }) => lufs ?? loudestDb,
}

/** What having less and more of a figure is called. */
const COMPARED: Readonly<Record<Figure, readonly [less: string, more: string]>> = {
  brightness: ['darker', 'brighter'],
  low: ['lighter in the bass', 'heavier in the bass'],
  air: ['with less air', 'with more air'],
  tail: ['sooner over', 'longer ringing'],
  attack: ['faster to start', 'slower to start'],
  length: ['shorter', 'longer'],
  clear: ['noisier', 'clearer in tone'],
  loudness: ['quieter', 'louder'],
}

/** The values of a figure in order, for each family. */
type Spread = ReadonlyMap<SoundFamily, readonly number[]>
const spreads = new WeakMap<readonly LibrarySound[], Map<Figure, Spread>>()

function spreadOf(sounds: readonly LibrarySound[], figure: Figure): Spread {
  const known = spreads.get(sounds) ?? new Map<Figure, Spread>()
  spreads.set(sounds, known)
  let spread = known.get(figure)
  if (!spread) {
    const byFamily = new Map<SoundFamily, number[]>()
    for (const { heard, family } of sounds) {
      const value = FIGURES[figure](heard)
      if (value === null) continue
      const some = byFamily.get(family.value)
      if (some) some.push(value)
      else byFamily.set(family.value, [value])
    }
    for (const values of byFamily.values()) values.sort((a, b) => a - b)
    known.set(figure, (spread = byFamily))
  }
  return spread
}

/** The share of `sorted` under a value, with half of those that equal it. */
function shareUnder(sorted: readonly number[], value: number): number {
  const first = (holds: (each: number) => boolean) => {
    let low = 0
    let high = sorted.length
    while (low < high) {
      const middle = (low + high) >> 1
      if (holds(sorted[middle])) high = middle
      else low = middle + 1
    }
    return low
  }
  return (first((each) => each >= value) + first((each) => each > value)) / 2 / sorted.length
}

// --- Wishes -------------------------------------------------------------------------------------

/** How far a fact is taken at its word: one that is hardly sure still counts for something. */
const trust = (sure: number): number => 0.6 + 0.4 * sure

/** What any instrument can do. A guitar that is called a pad is as much one as what is nothing else. */
const ROLES: readonly SoundFamily[] = ['lead', 'pluck', 'stab', 'pad']

/** A bell pad is no bell, but nearer to one than any other pad. */
function familyWish(family: SoundFamily, word: string): Wish {
  const byWord = calling(word)
  // As a whole tag, which is what a name that says "vox" gets: the stem of "winds" is the weather.
  const called = (card: Card) =>
    byWord(card) ?? (card.entry.tags.includes(family) ? `tagged ${family}` : null)
  return {
    ...{ weight: 1, word, of: 'thing' },
    grade: (card) => {
      const { value, sure } = card.entry.family
      const isCalled = called(card) !== null
      if (isCalled && ROLES.includes(family)) return 1
      if (value === family) return trust(sure)
      if (isCalled) return 0.6
      return SOUND_FAMILIES[value] === SOUND_FAMILIES[family] ? NOT_MET : 0
    },
    why: (card) => (card.entry.family.value === family ? family : (called(card) ?? '')),
  }
}

/** What is called by another word that says the same comes after what has the word itself. */
const ALIKE = 0.8
/** What a piano that is called after the rain is worth as rain: under a half, which is none. */
const CALLED_AFTER = 0.4

/**
 * A word is met by a tag or a name, by the family it is the name of, and by
 * measuring where it means something that is measured. Where it is the name of a
 * thing of the world, such as rain, music that has it in its name hardly meets it.
 */
function wordWish(word: string, sounds: readonly LibrarySound[], isOfWorld: boolean): Wish {
  const called = calling(word)
  const others = alikeTo(word)
  const calledAlike = calling(...others)
  // In every name of the library, so for all of them at once.
  const alike =
    others.length > 0 ? new RegExp(others.map((other) => stems([other])).join('|')) : null
  const most = ({ entry }: Card): number =>
    isOfWorld && !['effects', 'unknown'].includes(SOUND_FAMILIES[entry.family.value])
      ? CALLED_AFTER
      : 1
  const asked = stems([word])
  const start = asked.length > 5 ? asked.trimEnd() : null
  const character = characterOf(word).map(([figure, way]) => ({
    figure,
    way,
    spread: spreadOf(sounds, figure),
  }))
  const measured = ({ entry, heard }: Card): number => {
    if (!heard || character.length === 0) return 0
    const total = character.reduce((sum, { figure, way, spread }) => {
      const value = FIGURES[figure](heard)
      const kind = spread.get(entry.family.value)
      if (value === null || !kind) return sum
      const share = shareUnder(kind, value)
      return sum + Math.max(0, 2 * (way > 0 ? share : 1 - share) - 1)
    }, 0)
    return total / character.length
  }
  return {
    weight: 0.6,
    word,
    grade: (card) => {
      const { value, sure } = card.entry.family
      // Where not even its beginning is, the whole word need not be looked for.
      const begins = start === null || card.tags.includes(start) || card.name.includes(start)
      if (begins && called(card) !== null) return most(card)
      if (value === word) return trust(sure)
      if (alike?.test(card.name) || alike?.test(card.tags)) return ALIKE
      return Math.max(begins && start !== null ? Math.min(0.7, most(card)) : 0, measured(card))
    },
    why: (card) => {
      const how = called(card)
      if (how !== null) return how
      if (card.entry.family.value === word) return word
      const like = calledAlike(card)
      if (like !== null) return like
      if (measured(card) === 0) return `named much like ${word}`
      const compared = character.map(({ figure, way }) => COMPARED[figure][way > 0 ? 1 : 0])
      return `${word}: ${compared.join(' and ')} than most of its kind`
    },
  }
}

function loopWish(loop: boolean): Wish {
  return {
    weight: 0.5,
    grade: ({ entry }) => {
      if (entry.type === 'instrument') return loop ? 0 : 1
      return entry.loop.value === loop ? trust(entry.loop.sure) : 0
    },
    why: () => (loop ? 'a loop' : 'a one-shot'),
  }
}

/** Two tempos this far apart are still near: a loop follows that much without harm. */
const NEAR_TEMPO = 0.06

/** How near the tempo of an entry is to the one that was asked for, or whether it is in a range. */
function tempoGrade(entry: LibraryEntry, asked: NonNullable<SoundQuery['tempo']>): number {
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

function tempoWish(asked: NonNullable<SoundQuery['tempo']>): Wish {
  const tempoOf = ({ entry }: Card) => (entry.type === 'sound' ? entry.tempo : null)
  return {
    weight: 0.5,
    grade: (card) => tempoGrade(card.entry, asked) * trust(tempoOf(card)?.sure ?? 0),
    why: (card) => `${String(Math.round((tempoOf(card)?.value ?? 0) * 10) / 10)} BPM`,
  }
}

/** Where a key stands on the circle of fifths, 1 to 12. A key and its relative share a place. */
function placeOf({ root, mode }: SoundKey): number {
  const major = mode === 'major' ? root : root + 3
  return ((major * 7 + 7) % 12) + 1
}

function keyGrade(key: SoundKey, asked: SoundKey): number {
  const steps = camelotDistance(placeOf(key), placeOf(asked))
  if (steps > 1) return 0
  const same = key.mode === asked.mode
  return steps === 0 ? (same ? 1 : 0.9) : same ? 0.5 : 0.45
}

function keyWish(asked: SoundKey): Wish {
  const keyOf = ({ entry }: Card) => (entry.type === 'sound' ? entry.key : null)
  return {
    weight: 0.5,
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

// What is played once, and rain, go into a piece of any tempo, and what plays
// notes into one of any key. A loop goes into one that is near enough.

/** How much less a loop is worth that has to be changed as much as one can be. */
const CHANGED = 0.5
/** What one is worth that nobody knows the key of: it is left where it is, and may be out of tune with the rest. */
const NO_KEY_KNOWN = 0.3
/** As much as the length of a loop can be changed, as a part of it, and its pitch, in semitones. */
const MOST = { length: 0.25, pitch: 6 }

function pieceTempoWish(bpm: number): Wish {
  const planOf = ({ entry }: Card) => {
    const loop = entry.type === 'sound' ? loopOf(entry) : undefined
    return loop === undefined || loop === 'bed' ? null : planFit(loop, { bpm })
  }
  return {
    ...{ weight: 0.5, of: 'piece' },
    grade: (card) => {
      const plan = planOf(card)
      if (!plan || card.entry.type === 'instrument') return 1
      if ('refused' in plan) return 0
      const { beats, tempo } = card.entry
      const changed = Math.min(1, Math.abs(plan.ratio - 1) / MOST.length)
      return (1 - CHANGED * changed) * trust(Math.max(beats?.sure ?? 0, tempo?.sure ?? 0))
    },
    why: (card) => (planOf(card) ? `goes round at ${String(bpm)} BPM` : ''),
  }
}

function pieceKeyWish(asked: SoundKey): Wish {
  /** The key it has to leave, null for what goes into any, and undefined where nobody knows which it is in. */
  const keyOf = ({ entry }: Card): LibrarySound['key'] | undefined => {
    if (entry.type === 'instrument' || (entry.note && !entry.loop.value)) return null
    const group = SOUND_FAMILIES[entry.family.value]
    return group === 'drums' || group === 'effects' ? null : (entry.key ?? undefined)
  }
  return {
    ...{ weight: 0.5, of: 'piece' },
    grade: (card) => {
      const key = keyOf(card)
      if (key === null) return 1
      if (key === undefined) return NO_KEY_KNOWN
      const changed = Math.abs(semitonesBetween(key.value, asked)) / MOST.pitch
      return (1 - CHANGED * changed) * trust(key.sure)
    },
    why: (card) => (keyOf(card) ? `can be in ${keyName(asked)}` : ''),
  }
}

function noteWish({ pitchClass, midi }: NamedNote): Wish {
  const asked = midi === null ? pitchClassName(pitchClass) : noteName(midi)
  return {
    weight: 0.5,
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

// --- Like another ----------------------------------------------------------------------------

/** How far two sounds are apart in what was measured: 0 for the same, about 1 for a plain difference. */
function apart(a: HeardSound, b: HeardSound): number {
  const octaves = (x: number, y: number, least: number) =>
    Math.log2(Math.max(x, least) / Math.max(y, least))
  // The higher key of one instrument is the brighter one, by about as much as it is higher.
  const keys = a.pitch && b.pitch ? (a.pitch.value - b.pitch.value) / 12 : 0
  const shares = a.shares.reduce((sum, share, i) => sum + Math.abs(share - b.shares[i]), 0)
  return (
    0.5 * Math.abs(octaves(a.brightnessHz ?? 0, b.brightnessHz ?? 0, 20) - keys) +
    1.5 * shares +
    Math.abs(a.tonal - b.tonal) +
    0.2 * Math.abs(octaves(a.attackSec, b.attackSec, 0.001)) +
    0.3 * Math.abs(octaves(a.tailSec, b.tailSec, 0.01)) +
    0.3 * Math.abs(octaves(a.seconds, b.seconds, 0.01))
  )
}

const goesRound = (entry: LibraryEntry): boolean => entry.type === 'sound' && entry.loop.value

function likeWish(model: Card): Wish {
  return {
    // It says more of what is wanted than any one word beside it.
    ...{ weight: 2, of: 'thing' },
    grade: ({ entry, heard }) => {
      if (!heard || !model.heard) return 0
      const off = apart(heard, model.heard) + (goesRound(entry) === goesRound(model.entry) ? 0 : 1)
      return 0.5 / (1 + off) + (entry.family.value === model.entry.family.value ? 0.5 : 0)
    },
    why: () => `measures like ${model.entry.name}`,
  }
}

// --- The search --------------------------------------------------------------------------------

/** A name as names are compared: its letters, small and without accents, and its digits. */
const plain = (name: string): string =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')

/** The folders of a path as they are compared, with a slash before each. */
const foldersOf = (path: string): string =>
  path
    .split(/[\\/]/)
    .map(plain)
    .filter((name) => name !== '')
    .map((name) => `/${name}`)
    .join('')

/** Whether an entry lies where it is looked for. An instrument with no file of its own lies where its recordings do. */
function liesIn(
  library: Searchable,
  entry: LibraryEntry,
  { folder, path = '', whole = false }: NonNullable<SoundQuery['within']>,
): boolean {
  const isMade = entry.type === 'instrument' && entry.places.length === 0
  const { places } = (isMade ? library.get(entry.zones[0].sound) : undefined) ?? entry
  // The first of them can be a part of a name: "Vol. 2" is in "Dusty Breaks Vol. 2".
  const asked = whole ? `${foldersOf(path)}/` : foldersOf(path).slice(1)
  return places.some(
    (place) =>
      (folder === undefined || place.folder === folder) &&
      `${foldersOf(place.path.slice(0, place.path.lastIndexOf('/') + 1))}/`.includes(asked),
  )
}

/** What an entry has to be, whatever is wished for. */
function holds({ entry, heard }: Card, query: SoundQuery, like: Card | undefined): boolean {
  const { named, type, family, loop, key, tempo, seconds, brightness } = query
  if (type !== undefined && entry.type !== type) return false
  if (named !== undefined && plain(entry.name) !== plain(named)) return false
  if (family !== undefined && entry.family.value !== family) return false
  if (like) {
    const group = SOUND_FAMILIES[like.entry.family.value]
    if (entry === like.entry) return false
    if (group !== 'unknown' && SOUND_FAMILIES[entry.family.value] !== group) return false
  }
  if (loop !== undefined && goesRound(entry) !== loop) return false
  const asksOfSound = key ?? tempo ?? seconds ?? brightness
  if (asksOfSound === undefined) return true
  if (entry.type === 'instrument' || !heard) return false
  if (key && !(entry.key && keyGrade(entry.key.value, key) > 0)) return false
  if (tempo !== undefined && tempoGrade(entry, tempo) === 0) return false
  if (seconds && !within(heard.seconds, seconds)) return false
  return !brightness || (heard.brightnessHz !== null && within(heard.brightnessHz, brightness))
}

const within = (value: number, [low, high]: readonly [number, number]): boolean =>
  value >= low && value <= high

function wishesOf(query: SoundQuery, library: Searchable, like: Card | undefined): Wish[] {
  const words = readWords(query.text ?? '')
  const wishes: Wish[] = []
  const [first] = words.families
  // A cello is of the strings, and more than any of them. So is a melody of all that plays notes.
  const thing = first?.word ?? words.groupWord?.word
  const isKind = (word: string) => thing !== undefined && stems([word]) === stems([thing])
  if (first) {
    // Every drum of the family is a kick. A door and a footstep are both foley, and only that.
    const isLoose = SOUND_FAMILIES[first.family] === 'effects' && words.words.some(isKind)
    // The others are among the words.
    wishes.push({ ...familyWish(first.family, first.word), ...(isLoose && { of: undefined }) })
  } else if (words.group) {
    const { group, groupWord } = words
    const called = groupWord && calling(groupWord.word)
    const isOfIt = ({ entry }: Card): boolean => SOUND_FAMILIES[entry.family.value] === group
    wishes.push({
      ...{ weight: groupWord?.weight ?? 1, word: group, of: 'thing' },
      // Nobody has to know what plays a melody that is called one.
      grade: (card) => (isOfIt(card) || called?.(card) ? 1 : 0),
      why: (card) => (isOfIt(card) ? card.entry.family.value : ''),
    })
  }
  // "Night" and "ambient" are moods as well, and weigh less for that.
  const isOfWorld =
    first !== undefined && first.weight > 0.5 && ['ambience', 'foley'].includes(first.family)
  for (const word of words.words) {
    const wish = wordWish(word, library.sounds(), isOfWorld && isKind(word))
    wishes.push({ ...wish, ...(isKind(word) && { of: 'thing' }) })
  }
  if (words.loop !== null) wishes.push(loopWish(words.loop))
  if (query.tempo !== undefined) wishes.push(tempoWish(query.tempo))
  // Words say which of a range is meant, and nothing beside the one that is given.
  if (words.tempo !== null && typeof query.tempo !== 'number') wishes.push(tempoWish(words.tempo))
  const key = query.key ?? words.key
  if (key) wishes.push(keyWish(key))
  const { piece } = query
  if (piece?.bpm !== undefined) wishes.push(pieceTempoWish(piece.bpm))
  if (piece?.key) wishes.push(pieceKeyWish(piece.key))
  if (words.note) wishes.push(noteWish(words.note))
  if (like) {
    // Where the words name a thing, the other says which of those.
    const isNamed = wishes.some(({ of }) => of === 'thing')
    wishes.push({ ...likeWish(like), ...(isNamed && { of: undefined }) })
  }
  return wishes
}

// Which instrument a sound is a part of, for a list of instruments that is never changed either.
const parts = new WeakMap<readonly LibraryInstrument[], ReadonlyMap<string, LibraryInstrument>>()

function partsOf(
  instruments: readonly LibraryInstrument[],
): ReadonlyMap<string, LibraryInstrument> {
  let known = parts.get(instruments)
  if (!known) {
    known = new Map(
      instruments.flatMap((instrument) =>
        instrument.zones.map(({ sound }): [string, LibraryInstrument] => [sound, instrument]),
      ),
    )
    parts.set(instruments, known)
  }
  return known
}

interface Graded {
  readonly card: Card
  readonly score: number
  readonly meets: number
  readonly grades: readonly number[]
}

/** The best first: those that are here, the higher score, an instrument, the name. */
function byRank(a: Graded, b: Graded): number {
  if (a.card.back !== b.card.back) return a.card.back - b.card.back
  if (a.score !== b.score) return b.score - a.score
  const [one, other] = [a.card.entry, b.card.entry]
  if (one.type !== other.type) return one.type === 'instrument' ? -1 : 1
  if (one.name !== other.name) return one.name < other.name ? -1 : 1
  return one.id < other.id ? -1 : 1
}

/** The entries of a library that come nearest to what is asked for, the best first. */
export function searchLibrary(library: Searchable, query: SoundQuery): SearchResult {
  const instruments = library.instruments()
  const model = query.like === undefined ? undefined : library.get(query.like)
  const like = model && cardOf(library, model)
  const wishes = wishesOf(query, library, like)
  // Where no thing is named, the words that say what it is like are all there is to go by.
  const meant = wishes.some((wish) => wish.of === 'thing') ? 'thing' : undefined
  const best = wishes.map(() => 0)

  const grade = (entry: LibraryEntry): Graded | null => {
    const card = cardOf(library, entry)
    if (!holds(card, query, like)) return null
    if (query.within && !liesIn(library, entry, query.within)) return null
    const grades = wishes.map((wish, i) => {
      const grade = card.silent ? 0 : wish.grade(card)
      if (grade > best[i]) best[i] = grade
      return grade
    })
    const met = (counts: (wish: Wish) => boolean): number => {
      let [sum, weight] = [0, 0]
      wishes.forEach((wish, i) => {
        if (!counts(wish)) return
        sum += grades[i] * wish.weight
        weight += wish.weight
      })
      return weight > 0 ? sum / weight : card.silent ? 0 : 1
    }
    return { card, grades, score: met(() => true), meets: met(({ of }) => of === meant) }
  }

  const graded: Graded[] = []
  const scores = new Map<LibraryInstrument, number>()
  for (const instrument of instruments) {
    const found = grade(instrument)
    if (!found) continue
    graded.push(found)
    scores.set(instrument, found.score)
  }
  const part = partsOf(instruments)
  for (const sound of library.sounds()) {
    const found = grade(sound)
    if (!found) continue
    const whole = part.get(sound.id)
    const above = whole && scores.get(whole)
    // The sounds of an instrument come after it, and leave room between for others.
    graded.push(
      above === undefined ? found : { ...found, score: Math.min(found.score * 0.9, above) },
    )
  }

  const hits = graded
    .sort(byRank)
    .slice(0, query.limit ?? DEFAULT_LIMIT)
    .map(({ card, score, meets, grades }): SearchHit => {
      const why = wishes
        .flatMap((wish, i) => (grades[i] > NOT_MET ? [wish.why(card)] : []))
        .filter((said) => said !== '')
      const whole = card.entry.type === 'sound' ? part.get(card.entry.id) : undefined
      if (whole) why.push(`a recording of the instrument ${whole.name}`)
      if (card.silent) why.push('silent: there is nothing in it to hear')
      if (card.away) why.push('away: it was not there when last looked for')
      const rounded = (share: number) => Math.round(share * 1000) / 1000
      return {
        ...{ entry: card.entry, score: rounded(score), meets: rounded(meets) },
        ...{ why: [...new Set(why)], away: card.away },
        ...(whole && { partOf: whole.id }),
      }
    })
  const unused = wishes.flatMap(({ word }, i) => (word && best[i] <= NOT_MET ? [word] : []))
  if (query.like !== undefined && !like) unused.unshift(query.like)
  return { hits, unused: [...new Set(unused)] }
}
