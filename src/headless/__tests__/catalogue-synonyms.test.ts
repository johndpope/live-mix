// The tables of what people say. They are written by hand, so what would make a
// row of them say nothing is looked for here. Whether the bank has the words
// that they call things by is asked where the packs are open
// (catalogue-find.test.ts).

import { describe, expect, it } from 'vitest'

import { CHARACTERS } from '../catalogue/characters'
import { FAULTS } from '../catalogue/faults'
import { plainWords, stemOf, stemsOf } from '../catalogue/stems'
import { THINGS } from '../catalogue/synonyms'
import { LONGEST, mendingOf, sensesOf } from '../catalogue/thesaurus'
import { CATALOGUE_FAMILIES } from '../catalogue/types'

/** What a row is said by, each phrase as its words. */
const saidIn = (row: string): string[][] =>
  row
    .replace(/^\? /, '')
    .split('=')[0]
    .split(',')
    .map((phrase) => plainWords(phrase))

/** The rows of some tables, each with what it says by each of its phrases. */
const rowsOf = (tables: readonly string[], look: typeof sensesOf) =>
  tables
    .flatMap((table) => table.split('\n').map((line) => line.trim()))
    .filter((line) => line !== '')
    .map((row) => ({ row, said: saidIn(row).map((words) => ({ words, senses: look(words) })) }))

const rows = [
  ...rowsOf([...Object.values(THINGS), CHARACTERS], sensesOf),
  ...rowsOf(Object.values(FAULTS), mendingOf),
]
const phrases = rows.flatMap(({ said }) => said)

describe('the stem of a word', () => {
  it.each([
    ['dark', 'darken', 'darkens', 'darkened', 'darker', 'darkest', 'darkness'],
    ['soft', 'soften', 'softened', 'softly'],
    ['bright', 'brighten', 'brightening'],
    ['long', 'lengthen', 'longer'],
    ['airy', 'airier'],
    ['muddy', 'muddier', 'muddiness'],
    ['sad', 'sadness'],
    ['flutter', 'flutters', 'fluttered', 'fluttering'],
    ['shower', 'showers', 'showery'],
    ['shiny', 'shinier', 'shine'],
    ['lively', 'livelier', 'liven'],
  ])('is the same for every form of %s', (word, ...forms) => {
    for (const form of forms) expect(stemOf(form), form).toBe(stemOf(word))
  })

  it('is not cut to that of another word', () => {
    for (const [word, other] of [
      ['flutter', 'flute'],
      ['mother', 'moth'],
      ['garden', 'guard'],
      ['golden', 'goal'],
      ['lightning', 'light'],
      ['flatten', 'flat'],
      // What thickens a sound is not how thick one is.
      ['thickener', 'thick'],
    ])
      expect(stemOf(word), word).not.toBe(stemOf(other))
  })
})

describe('the stems of a text', () => {
  it('are those of its words, and what an apostrophe joins is one', () => {
    expect(stemsOf("It doesn’t ring like a ship's horns")).toEqual([
      ...['it', 'doesnt', 'ring', 'like', 'a', 'ship', 'horn'],
    ])
  })

  it('say what there is none of, as far as the next clause or a word that begins another', () => {
    expect(stemsOf('No drums, warm')).toEqual(['no drum', 'warm'])
    expect(stemsOf('without loud drums and warm')).toEqual(['no loud', 'no drum', 'and', 'warm'])
  })
})

describe('the tables of what people say', () => {
  it('are found by every phrase that they have', () => {
    expect(rows.length).toBeGreaterThan(400)
    expect(phrases.filter(({ words: { length } }) => length === 0 || length > LONGEST)).toEqual([])
    expect(phrases.filter(({ senses }) => senses === undefined)).toEqual([])
  })

  it('are found by two words that somebody writes as one', () => {
    for (const [one, ...two] of [
      ['sinewave', 'sine', 'wave'],
      ['churchbells', 'church', 'bells'],
    ]) {
      expect(sensesOf([one]), one).toBeDefined()
      expect(sensesOf([one]), one).toEqual(sensesOf(two))
    }
  })

  it('say something in every row: what is meant, or how it measures', () => {
    const idle = rows.filter(({ said }) =>
      said.some(({ senses = [] }) =>
        senses.some(
          ({ same, near, any, figures }) =>
            same.length + near.length + figures.length === 0 && !any,
        ),
      ),
    )
    expect(idle.map(({ row }) => row)).toEqual([])
  })

  it('look in families that there are', () => {
    const families = new Set<string>(CATALOGUE_FAMILIES)
    const named = phrases.flatMap(({ senses = [] }) => senses.flatMap((sense) => sense.families))
    expect(named.filter((name) => !families.has(name))).toEqual([])
    expect(Object.keys(THINGS).sort()).toEqual([...CATALOGUE_FAMILIES].sort())
  })
})
