// Words that mean two things. A café is a bar as well, and a loop of four bars is no café. A key
// of F minor is written like a kind of synthesis, and a folder that is called after nature has
// more in it than forests. What is said in other words goes for a thing only where nobody would
// take it for something else.

import { describe, expect, it } from 'vitest'
import { searchLibrary, type SearchResult } from '../search'
import { type LibraryEntry, type LibraryInstrument } from '../types'
import { findInstruments, madeSound, type Making } from './made-sounds'

type Made = readonly [path: string, making?: Making]

function find(text: string, ...made: readonly Made[]): SearchResult {
  const sounds = made.map(([path, making], number) =>
    madeSound(`${path}.wav`, { number, seconds: 1, ...making }),
  )
  const instruments = findInstruments(sounds)
  const all = new Map<string, LibraryEntry>([...sounds, ...instruments].map((one) => [one.id, one]))
  const library = {
    ...{ sounds: () => sounds, instruments: () => instruments },
    get: (id: string) => all.get(id),
  }
  return searchLibrary(library, { text, limit: 50 })
}

const names = (text: string, ...made: readonly Made[]): string[] =>
  find(text, ...made).hits.map(({ entry }) => entry.name)

/** From here on something counts as the very thing. */
const VERY = 0.7

describe('a word that has another meaning in a name', () => {
  it.each([
    ['digital bass', 'digital', 'Loops/Bass Alder 90bpm Fm'],
    ['restaurant', 'restaurant', 'Loops/Drums Alder 4 Bar'],
    ['crowd', 'crowd', 'Loops/Drums Alder 4 Bar'],
    ['forest', 'forest', 'Nature/Rain Alder'],
    ['computer', 'computer', 'Loops/Drums Processing Alder'],
    ['explosion', 'explosion', 'Loops/Exp Keys Alder'],
    ['sweep', 'sweep', 'Loops/SW Drums Alder'],
    ['scratch', 'scratch', 'DJ Tools/Kick Alder'],
  ])('says nothing of what is asked for: "%s"', (text, word, path) => {
    expect(find(text, [path], ['Loops/Bass Birch 90bpm Gm']).unused).toEqual([word])
  })

  it.each([
    ['bottle', 'Foley/Glass Break Alder'],
    ['street', 'Foley/Car Horn Alder'],
    ['nature', 'Field/Forest Alder'],
    ['verse', 'Vocals/Hook Alder'],
  ])('is only near where it says a part of it: "%s"', (text, path) => {
    const [first] = find(text, [path]).hits
    expect(first.meets).toBeGreaterThanOrEqual(0.5)
    expect(first.meets).toBeLessThan(VERY)
  })

  it('is no low tom where it is one of low fidelity', () => {
    const { hits } = find('floor tom', ['Toms/Lo-Fi Tom Alder'], ['Toms/Lo Tom Birch'])
    expect(hits.map(({ entry }) => entry.name)).toEqual(['Lo Tom Birch', 'Lo-Fi Tom Alder'])
    expect(hits.map(({ called }) => called.includes('floor'))).toEqual([true, false])
  })

  it('is found by the two words of it all the same', () => {
    expect(names('lo-fi tom', ['Toms/Tom Alder'], ['Toms/Lo-Fi Tom Birch'])[0]).toBe(
      'Lo-Fi Tom Birch',
    )
    expect(names('lofi tom', ['Toms/Tom Alder'], ['Toms/Lo Fi Tom Birch'])[0]).toBe(
      'Lo Fi Tom Birch',
    )
  })
})

describe('a word that is measured beside a thing', () => {
  const tails = [0.2, 0.6, 1.2, 2.4].map((tailSec, i): Made => [
    `Kicks/Kick ${['Alder', 'Birch', 'Cedar', 'Elm'][i]}`,
    { seconds: 3, heard: { tailSec, attackSec: 0.001 * (i + 1) } },
  ])

  it('is so there: a kick with a reverb is one that rings', () => {
    expect(names('kick with reverb', ...tails)[0]).toBe('Kick Elm')
  })

  it.each(['reverb', 'slap', 'bowed'])('is met by no measure alone: "%s"', (text) => {
    const { hits, unused } = find(text, ...tails)
    expect(hits.filter(({ meets }) => meets >= 0.5)).toEqual([])
    expect(unused).toEqual([text])
  })
})

describe('one of a kind', () => {
  it.each([
    ['drum machine', 'Kicks/808 Kick Alder'],
    ['latin', 'Loops/Samba Alder 98bpm'],
    ['world', 'Loops/Arabic Alder 98bpm'],
    ['african', 'Loops/Afrobeat Alder 98bpm'],
    ['animals', 'Field/Dog Bark Alder'],
    ['weather', 'Field/Rain Alder'],
  ])('goes for what is asked for by the word for all of them: "%s" and "%s"', (all, path) => {
    expect(find(all, [path]).hits[0].meets).toBeGreaterThanOrEqual(VERY)
  })

  it.each([
    ['samba', 'Loops/Salsa Alder 98bpm'],
    ['samba', 'Loops/Latin Alder 98bpm'],
    ['arabic', 'Loops/Indian Alder 98bpm'],
    ['arabic', 'Loops/World Alder 98bpm'],
  ])('is not another of them, nor all of them: "%s" and "%s"', (one, path) => {
    const [first] = find(one, [path]).hits
    expect(first.meets).toBeGreaterThanOrEqual(0.5)
    expect(first.meets).toBeLessThan(VERY)
  })
})

describe('two words that are one', () => {
  it.each([
    ['thunder storm', 'Field/Storm Alder', 'Field/Rain Birch'],
    ['rain fall', 'Field/Rain Alder', 'FX/Downlifter Fall Birch'],
    ['water fall', 'Field/Waterfall Alder', 'FX/Downlifter Fall Birch'],
  ])('are read as that: "%s"', (text, asked, other) => {
    const [first, ...others] = find(text, [other], [asked]).hits
    expect(first.entry.name).toBe(asked.slice(asked.indexOf('/') + 1))
    expect(first.meets).toBeGreaterThanOrEqual(VERY)
    for (const { meets } of others) expect(meets).toBeLessThan(VERY)
  })

  it('are how low a sound lies, and not where a piece ends', () => {
    const low: Making = { heard: { shares: [0.8, 0.1, 0.1, 0] } }
    const high: Making = { heard: { shares: [0.1, 0.1, 0.8, 0] } }
    const made: Made[] = [
      ['Kicks/Kick Outro Alder', high],
      ['Kicks/Kick Birch', low],
    ]
    const { hits, unused } = find('kick with a lot of low end', ...made)
    expect(hits[0].entry.name).toBe('Kick Birch')
    expect(unused).not.toContain('end')
  })
})

describe('what comes first', () => {
  it('is what has the word itself, whatever it is filed as, before what says the same', () => {
    const made: Made[] = [['Foley/Glass Break Alder'], ['Impacts/Glass Shatter Birch']]
    expect(names('glass shatter', ...made)[0]).toBe('Glass Shatter Birch')
    expect(names('glass break', ...made)[0]).toBe('Glass Break Alder')
  })

  it('is one recording before the instrument that is played with it, also where one hit is asked for', () => {
    // That a recording is played once is never as sure as that an instrument does not go round.
    const loop = { value: false, sure: 0.75 }
    const recorded = ['C2', 'C3', 'C4', 'C5'].map((note, number) =>
      madeSound(`Kicks/Moss Kick ${note}.wav`, {
        ...{ number, seconds: 0.4 },
        heard: { pitch: { value: 36 + 12 * number, sure: 0.9 }, loop },
      }),
    )
    const instrument: LibraryInstrument = {
      ...findInstruments(recorded)[0],
      family: { value: 'kick', from: 'name', sure: 0.9 },
    }
    const one = madeSound('Kicks/Kick Alder.wav', { number: 9, seconds: 0.4, heard: { loop } })
    const library = {
      ...{ sounds: () => [...recorded, one], instruments: () => [instrument] },
      get: () => undefined,
    }
    for (const text of ['kick', 'kick one shot', 'single kick']) {
      const [first, second] = searchLibrary(library, { text }).hits
      expect(first.entry).toBe(one)
      expect(second.entry).toBe(instrument)
    }
  })
})
