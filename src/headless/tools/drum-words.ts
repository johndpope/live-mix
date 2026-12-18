// The drum that a word means in a kit that is being made. Steps go by the names
// that a kit has for its drums. So a drum gets the name that the engine has for
// it where steps find that by the same word, and else it is called what it was
// called here. Each lies on the key where it lies in every kit.

import { GENERAL_MIDI } from '../../library/formats/drums'
import { labelOf } from '../../library/instruments/own-file'
import { readWords } from '../../library/names'
import { SOUND_FAMILIES, type SoundFamily } from '../../library/types'
import { editDistance, plainName } from '../names'
import { drumNamed, kitDrums } from '../piece/drums'

/** A drum of a kit. */
export interface DrumWord {
  readonly name: string
  readonly key: number
  /** Whether anything here knows the word for one of a drum. */
  readonly isKnown: boolean
}

/** The drums of the stock kits that the map of keys has no place for. */
const STOCK = ['drum-kit', 'club-kit', 'glitch-kit'].flatMap((id) =>
  Object.keys(kitDrums(id) ?? {}),
)
const NAMES = [...new Set([...GENERAL_MIDI.values(), ...STOCK])]
/** Of a drum that has two keys, the one that most kits have it on. */
const [KICK, OTHER_KICK] = [36, 35]
const MAPPED = [...GENERAL_MIDI].sort(
  ([a], [b]) => Number(a === OTHER_KICK) - Number(b === OTHER_KICK) || a - b,
)
/** What nothing has a place for lies from here up, and under the lowest drum where that is not enough. */
const BESIDE = [82, 127] as const
const KEYS = [
  ...Array.from({ length: BESIDE[1] - BESIDE[0] + 1 }, (_, i) => BESIDE[0] + i),
  ...Array.from({ length: KICK - 1 }, (_, i) => KICK - 2 - i),
  // So many leave no key beside the drums that are known. They lie on those of the ones that the kit has not.
  ...Array.from({ length: BESIDE[0] - OTHER_KICK }, (_, i) => BESIDE[0] - 1 - i),
]

/** The words that a misspelled one is held against: the names, and what several of them have in common. */
const SPELLED = [...new Set([...NAMES, ...NAMES.map((name) => name.split(' ').at(-1) ?? name)])]
/** With fewer letters than these, one that is wrong makes another word of it. */
const [LETTERS, OF] = [3, 4]
/** Words that are one letter away from a drum, and mean what they say. */
const NO_MISTAKE = new Set(
  'clack clink clip crush flick fuzz guira pick slap slash stick trash'.split(' '),
)

/** What the library reads in a word, as it does in the name of a file: a family, and what tells it from others of that. */
interface Meaning {
  readonly family?: SoundFamily
  readonly words: readonly string[]
}
function meaningOf(word: string): Meaning {
  const short = plainName(word)
  const { families, words } = readWords(Object.hasOwn(SHORT, short) ? SHORT[short] : word)
  const told = words.filter((each) => !/^\d+$/.test(each))
  return {
    family: families.at(0)?.family,
    words: told.map((each) => (Object.hasOwn(SAME, each) ? SAME[each] : each)),
  }
}
const SAME: Readonly<Record<string, string>> = { hi: 'high', lo: 'low', middle: 'mid' }
/** Two letters that stand for a drum in the names of files, beside those that are read in any name. */
const SHORT: Readonly<Record<string, string>> = {
  cl: 'claves',
  hc: 'high conga',
  lc: 'low conga',
  ma: 'maracas',
  mc: 'mid conga',
  ph: 'pedal hat',
}
const MEANINGS = new Map(NAMES.map((name) => [name, meaningOf(name)]))
const READ = new Set([...MEANINGS.values()].flatMap(({ words }) => words))

/**
 * What each word means. Those that were asked for under the names that a kit
 * has already, `there`, mean these. A word that is nearly the name of a drum,
 * and nothing else, comes back with what it is near to.
 */
export function drumsMeant(
  words: readonly string[],
  there: Readonly<Record<string, number>> = {},
): ReadonlyMap<string, DrumWord | { readonly near: readonly string[] }> {
  const meant = new Map<string, DrumWord | { readonly near: readonly string[] }>()
  const taken = new Set(Object.values(there))
  const free = (keys: readonly number[]): number | undefined => keys.find((key) => !taken.has(key))
  const put = (word: string, name: string, keys: readonly number[], isKnown = true): void => {
    const known = [...meant.values()].find((each) => 'name' in each && each.name === name)
    const key = known && 'key' in known ? known.key : (free(keys) ?? free(KEYS) ?? 0)
    taken.add(key)
    meant.set(word, { name, key, isKnown })
  }

  const own: string[] = []
  for (const word of words) {
    const its = drumMeant(word, there)
    const name = its ?? engineName(word)
    if (name === undefined) own.push(word)
    else if (its !== undefined) meant.set(word, { name, key: there[its], isKnown: true })
    else put(word, name, keysOf(name))
  }
  // The names of the engine have their keys before any others.
  for (const word of own) {
    const near = misspelled(word)
    if (near.length > 0) meant.set(word, { near })
    else put(word, labelOf(word), keysLike(word), isOfDrums(meaningOf(word)))
  }
  return new Map(words.flatMap((word) => [[word, meant.get(word) ?? { near: [] }] as const]))
}

const isOfDrums = ({ family }: Meaning): boolean =>
  family !== undefined && SOUND_FAMILIES[family] === 'drums'

/**
 * The drum of a kit that a word means, by its name there. Steps play the closed
 * hat for a pedal hat where a kit has none, but whoever changes the one does not
 * mean the other: a word that says more than the name of a drum is for another.
 */
export function drumMeant(
  word: string,
  there: Readonly<Record<string, number>>,
): string | undefined {
  const key = drumNamed(word, there)
  const name = Object.keys(there).find((each) => there[each] === key)
  if (name === undefined || plainName(name) === plainName(word)) return name
  return saysNoMore(word, meaningOf(name)) ? name : undefined
}

/** Whether a word says nothing that is not in the name of a drum, as far as anybody can read it. */
function saysNoMore(word: string, its: Meaning): boolean {
  const { family, words } = meaningOf(word)
  return family === undefined || words.every((each) => its.words.includes(each))
}

const ALL = Object.fromEntries(NAMES.map((name, i) => [name, i]))

/**
 * The name that the engine has for a drum, where steps find that by the word and
 * the word says no more: a pair of maracas is a shaker, and is not called one.
 */
function engineName(word: string): string | undefined {
  const found = drumNamed(word, ALL)
  if (found === undefined) return undefined
  const name = NAMES[found]
  if (plainName(name) === plainName(word)) return name
  // One that can be either of several is left what it is called.
  const others = Object.entries(ALL).filter(([other]) => other !== name)
  if (drumNamed(word, Object.fromEntries(others)) !== undefined) return undefined
  return saysNoMore(word, meaningOf(name)) ? name : undefined
}

const keysOf = (name: string): number[] =>
  MAPPED.flatMap(([key, each]) => (each === name ? [key] : []))

/** The keys of what a word is like: of what has all of its words first, then of its kind. */
function keysLike(word: string): number[] {
  const { family, words } = meaningOf(word)
  if (family === undefined) return keysOf(word)
  const alike = MAPPED.filter(([, name]) => MEANINGS.get(name)?.family === family)
  const same = alike.filter(([, name]) =>
    words.every((each) => MEANINGS.get(name)?.words.includes(each)),
  )
  // Percussion can be anything that is struck.
  return [...same, ...(family === 'percussion' ? [] : alike)].map(([key]) => key)
}

/** The drums that a word can be with one letter wrong. A name with a number is meant as it is. */
function misspelled(word: string): string[] {
  const asked = plainName(word)
  const { family, words } = meaningOf(word)
  const isRead = family !== undefined && words.every((each) => READ.has(each))
  if (isRead || asked.length < LETTERS || /\d/.test(asked) || NO_MISTAKE.has(asked)) return []
  return SPELLED.filter((name) => {
    const plain = plainName(name)
    return plain.length >= OF && editDistance(asked, plain) === 1 && asked !== `${plain}s`
  })
}

/** Which hat a word means. Undefined for what is no hat. */
export function hatOf(word: string): 'open' | 'closed' | 'pedal' | undefined {
  const { family, words } = meaningOf(word)
  if (family !== 'hat') return undefined
  if (words.includes('pedal')) return 'pedal'
  return words.includes('open') || words.includes('half') ? 'open' : 'closed'
}
