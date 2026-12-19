// Two things about the sounds that ship: what a word names outright comes before what only
// has the word in its name, and what is refused in other words than "without" is refused.

import { describe, expect, it } from 'vitest'
import { catalogueEntries, searchCatalogue } from '../catalogue'

const COUNT = 8
const found = (text: string, limit = COUNT): string[] =>
  searchCatalogue(catalogueEntries(), { text, limit }).hits.map(({ entry }) => entry.id)

describe('a word that is the whole name of something', () => {
  it('brings that before those that only share it', () => {
    expect(found('choir synth')[0]).toBe('choir')
  })

  it('brings it before others of its own kind alone, and never before the effect that is asked for', () => {
    const text = 'make one voice sound like a whole choir'
    const { hits } = searchCatalogue(catalogueEntries(), { text, limit: 40 })
    expect(hits[0].entry.kind).toBe('effect')
    expect(hits.find(({ entry }) => entry.kind === 'sound')?.entry.id).toBe('choir')
  })

  it('is no name of a preset, which says how a thing is set and not what it is', () => {
    const [first] = searchCatalogue(catalogueEntries(), { text: 'a small room for the drums' }).hits
    // There is one called "Small room" that takes a small room out of a sound.
    expect(first.entry).toMatchObject({ kind: 'effect', family: 'space' })
  })
})

describe('what is refused', () => {
  it.each([
    'pad apart from strings',
    'a pad lacking strings',
    "a pad that can't have strings",
    'pad with zero strings',
    'a strings-free pad',
  ])('is left out as it is by "without": "%s"', (text) => {
    expect(found(text)).toEqual(found('pad without strings'))
  })
})
