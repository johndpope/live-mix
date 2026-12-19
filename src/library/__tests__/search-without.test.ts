// What a request says it does not want. A name that says so comes first, and what is
// the very thing that was refused is not told at all, however well it meets the rest.

import { describe, expect, it } from 'vitest'
import { searchLibrary, type SearchHit, type SoundQuery } from '../search'
import { findInstruments, type Making, madeSound } from './made-sounds'

type Made = readonly [path: string, making?: Making]

function libraryOf(...made: readonly Made[]) {
  const sounds = made.map(([path, making], number) => madeSound(path, { number, ...making }))
  const instruments = findInstruments(sounds)
  const all = new Map([...sounds, ...instruments].map((one) => [one.id, one]))
  return { sounds: () => sounds, instruments: () => instruments, get: (id: string) => all.get(id) }
}

type Library = ReturnType<typeof libraryOf>

const found = (library: Library, query: SoundQuery): readonly SearchHit[] =>
  searchLibrary(library, { limit: 100, ...query }).hits
/** What is the thing that was asked for, or goes for it. */
const good = (library: Library, query: SoundQuery): string[] =>
  found(library, query).flatMap(({ entry, meets }) => (meets >= 0.5 ? [entry.name] : []))

/** A loop of sixteen beats at 120. */
const loop = (path: string, heard: Making['heard'] = {}): Made => [
  `${path}.wav`,
  {
    seconds: 8,
    heard: { onsetsSec: [0, 0.5, 1, 1.5], loop: { value: true, sure: 0.9 }, ...heard },
  },
]
/** What is struck once. */
const once = (path: string): Made => [
  `${path}.wav`,
  { seconds: 0.4, heard: { loop: { value: false, sure: 0.9 } } },
]

describe('what is not wanted', () => {
  const drums = libraryOf(
    once('Hats/Alder Hat'),
    loop('Loops/Birch Hat Drum Loop 120'),
    once('Kicks/Cedar Kick'),
    loop('Loops/Dogwood Drum Loop 120'),
    loop('Loops/Elm Drum Loop No Hats 120'),
  )

  it.each(['drums, no hats', 'drums without hats', 'drums minus the hats'])(
    'is not told for "%s", and what says that it has none comes first',
    (text) => {
      expect(good(drums, { text })).toEqual([
        'Elm Drum Loop No Hats 120',
        'Cedar Kick',
        'Dogwood Drum Loop 120',
      ])
      // The nearest are still handed over, and what was refused comes last of them.
      expect(
        found(drums, { text })
          .slice(3)
          .map(({ meets }) => meets),
      ).toEqual([0, 0])
    },
  )

  it('is each of several, and what only its label says as well', () => {
    expect(good(drums, { text: 'drums, no hats, no kicks' })).toEqual([
      'Elm Drum Loop No Hats 120',
      'Dogwood Drum Loop 120',
    ])
    const coded = libraryOf(once('Drums/HH_Alder_3'), once('Drums/SD_Birch_3'))
    expect(good(coded, { text: 'drums, no hats' })).toEqual(['SD_Birch_3'])
  })

  it('is one kind of a thing where the word names no more than that', () => {
    const brass = libraryOf(
      loop('Brass/Alder Trumpet Loop 120'),
      loop('Brass/Birch Trombone Loop 120'),
      loop('Brass/Cedar Brass Loop 120'),
    )
    expect(good(brass, { text: 'brass, no trumpet' })).toEqual([
      'Birch Trombone Loop 120',
      'Cedar Brass Loop 120',
    ])
  })

  it('is any of a group where the word is for all of those', () => {
    const loops = libraryOf(
      loop('Loops/Alder Drum Loop 120'),
      loop('Loops/Birch Shaker Loop 120'),
      loop('Loops/Cedar Piano Loop 120'),
      loop('Loops/Dogwood Bass Loop 120'),
    )
    // A loop is all that was asked for, and these two are one.
    const text = 'a loop without drums'
    expect(good(loops, { text })).toEqual(['Cedar Piano Loop 120', 'Dogwood Bass Loop 120'])
    expect(found(loops, { text })[0].meets).toBeGreaterThan(0.9)
  })

  it('is what a name or a folder says of a sound', () => {
    const guitars = libraryOf(
      loop('Guitars/Alder Acoustic Guitar Loop 120'),
      loop('Acoustic Guitars/Birch Guitar Loop 120'),
      loop('Guitars/Cedar Guitar Loop 120'),
    )
    expect(good(guitars, { text: 'guitar loop, not acoustic' })).toEqual(['Cedar Guitar Loop 120'])
  })

  it('is not what only lies in one folder with it', () => {
    const both = libraryOf(once('Hats & Shakers/Alder Hat'), once('Hats & Shakers/Birch Shaker'))
    expect(good(both, { text: 'shaker, no hats' })).toEqual(['Birch Shaker'])
  })

  it('is not what only lies in a folder, or in a pack, that has the word in its title', () => {
    const pack = libraryOf(
      loop('Copper Melodic Future Bass/Drums/Alder Drum Loop 120'),
      loop('Copper Melodic Future Bass/Birch Bass Loop 120'),
      once('Snares & Claps/Cedar Clap'),
      loop('Melodic/Dogwood Flute Loop 120'),
      loop('Winds/Elm Flute Loop 120'),
    )
    expect(good(pack, { text: 'drum loop, no bass' })).toEqual(['Alder Drum Loop 120'])
    expect(good(pack, { text: 'drum loop without melody' })).toEqual(['Alder Drum Loop 120'])
    expect(good(pack, { text: 'clap, no snare' })).toContain('Cedar Clap')
    // What can be one is taken at the word of its folder.
    expect(good(pack, { text: 'flute, no melody' })).toEqual(['Elm Flute Loop 120'])
  })

  it('may be a drum that has a number for a name', () => {
    const kicks = libraryOf(
      once('Kicks/Alder 808 Kick'),
      once('Kicks/Birch Kick'),
      once('Kicks/Cedar Kick No 808'),
    )
    expect(good(kicks, { text: 'a kick, no 808' })).toEqual(['Cedar Kick No 808', 'Birch Kick'])
    expect(good(kicks, { text: '808 kick' })[0]).toBe('Alder 808 Kick')
  })

  it('is nothing to look for, but in what says that it has none', () => {
    // "Less harsh" is no wish for whatever is not called harsh.
    expect(good(drums, { text: 'less harsh' })).toEqual([])
    expect(good(drums, { text: 'less harsh', loop: undefined, limit: 20 })).toEqual([])
    expect(good(drums, { text: 'no kicks, no snares' })).toEqual([])
    expect(good(drums, { text: 'no hats' })).toEqual(['Elm Drum Loop No Hats 120'])
  })

  it('leaves the rest of what a field says', () => {
    expect(good(drums, { text: 'no hats', loop: true })).toEqual([
      'Elm Drum Loop No Hats 120',
      'Dogwood Drum Loop 120',
    ])
    expect(good(drums, { text: 'no hats', within: { path: 'Kicks' } })).toEqual(['Cedar Kick'])
    expect(good(drums, { text: 'no hats', piece: { bpm: 120 } })).toContain('Dogwood Drum Loop 120')
    // And of what the words say beside it.
    expect(good(drums, { text: 'no hats, 120 bpm' })).toContain('Dogwood Drum Loop 120')
  })

  it('is handed back as a word that no name has', () => {
    const plain = libraryOf(loop('Loops/Alder Drum Loop 120'), once('Hats/Birch Hat'))
    const { hits, unused } = searchLibrary(plain, { text: 'drums, no hats' })
    expect(unused).toEqual(['no hats'])
    expect(hits[0].why).toEqual(['beat'])
    const [first] = found(drums, { text: 'drums, no hats' })
    expect(first.why).toEqual(['beat', 'named no hats'])
  })
})

describe('a loop without one of its parts', () => {
  const loops = libraryOf(
    loop('Loops/Alder Top Loop 120'),
    loop('Loops/Birch Drum Fill 120'),
    loop('Loops/Cedar Drum Loop 120'),
    loop('Loops/Dogwood Drum Loop No Kick 120'),
  )
  const first = (text: string): string | undefined => good(loops, { text }).at(0)

  it.each([
    'drum loop, no vocals',
    'drum loop without hats',
    'drum loop, no fill',
    'drum loop, no top loop',
  ])('is the whole of it before one of its parts: "%s"', (text) => {
    expect(first(text)).toBe('Cedar Drum Loop 120')
  })

  it.each([
    'drum loop without kick',
    'no kick drum loop',
    'no-kick drum loop',
    'kickless drum loop',
    'kickfree drum loop',
    'kick-free drum loop',
  ])('is one that says that it has no kick, where that is refused: "%s"', (text) => {
    expect(first(text)).toBe('Dogwood Drum Loop No Kick 120')
  })

  it('is one that says that it has none of a drum that is refused right before the word for all of them', () => {
    const snares = libraryOf(
      loop('Loops/Alder Drum Loop 120'),
      loop('Loops/Birch Drum Loop No Snare 120'),
    )
    expect(good(snares, { text: 'no snare drum loop' })[0]).toBe('Birch Drum Loop No Snare 120')
  })

  it('is still a part of it where that is asked for', () => {
    expect(first('top loop')).toBe('Alder Top Loop 120')
    expect(first('drum fill loop')).toBe('Birch Drum Fill 120')
  })
})

describe('what is called zero', () => {
  const library = libraryOf(once('Drums/Zero Kick 01'), once('Drums/Kick Alder'), once('Zero/Pad'))

  it('is found by its name, where nothing else is asked for', () => {
    expect(good(library, { text: 'zero kick' })[0]).toBe('Zero Kick 01')
    expect(good(library, { text: 'zero' })).toEqual(['Pad', 'Zero Kick 01'])
  })

  it('is meant only where something is called so', () => {
    const without = good(library, { text: 'no pad' })
    expect(without).not.toContain('Pad')
    expect(good(library, { text: 'zero pads' })).toEqual(without)
  })
})
