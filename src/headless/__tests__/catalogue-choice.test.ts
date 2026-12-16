// What comes back for a query: what it asks of every hit holds, there are as
// many as it wants, and they are a choice and not eight of one thing.

import { describe, expect, it } from 'vitest'

import { catalogueEntries } from '../catalogue/entries'
import { searchCatalogue } from '../catalogue/search'
import {
  CATALOGUE_FAMILIES,
  type CatalogueEntry,
  type CatalogueFacts,
  type CatalogueQuery,
} from '../catalogue/types'

const thing = (name: string, also: Partial<CatalogueEntry> = {}): CatalogueEntry => ({
  ...{ kind: 'sound', id: name.toLowerCase().replaceAll(' ', '-'), name, about: '', family: 'pad' },
  ...also,
})

const measured = (some: Partial<CatalogueFacts>): { facts: CatalogueFacts } => ({
  facts: { loudness: -20, brightness: 500, attack: 0.1, tail: 1, seconds: 5, ...some },
})

const namesOf = (entries: readonly CatalogueEntry[], query: CatalogueQuery): string[] =>
  searchCatalogue(entries, query).hits.map(({ entry }) => entry.name)

const bank = catalogueEntries()

describe('what holds for every hit', () => {
  const query = { text: 'slow bright bells', limit: 40 }

  it('is the kind that was asked for', () => {
    for (const kind of ['sound', 'effect', 'recipe'] as const) {
      const { hits } = searchCatalogue(bank, { ...query, kind })
      expect(hits).toHaveLength(40)
      expect(hits.every(({ entry }) => entry.kind === kind)).toBe(true)
    }
  })

  it('is the family', () => {
    const { hits } = searchCatalogue(bank, { ...query, family: 'bass' })
    expect(hits).toHaveLength(40)
    expect(hits.every(({ entry }) => entry.family === 'bass')).toBe(true)
  })

  it('is how bright and how long it measures', () => {
    const { hits } = searchCatalogue(bank, { ...query, brightness: [800, 1500], seconds: [1, 3] })
    expect(hits.length).toBeGreaterThan(8)
    for (const { entry } of hits) {
      const { brightness = 0, seconds = 0 } = entry.facts ?? {}
      expect(brightness).toBeGreaterThanOrEqual(800)
      expect(brightness).toBeLessThanOrEqual(1500)
      expect(seconds).toBeGreaterThanOrEqual(1)
      expect(seconds).toBeLessThanOrEqual(3)
    }
  })

  it('is measured, where a measure is asked for', () => {
    const entries = [thing('Velvet'), thing('Other', measured({ brightness: 300 }))]
    expect(namesOf(entries, { text: 'velvet', brightness: [200, 400] })).toEqual(['Other'])
  })
})

describe('how many hits there are', () => {
  it('is eight where nothing is said of it, and else what is said', () => {
    for (const text of ['piano', '']) {
      expect(searchCatalogue(bank, { text }).hits, text).toHaveLength(8)
      for (const limit of [0, 1, 1000]) {
        const { hits } = searchCatalogue(bank, { text, limit })
        expect(hits, text).toHaveLength(limit)
        expect(new Set(hits.map(({ entry }) => entry)).size, text).toBe(limit)
      }
    }
  })

  it('is no more than that where more of them have the name', () => {
    const two = [thing('Velvet'), thing('Velvet', { id: 'other' })]
    expect(searchCatalogue(two, { text: 'velvet', limit: 1 }).hits).toHaveLength(1)
  })

  it('is no more than hold what is asked of every hit', () => {
    const rain = bank.filter(({ family }) => family === 'weather')
    const { hits } = searchCatalogue(bank, { text: 'rain', family: 'weather', limit: 1000 })
    expect(hits).toHaveLength(rain.length)
    expect(searchCatalogue(bank, { text: 'rain', kind: 'effect', family: 'weather' }).hits).toEqual(
      [],
    )
  })
})

describe('eight hits', () => {
  it('are a choice, and not one instrument with eight of its presets', () => {
    const many = Array.from({ length: 20 }, (_, n) =>
      thing(`Felt keys ${n}`, { id: 'felt-keys', preset: `${n}`, family: 'keys' }),
    )
    const others = ['Glass', 'Stage', 'Parlour'].map((name) =>
      thing(`${name} keys`, { family: 'keys' }),
    )
    const names = namesOf([...many, ...others], { text: 'felt keys' })
    expect(names[0]).toBe('Felt keys 0')
    expect(names).toEqual(expect.arrayContaining(['Glass keys', 'Stage keys', 'Parlour keys']))
  })

  it('are no two with nearly one name, as long as there is another that is as good', () => {
    const entries = ['Old glass hill', 'Old glass hills', 'Wide glass lake'].map((name) =>
      thing(name),
    )
    expect(namesOf(entries, { text: 'glass' })[1]).toBe('Wide glass lake')
  })

  it('are what is not wanted only after all that is something else', () => {
    const pads = [1, 2, 3].map((n) => thing(`Glass pad ${n}`, { id: 'glass-pad', preset: `${n}` }))
    const piano = thing('Piano', { family: 'keys' })
    expect(namesOf([piano, ...pads], { text: 'no piano' })[3]).toBe('Piano')
  })

  it('are each of another family, where nothing is asked for', () => {
    const familiesIn = (query: CatalogueQuery): number =>
      new Set(searchCatalogue(bank, query).hits.map(({ entry }) => entry.family)).size
    for (const text of [undefined, '', 'something, please', 'no piano', 'a sound effect']) {
      expect(familiesIn({ text }), text).toBe(8)
    }
    expect(familiesIn({ kind: 'sound' })).toBe(8)
    expect(familiesIn({ kind: 'recipe' })).toBe(8)
    // There are three of those.
    expect(familiesIn({ kind: 'effect', limit: 3 })).toBe(3)
    expect(familiesIn({ limit: CATALOGUE_FAMILIES.length })).toBe(CATALOGUE_FAMILIES.length)
  })

  it('come from several instruments where the bank has several', () => {
    for (const text of ['felt piano', 'warm pad', 'bell', 'drums', 'strings']) {
      const instruments = searchCatalogue(bank, { text, kind: 'sound' }).hits.map(
        ({ entry }) => entry.instrument ?? entry.id,
      )
      expect(new Set(instruments).size, text).toBeGreaterThanOrEqual(3)
    }
  })
})
