// A list of things made ready to be searched: which of them has a word, and
// where, and how each measures against the others of its family. It is made
// once for a list and kept as long as the list is.

import { plainName } from '../names'
import { plainWords, stemsOf } from './stems'
import {
  type CatalogueEntry,
  type CatalogueFacts,
  type CatalogueFamily,
  type CatalogueKind,
} from './types'

/** Where a word stands in an entry, the place that says most of it first. */
const PLACES = ['name', 'id', 'words', 'instrument', 'about'] as const
export type Place = (typeof PLACES)[number]

/** What a word is worth by where it stands: what a thing is called says more than what is said of it. */
const WORTH: Readonly<Record<Place, number>> = {
  ...{ name: 1, id: 1, words: 0.85, instrument: 0.7, about: 0.5 },
}

function textAt(place: Place, entry: CatalogueEntry): string {
  switch (place) {
    case 'words':
      return entry.words?.join(' ') ?? ''
    case 'instrument':
      return entry.instrument ?? ''
    case 'id': {
      // What a device or a pack is called is in the ids of all its presets, and
      // says no more of one than of the next.
      const { id, preset, instrument, pack } = entry
      if (preset !== undefined) return ''
      const shared = [pack, instrument].find((name) => name && id.startsWith(`${name}-`))
      return shared === undefined ? id : id.slice(shared.length)
    }
    default:
      return entry[place]
  }
}

/** The figures that a word can speak of. */
export type Measured = 'brightness' | 'loudness' | 'attack' | 'tail' | 'seconds'

/** What of the facts such a figure is. What an effect does to a sound is what it is called for. */
function figureOf(kind: CatalogueKind, figure: Measured): keyof CatalogueFacts {
  if (kind !== 'effect') return figure
  return figure === 'brightness' ? 'brighter' : figure === 'loudness' ? 'louder' : figure
}

/** What each of the entries that have something is graded, by its place in the list. */
export type Grades = ReadonlyMap<number, number>

export interface Listing {
  readonly entries: readonly CatalogueEntry[]
  /** Whether anything in the list has a word, by its stem. */
  has(stem: string): boolean
  /** How few of the list have it, from near 0 for all of them to 1 for a single one. */
  rarity(stem: string): number
  /** The entries that have all of these stems, each at the least of what one of them is worth in it. */
  matches(stems: readonly string[]): Grades
  /** The sounds that go through an effect which has all of these stems in its name. */
  goThrough(stems: readonly string[]): readonly number[]
  /** Whether a word is among those that an entry is called by, and not only said of it. */
  isCalled(index: number, stem: string): boolean
  /** Whether the name of an entry has some words only where it says what is beside the thing. */
  isBeside(index: number, stems: readonly string[]): boolean
  /** Whether the name of an entry has some words as they stand together. */
  isNamed(index: number, stems: readonly string[]): boolean
  /** The entries that a text is the whole name of, or what is written to use them. */
  calledBy(text: string): readonly number[]
  /** All that `calledBy` finds something by, as names are compared. */
  whole(): Iterable<string>
  /** The entries of a family. */
  inFamily(family: CatalogueFamily): readonly number[]
  /** For each entry the share of its own kind and family that has less of something, 0 to 1, or NaN where it was not measured. */
  shares(figure: Measured): Float64Array
  /** Every word of a name, to spell by. */
  names(): ReadonlySet<string>
}

const NONE: Grades = new Map()

/** Entries by all that each is called, without spaces and signs. */
function readNames(entries: readonly CatalogueEntry[]): ReadonlyMap<string, readonly number[]> {
  const names = new Map<string, number[]>()
  const add = (name: string, index: number) => {
    const key = plainName(name)
    const all = names.get(key) ?? []
    // Who says nothing means nothing of it, though it is called "***".
    if (key !== '' && !all.includes(index)) names.set(key, [...all, index])
  }
  // Two things may have one name, and only one of them is written so.
  entries.forEach(({ id, preset }, index) => {
    if (preset === undefined) add(id, index)
  })
  entries.forEach(({ name }, index) => add(name, index))
  entries.forEach(({ id, preset }, index) => {
    if (preset === undefined) return
    add(`${id} ${preset}`, index)
    // A preset of one word is "Warm" or "Glass", which says nothing without its device.
    if (preset.includes(' ')) add(preset, index)
  })
  return names
}

/** The stems of an entry, place by place. Most of one list is in the next one as well. */
const readAlready = new WeakMap<CatalogueEntry, readonly (readonly string[])[]>()
function stemsIn(entry: CatalogueEntry): readonly (readonly string[])[] {
  const found = readAlready.get(entry) ?? PLACES.map((place) => stemsOf(textAt(place, entry)))
  readAlready.set(entry, found)
  return found
}

/**
 * Where a name goes on to say where a thing is, or what is with it: "Wide ninth
 * in a hall" is a ninth, and no hall.
 */
const BESIDE = / (?:in|into|on|at|by|with|through|under|behind|over|across|near|from|for) .*$/

/** The stems of a name that say only what is beside the thing. A knock on a door is of the door as well. */
const besideAlready = new WeakMap<CatalogueEntry, readonly string[]>()
function besideIn(entry: CatalogueEntry): readonly string[] {
  const before = besideAlready.get(entry)
  if (before) return before
  const own = stemsOf(entry.name.replace(BESIDE, ''))
  const found =
    entry.kind === 'recipe' ? [] : stemsOf(entry.name).filter((stem) => !own.includes(stem))
  besideAlready.set(entry, found)
  return found
}

function read(entries: readonly CatalogueEntry[]): Listing {
  const postings = new Map<string, Map<number, number>>()
  const families = new Map<CatalogueFamily, number[]>()
  const through = new Map<string, number[]>()
  entries.forEach((entry, index) => {
    for (const effect of entry.through ?? []) {
      const all = through.get(effect) ?? []
      through.set(effect, all)
      all.push(index)
    }
    const family = families.get(entry.family) ?? []
    families.set(entry.family, family)
    family.push(index)
    stemsIn(entry).forEach((all, nth) => {
      for (const stem of all) {
        const found = postings.get(stem) ?? new Map<number, number>()
        // The places come in the order of what they are worth.
        if (!found.has(index)) found.set(index, WORTH[PLACES[nth]])
        postings.set(stem, found)
      }
    })
  })

  const phrases = new Map<string, Grades>()
  function matches(stems: readonly string[]): Grades {
    const [first, ...others] = stems.map((stem) => postings.get(stem) ?? NONE)
    if (first === undefined || others.length === 0) return first ?? NONE
    const key = stems.join(' ')
    const before = phrases.get(key)
    if (before) return before
    const all = new Map<number, number>()
    for (const [index, worth] of first) {
      const least = others.reduce((low, other) => Math.min(low, other.get(index) ?? 0), worth)
      if (least > 0) all.set(index, least)
    }
    phrases.set(key, all)
    return all
  }

  const shares = new Map<Measured, Float64Array>()
  function sharesOf(figure: Measured): Float64Array {
    const before = shares.get(figure)
    if (before) return before
    const all = new Float64Array(entries.length).fill(Number.NaN)
    const groups = new Map<string, { index: number; value: number }[]>()
    entries.forEach(({ kind, family, facts }, index) => {
      const value = facts?.[figureOf(kind, figure)]
      if (value === undefined) return
      const group = groups.get(`${kind} ${family}`) ?? []
      groups.set(`${kind} ${family}`, group)
      group.push({ index, value })
    })
    for (const group of groups.values()) {
      group.sort((a, b) => a.value - b.value)
      for (let from = 0, to = 0; from < group.length; from = to) {
        while (to < group.length && group[to].value === group[from].value) to += 1
        // Those that measure the same share the middle of where they lie. One that
        // is alone in its family lies nowhere, and 0 / 0 is no number.
        const share = (from + to - 1) / 2 / (group.length - 1)
        for (let n = from; n < to; n += 1) all[group[n].index] = share
      }
    }
    shares.set(figure, all)
    return all
  }

  let names: ReadonlySet<string> | undefined
  let called: ReadonlyMap<string, readonly number[]> | undefined
  const allNames = () => (called ??= readNames(entries))
  return {
    entries,
    has: (stem) => postings.has(stem),
    rarity(stem) {
      const count = postings.get(stem)?.size ?? 0
      return count === 0 ? 1 : Math.log(1 + entries.length / count) / Math.log(1 + entries.length)
    },
    matches,
    goThrough: (stems) =>
      [...through].flatMap(([effect, all]) => {
        const own = stemsOf(effect)
        return stems.every((stem) => own.includes(stem)) ? all : []
      }),
    isCalled: (index, stem) => (postings.get(stem)?.get(index) ?? 0) > WORTH.about,
    isBeside(index, stems) {
      const beside = besideIn(entries[index])
      return stems.every((stem) => beside.includes(stem))
    },
    isNamed(index, stems) {
      const [name] = stemsIn(entries[index])
      return ` ${name.join(' ')} `.includes(` ${stems.join(' ')} `)
    },
    calledBy: (text) => allNames().get(plainName(text)) ?? [],
    whole: () => allNames().keys(),
    inFamily: (family) => families.get(family) ?? [],
    shares: sharesOf,
    names: () => (names ??= new Set(entries.flatMap(({ name }) => plainWords(name)))),
  }
}

const listings = new WeakMap<readonly CatalogueEntry[], Listing>()

/** A list made ready to be searched. */
export function listingOf(entries: readonly CatalogueEntry[]): Listing {
  const listing = listings.get(entries) ?? read(entries)
  listings.set(entries, listing)
  return listing
}

/** Where in an entry some words stand: the last place that one of them is first found at. */
export function placeOf(entry: CatalogueEntry, stems: readonly string[]): Place {
  const places = stemsIn(entry)
  const at = stems.map((stem) => places.findIndex((all) => all.includes(stem)))
  return PLACES[Math.max(0, ...at)]
}
