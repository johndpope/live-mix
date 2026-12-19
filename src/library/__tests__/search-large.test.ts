// What a search costs in a library of thousands of sounds. A request of many words is looked
// for as one of few is: what nothing is called by is looked for in all names and folders once,
// for all such words together. And who asks only for what is the thing gets nothing else.

import { describe, expect, it } from 'vitest'
import { searchLibrary } from '../search'
import { type Searchable } from '../search-card'
import { type LibrarySound } from '../types'
import { madeSound } from './made-sounds'

/** Kicks and cellos, half of each. */
const SOUNDS = Array.from({ length: 60 }, (_, i) =>
  madeSound(`${i % 2 === 0 ? 'Drums/Kick' : 'Strings/Cello'} ${i}.wav`, { number: i }),
)

/** A library that counts how often somebody looks where one of its sounds lies. */
function watched(): { library: Searchable; looks: () => number } {
  let looks = 0
  const sounds = SOUNDS.map((sound): LibrarySound => ({
    ...sound,
    get places() {
      looks += 1
      return sound.places
    },
  }))
  const library: Searchable = {
    sounds: () => sounds,
    instruments: () => [],
    get: (id) => sounds.find((each) => each.id === id),
  }
  // What is read of an entry before it is graded is read once for all searches.
  searchLibrary(library, { text: 'kick' })
  looks = 0
  return { library, looks: () => looks }
}

const looksFor = (text: string): number => {
  const { library, looks } = watched()
  searchLibrary(library, { text })
  return looks()
}

describe('a word that nothing is called by', () => {
  it('costs no more passes where there are more of them', () => {
    const one = looksFor('kick zorbly')
    expect(one).toBeGreaterThan(0)
    expect(looksFor('kick zorbly quixle brund')).toBe(one)
  })

  it('is still found by its letters in each of the places that a name comes from', () => {
    const library: Searchable = {
      sounds: () => [
        madeSound('Drums/Kick.wav', { number: 1 }),
        madeSound('Zorbly and Quixle/Kick Tin.wav', { number: 2 }),
        madeSound('Drums/bigbrundkick.wav', { number: 3 }),
      ],
      instruments: () => [],
      get: () => undefined,
    }
    const { unused, lacks } = searchLibrary(library, { text: 'kick zorbly brund wuffle' })
    expect(unused).toEqual(['wuffle'])
    // The second of them is part of a name, but of none that is a kick.
    expect(lacks.words).toEqual(['brund', 'wuffle'])
  })
})

describe('what is asked for with the least that it has to be', () => {
  const library: Searchable = {
    sounds: () => SOUNDS,
    instruments: () => [],
    get: () => undefined,
  }

  it('leaves out what is less than that, and nothing else changes', () => {
    const all = searchLibrary(library, { text: 'kick', limit: Infinity })
    const some = searchLibrary(library, { text: 'kick', limit: Infinity, least: 0.5 })
    const idsOf = (hits: typeof all.hits) => hits.map(({ entry, score }) => [entry.id, score])
    expect(all.hits).toHaveLength(60)
    expect(some.hits).toHaveLength(30)
    expect(idsOf(some.hits)).toEqual(idsOf(all.hits.filter(({ meets }) => meets >= 0.5)))
  })

  it('is what comes near where nothing is so much of it, or else the first few of all', () => {
    const asked = (text: string, least?: number) =>
      searchLibrary(library, { text, limit: Infinity, least }).hits.map(({ entry }) => entry.id)
    // A viola is no cello and no kick, and is a string as a cello is.
    const cellos = asked('cello').slice(0, 30)
    expect(asked('viola', 0.9)).toHaveLength(30)
    expect(new Set(asked('viola', 0.9))).toEqual(new Set(cellos))
    expect(asked('choir')).toHaveLength(60)
    expect(asked('choir', 0.9)).toEqual(asked('choir').slice(0, 3))
  })
})
