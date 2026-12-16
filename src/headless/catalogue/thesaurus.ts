// The tables of what people say (`synonyms.ts`, `characters.ts`, `faults.ts`),
// read once and looked up by a word or a phrase. Both ends are cut back to their
// stems, so that a row is found by every form of its words.

import { characterOf, type Figure, meaningOf } from '../../library/words'
import { CHARACTERS, NOTHING } from './characters'
import { FAULTS } from './faults'
import { plainWords, stemOf, stemsOf } from './stems'
import { THINGS } from './synonyms'
import { type CatalogueFamily } from './types'

/** Some words that a thing can be called by: what they are, and their stems. */
export interface Called {
  readonly text: string
  readonly stems: readonly string[]
}

/** One thing that a phrase can stand for, or one way to be. */
export interface Sense {
  /** A thing, or how a thing is. */
  readonly of: 'thing' | 'character'
  readonly same: readonly Called[]
  readonly near: readonly Called[]
  /** Stems of something else that has the same name. */
  readonly not: ReadonlySet<string>
  /** Whether everything in its families is it. */
  readonly any: boolean
  /** Whether the words can stand for it, and mostly do not. */
  readonly seldom: boolean
  /** Where it is looked for, the likeliest first. */
  readonly families: readonly CatalogueFamily[]
  /** What it would measure, against others of its kind. */
  readonly figures: readonly (readonly [figure: Figure, way: 1 | -1])[]
  /** Whether half of its kind measure so already: what is not to be bright need not be the darkest there is. */
  readonly isLoose?: boolean
}

const ROW =
  /^(?<seldom>\? )?(?<said>[^=]+)=(?<same>[^~!|(]*)(?:~(?<near>[^!|(]*))?(?:!(?<not>[^|(]*))?(?:\|(?<figures>[^(]*))?(?:\((?<also>[^)]*)\))?$/

const itemsOf = (list = ''): string[] =>
  list
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')

const calledOf = (list?: string): Called[] =>
  itemsOf(list)
    .filter((text) => text !== '*')
    .map((text) => ({ text, stems: stemsOf(text) }))

/** What a row says, and what it is said by. */
function readRow(row: string, of: Sense['of'], family?: CatalogueFamily): [string[], Sense] {
  const { seldom, said, same, near, not, figures = '', also = '' } = ROW.exec(row)?.groups ?? {}
  const families = [...(family ? [family] : []), ...also.split(' ')].filter((name) => name !== '')
  const sense: Sense = {
    ...{ of, same: calledOf(same), near: calledOf(near), not: new Set(stemsOf(not ?? '')) },
    ...{ any: [...itemsOf(same), ...itemsOf(near)].includes('*'), seldom: seldom !== undefined },
    families: families as CatalogueFamily[],
    figures: plainWords(figures).flatMap(characterOf),
  }
  return [itemsOf(said), sense]
}

/** Rows by what they are said by: the phrase as it is written, and its stems. */
interface Book {
  readonly written: Map<string, Sense[]>
  readonly cut: Map<string, Sense[]>
}

interface Tables {
  /** What things are, and how they are. */
  readonly said: Book
  /** What is wrong with them. */
  readonly faults: Book
  /** Every word of every phrase, to spell by. */
  readonly words: ReadonlySet<string>
}

function readTables(): Tables {
  const said: Book = { written: new Map(), cut: new Map() }
  const faults: Book = { written: new Map(), cut: new Map() }
  const words = new Set<string>()
  const put = (map: Map<string, Sense[]>, key: string, sense: Sense) => {
    const senses = map.get(key) ?? []
    if (!senses.includes(sense)) senses.push(sense)
    map.set(key, senses)
  }
  const add = ({ written, cut }: Book, text: string, of: Sense['of'], family?: CatalogueFamily) => {
    for (const row of text.split('\n').map((line) => line.trim())) {
      if (row === '') continue
      const [phrases, sense] = readRow(row, of, family)
      for (const phrase of phrases) {
        const all = plainWords(phrase)
        for (const word of all) words.add(word)
        put(written, all.join(' '), sense)
        put(cut, all.map(stemOf).join(' '), sense)
        // "Door bell" is as often one word.
        if (all.length > 1 && all.join('').length > 4) put(written, all.join(''), sense)
      }
    }
  }
  for (const [family, text] of Object.entries(THINGS)) {
    add(said, text, 'thing', family as CatalogueFamily)
  }
  add(said, CHARACTERS, 'character')
  for (const [family, text] of Object.entries(FAULTS)) {
    add(faults, text, 'thing', family as CatalogueFamily)
  }
  return { said, faults, words }
}

let tables: Tables | undefined

const table = (): Tables => {
  tables ??= readTables()
  return tables
}

/** The most words a phrase of the tables has. */
export const LONGEST = 5

/**
 * What some words that stand together can mean, or undefined where no row has
 * them. A word that mostly holds a sentence together is only what a row has as
 * it is written: "we need" is nothing wee, and "to be" is no bees.
 */
export function sensesOf(words: readonly string[]): readonly Sense[] | undefined {
  return lookUp(table().said, words)
}

/** What mends a sound of which some words say what is wrong with it, or undefined where no row has them. */
export function mendingOf(words: readonly string[]): readonly Sense[] | undefined {
  return lookUp(table().faults, words)
}

function lookUp({ written, cut }: Book, words: readonly string[]): readonly Sense[] | undefined {
  const senses = written.get(words.join(' '))
  if (senses || (words.length === 1 && saysNothing(words[0]))) return senses
  return cut.get(words.map(stemOf).join(' '))
}

/**
 * A word as the library reads the names of sound files, where "gtr" is a guitar
 * and "vox" a voice: what it stands for in full.
 */
export function inFull(word: string): string | undefined {
  const meaning = meaningOf(word)
  return meaning?.tag ?? meaning?.family
}

/** Whether a word only holds a request together. */
export const saysNothing = (word: string): boolean =>
  word.length < 2 || NOTHING.has(word) || meaningOf(word)?.nothing === true

/** Every word that the tables know, for a misspelt one to be set right by. */
export function* wordsKnown(): Generator<string> {
  yield* table().words
  yield* NOTHING
}

/** Whether a word is one that the tables or the library know, in any of its forms. */
export const isWord = (word: string): boolean =>
  saysNothing(word) ||
  table().words.has(word) ||
  sensesOf([word]) !== undefined ||
  mendingOf([word]) !== undefined ||
  inFull(word) !== undefined
