// What a search reads of an entry of the library before it grades it: how it is
// called, by its name, its tags and the folders it lies in, what was measured of
// it, and how that stands among the others of its family. An entry is read once
// and kept, since a library is asked many times and hardly changes in between.

import { loopOf } from './loop'
import { ENDING, foundBy, readWords } from './names'
import { withoutFormat } from './name-folders'
import { ALSO, LISTED, wordsOf } from './name-pieces'
import { sameAs } from './same-words'
import { isOfName } from './search-words'
import { upFrom } from './search-within'
import { alsoIn } from './spelled'
import {
  type HeardSound,
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
  type SoundPlace,
} from './types'
import { alikeTo, type Figure, meaningOf, singular, stem } from './words'

/** What a search needs of a library. */
export interface Searchable {
  sounds(): readonly LibrarySound[]
  instruments(): readonly LibraryInstrument[]
  get(id: string): LibraryEntry | undefined
}

export interface Card {
  readonly entry: LibraryEntry
  /** The stems of its tags, of its name and of the folders it lies in, each with a space on both sides. */
  readonly tags: string
  readonly name: string
  readonly folders: string
  /** The letters that the words of those begin with. */
  readonly begins: number
  /** The stems that are said of it by itself, one by one: its name, and the tags that are not of a folder. */
  readonly said: readonly string[]
  /** The families that those words name. */
  readonly families: readonly string[]
  /** And those of its folders. The title of a pack is said of all that lies in it. */
  readonly around: readonly string[]
  /** What its other files are called. One sound often lies in a library more than once. */
  readonly also: readonly Called[]
  /** What was heard in it. An instrument is measured by the recording in its middle. */
  readonly heard: HeardSound | null
  /** Whether it goes round, or goes on for a while all the same, as rain does and a phrase that was sung once. */
  readonly goes: 'round' | 'on' | null
  readonly away: boolean
  readonly silent: boolean
}

/** A name as it is written, and the stems of it. */
interface Called {
  readonly written: string
  readonly stems: string
}

// --- How it is called -----------------------------------------------------------------------

/**
 * A "no" is one word with what its phrase refuses, or a search for a kick would find "No Kick".
 * Before a number it is only the sign for that, but for the numbers that a drum is called by.
 * And what is of low fidelity lies no lower for that than anything else.
 */
export const stems = (phrases: readonly string[]): string =>
  phrases
    .map((phrase) => ` ${phrase.split(' ').map(stem).join(' ')} `)
    .map((phrase) => phrase.replace(/ (?:no|not|without|less) (?=\D|[89]0[89])/g, ' no_'))
    .map((phrase) => phrase.replace(/ (lo|hi) fi /g, ' $1fi '))
    .join('')

/**
 * The letters that some stems begin with, each as one bit of a number. Most entries have no word
 * that begins as one that is asked for, and are not looked through for it.
 */
export function beginsOf(text: string): number {
  let bits = 0
  // The space at its end sets the first bit, which is so in every text.
  for (let at = text.indexOf(' '); at >= 0; at = text.indexOf(' ', at + 1)) {
    bits |= 1 << text.charCodeAt(at + 1)
  }
  return bits
}

/** Whether an entry can have all the words of a text, by the letters that those begin with. */
export const mayHave = (card: Card, begins: number): boolean => (card.begins & begins) === begins

/** Reads how an entry is called by a word, or by the first of several, and null where it is not. */
export function calling(...words: readonly string[]): (card: Card) => string | null {
  const all = words.map((word) => {
    const asked = stems([word])
    return { word, asked, begins: beginsOf(asked) }
  })
  return (card) => {
    for (const { word, asked, begins } of all) {
      if (!mayHave(card, begins)) continue
      if (card.name.includes(asked)) return `named ${word}`
      if (card.tags.includes(asked)) return `tagged ${word}`
    }
    return null
  }
}

/** Whether a word in the name or the tags of an entry names a family, whatever it is filed as: a crash is a cymbal. */
export const saysFamily = ({ families }: Card, family: string): boolean => families.includes(family)

/** The least words of a name. Of two each may be meant for itself: thunder that is passing is no "Passing Thunder Hat". */
const NAME = 3

/**
 * Whether an entry is called by all the words of a request, where those are a name. The words
 * of "warm bass loop" say what is wanted, and are not those of a "Warm Bass Drum Loop". They
 * are only where that is called so and no more, or where one of them can be nothing else.
 */
export function namedBy(text: string): (card: Card) => boolean {
  const words = wordsOf(text.replace(ENDING, ''))
  if (words.length < NAME) return () => false
  const asked = (stems([words.join(' ')]).match(/\S+/g) ?? []).map((word) => ` ${word} `)
  const begins = beginsOf(asked.join(''))
  const isPart = words.some(isOfName)
  const isSo = (its: Called): boolean =>
    asked.every((word) => its.stems.includes(word)) &&
    (isPart || wordsOf(its.written).length <= words.length)
  return (card) => {
    const { entry, name, also } = card
    return (mayHave(card, begins) && isSo({ written: entry.name, stems: name })) || also.some(isSo)
  }
}

/** Whether an entry has every one of some words in its own name, from two on, or another that says the same. */
export function namedByAll(words: readonly string[]): (card: Card) => boolean {
  if (words.length < 2) return () => false
  const asked = words.map((word) =>
    [word, ...alikeTo(word), ...sameAs(word).same].map((each) => {
      const its = stems([each])
      return { its, begins: beginsOf(its) }
    }),
  )
  return (card) =>
    asked.every((some) =>
      some.some(({ its, begins }) => mayHave(card, begins) && card.name.includes(its)),
    )
}

// Many sounds have the same tag and lie in the same folders, so each of those is read once for a
// library, and known from then on.
type Known<Read> = WeakMap<Searchable, Map<string, Read>>
const stemmed: Known<string> = new WeakMap()
const packed: Known<string> = new WeakMap()
const speaking: Known<'one' | 'several' | 'nothing'> = new WeakMap()
const lying: Known<Lying> = new WeakMap()

function once<Read>(all: Known<Read>, library: Searchable, text: string, read: () => Read): Read {
  let known = all.get(library)
  if (!known) all.set(library, (known = new Map<string, Read>()))
  let found = known.get(text)
  if (found === undefined) known.set(text, (found = read()))
  return found
}

/** What a text is found by, with the two words of one that is written as one. */
function foundAs(text: string): string[] {
  const found = foundBy(text)
  return [...found, ...alsoIn(found[0])]
}

/** The stems of the words in a tag. */
const stemsOf = (library: Searchable, tag: string): string =>
  once(stemmed, library, tag, () => stems(foundAs(tag)))

const PACKED = new Set(['hit', 'shot', 'loop'])
/** Whether a word only says how the files of a folder are packed, and nothing of what they are: "Hit Kit", "Vol. 4". */
const isPacking = (word: string): boolean =>
  PACKED.has(singular(word)) ||
  /^\d{1,2}$/.test(word) ||
  // That there is no kick is said of all that lies in it.
  (word !== 'no' && meaningOf(word)?.nothing === true)

/** The stems of the words in the name of a folder, but for those. */
const stemsIn = (library: Searchable, folder: string): string =>
  once(packed, library, folder, () => {
    const says = (phrase: string) => phrase.split(' ').filter((word) => !isPacking(word))
    return stems(foundAs(withoutFormat(folder)).map((phrase) => says(phrase).join(' ')))
  })

/** Whether a folder says what a sound is, or that it is one of several: "Drum & Top Loops", and not "Drum & Bass", which is a style. */
const saysOf = (library: Searchable, folder: string): 'one' | 'several' | 'nothing' =>
  once(speaking, library, folder, () => {
    if (readWords(folder).families.length === 0) return 'nothing'
    const isListed = LISTED.test(folder) || wordsOf(folder).some((word) => ALSO.has(word))
    return isListed ? 'several' : 'one'
  })

/** What the folders of a path say of what lies there. */
interface Lying {
  readonly stems: string
  /** The kinds of a thing that one of them lists, by their stems: the congas and the bongos of "Congas & Bongos". */
  readonly kinds: readonly string[]
}

/** That, without a folder that lists several things where one below it says which. */
const lyingIn = (library: Searchable, path: string): Lying =>
  once(lying, library, path.slice(0, path.lastIndexOf('/') + 1), () => {
    const all = path.split('/').slice(0, -1)
    const says = all.map((folder) => saysOf(library, folder))
    const isLast = (i: number): boolean => says.slice(i + 1).every((said) => said === 'nothing')
    const kinds = all.flatMap((folder, i) =>
      says[i] === 'several' ? readWords(folder).families.map(({ kind }) => kind) : [],
    )
    return {
      stems: all
        .filter((_, i) => says[i] !== 'several' || isLast(i))
        .map((folder) => stemsIn(library, folder))
        .join(''),
      kinds: kinds.flatMap((kind) => (kind === undefined ? [] : [stems([kind])])),
    }
  })

/** The stems of the folders of a path. Where they list several kinds and the name says one of those, it is no other. */
function foldersOf(library: Searchable, path: string, name: string): string {
  const { stems: all, kinds } = lyingIn(library, path)
  if (!kinds.some((kind) => name.includes(kind))) return all
  return kinds.reduce((left, kind) => left.replaceAll(kind, '  '), all)
}

// --- The card of an entry --------------------------------------------------------------------

/** The words of a text of stems, each of them once. */
export const eachOf = (text: string): readonly string[] => [...new Set(text.match(/\S+/g))]

/** The tags of an entry, by their stems, without those that a folder has. */
const ownOf = (tags: string, folders: string): string =>
  (tags.match(/\S+/g) ?? []).filter((each) => !folders.includes(` ${each} `)).join(' ')

// An entry is never changed, only replaced, so what was read of it stays true. But an instrument
// is the same one when the disk with its recordings goes. Where those are heard anew it is put in
// again after them.
const cards = new WeakMap<LibraryEntry, Card>()

export function cardOf(library: Searchable, entry: LibraryEntry): Card {
  const known = cards.get(entry)
  if (known && (entry.type === 'sound' || known.away === isAway(library, entry))) return known
  const recording =
    entry.type === 'sound'
      ? entry
      : library.get(entry.zones.at(Math.floor(entry.zones.length / 2))?.sound ?? '')
  const tags = entry.tags.map((tag) => stemsOf(library, tag)).join('')
  const name = stems(foundAs(entry.name))
  const folders = placesOf(library, entry)
    .map(({ path }) => foldersOf(library, path, name))
    .join('')
  const said = eachOf(name + ownOf(tags, folders))
  const card: Card = {
    ...{ entry, tags, name, folders, begins: beginsOf(tags + name + folders) },
    ...{ said, around: eachOf(folders) },
    families: said.flatMap((word) => meaningOf(word)?.family ?? []),
    also: otherNamesOf(entry),
    heard: recording?.type === 'sound' ? recording.heard : null,
    goes: entry.type === 'sound' ? goingOf(entry) : null,
    away: isAway(library, entry),
    silent: isAll(library, entry, ({ heard }) => heard.silent),
  }
  cards.set(entry, card)
  return card
}

// Nor is a list of them ever changed, so the cards of one are looked up once for all of it.
const decks = new WeakMap<readonly LibraryEntry[], readonly Card[]>()

/** The cards of a list of a library, in its order. */
export function cardsOf(library: Searchable, entries: readonly LibraryEntry[]): readonly Card[] {
  const known = decks.get(entries)
  if (known) return known
  const all = entries.map((entry) => cardOf(library, entry))
  decks.set(entries, all)
  return all
}

/** What the files of an entry are called that have another name, without those that are gone where one is there. */
function otherNamesOf({ name, places }: LibraryEntry): readonly Called[] {
  const files = places.filter(({ stretch }) => !stretch)
  const here = files.filter(({ away }) => !away)
  const names = (here.length > 0 ? here : files).map(({ path }) =>
    path.slice(path.lastIndexOf('/') + 1).replace(ENDING, ''),
  )
  return [...new Set(names)]
    .filter((each) => each !== name)
    .map((written) => ({ written, stems: stems(foundAs(written)) }))
}

/**
 * Where an entry lies. An instrument that names make has no file, and lies in the folder that
 * all of its recordings are in: one of them can be elsewhere too.
 */
export function placesOf(
  library: Pick<Searchable, 'get'>,
  entry: LibraryEntry,
): LibraryEntry['places'] {
  if (entry.type !== 'instrument' || entry.places.length > 0) return entry.places
  const [first = [], ...others] = entry.zones.map(({ sound }) => library.get(sound)?.places ?? [])
  if (first.length < 2) return first
  return first.filter((place) =>
    others.every((places) => places.some((each) => isBeside(each, place))),
  )
}

const isBeside = (a: SoundPlace, b: SoundPlace): boolean =>
  a.folder === b.folder && upFrom(a.path) === upFrom(b.path)

/** What is struck so often and lasts so many seconds is a phrase, and not one note that rings. */
const PHRASE = { strikes: 4, seconds: 2 }
/** From here on a name or a person has said that something is played once and is no phrase. */
const SAID = 0.8

function goingOf(sound: LibrarySound): Card['goes'] {
  const { loop, heard } = sound
  if (loop.value) return 'round'
  const isSaid = loop.from !== 'sound' && loop.sure >= SAID
  const isLong = heard.onsetsSec.length >= PHRASE.strikes && heard.seconds >= PHRASE.seconds
  return loopOf(sound) !== undefined || (isLong && !isSaid) ? 'on' : null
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

/**
 * Whether something cannot be played now since what it is made of lies nowhere. An instrument has
 * a file of its own, and recordings that can lie on another disk: with one of those gone it lacks
 * that. What a library does not know is not taken for gone.
 */
function isAway(library: Searchable, entry: LibraryEntry): boolean {
  const isGone = (one: LibraryEntry | undefined): boolean =>
    one !== undefined && one.places.length > 0 && one.places.every(({ away }) => away)
  if (isGone(entry)) return true
  return entry.type === 'instrument' && entry.zones.some(({ sound }) => isGone(library.get(sound)))
}

// --- Figures, against others of the same kind --------------------------------------------------

export const FIGURES: Readonly<Record<Figure, (heard: HeardSound) => number | null>> = {
  brightness: ({ brightnessHz }) => brightnessHz,
  low: ({ shares }) => shares[0],
  air: ({ shares }) => shares[3],
  tail: ({ tailSec }) => tailSec,
  attack: ({ attackSec }) => attackSec,
  length: ({ seconds }) => seconds,
  clear: ({ tonal }) => tonal,
  // What is too short to have a loudness has a loudest moment too, and all stand on one scale.
  loudness: ({ loudestDb }) => loudestDb,
}

/** What having less and more of a figure is called. */
export const COMPARED: Readonly<Record<Figure, readonly [less: string, more: string]>> = {
  brightness: ['darker', 'brighter'],
  low: ['lighter in the bass', 'heavier in the bass'],
  air: ['with less air', 'with more air'],
  tail: ['sooner over', 'longer ringing'],
  attack: ['faster to start', 'slower to start'],
  length: ['shorter', 'longer'],
  clear: ['noisier', 'clearer in tone'],
  loudness: ['quieter', 'louder'],
}

/** The values of one thing that is measured of sounds in order, for each family. */
export type Spread = ReadonlyMap<SoundFamily, readonly number[]>

/** Such values of some sounds. One of which there is none is left out. */
export function sortedByFamily(
  sounds: readonly LibrarySound[],
  valueOf: (sound: LibrarySound) => number | null,
): Spread {
  const byFamily = new Map<SoundFamily, number[]>()
  for (const sound of sounds) {
    const value = valueOf(sound)
    if (value === null) continue
    const some = byFamily.get(sound.family.value)
    if (some) some.push(value)
    else byFamily.set(sound.family.value, [value])
  }
  for (const values of byFamily.values()) values.sort((a, b) => a - b)
  return byFamily
}

const spreads = new WeakMap<readonly LibrarySound[], Map<Figure, Spread>>()

export function spreadOf(sounds: readonly LibrarySound[], figure: Figure): Spread {
  const known = spreads.get(sounds) ?? new Map<Figure, Spread>()
  spreads.set(sounds, known)
  let spread = known.get(figure)
  if (!spread) {
    spread = sortedByFamily(sounds, ({ heard }) => FIGURES[figure](heard))
    known.set(figure, spread)
  }
  return spread
}

/** The share of `sorted` under a value, with half of those that equal it. */
export function shareUnder(sorted: readonly number[], value: number): number {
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
