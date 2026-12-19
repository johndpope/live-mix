// Where a thing has to lie to be found: in a folder that was named to a library, and in one
// that is called so. A sign can be all that tells two folders apart, as the sharp of a note does.

import { describe, expect, it } from 'vitest'
import { SoundLibrary } from '../library'
import { type SoundQuery } from '../search'
import { madeFile } from './made-sounds'

function libraryWith(paths: readonly string[], folder = 'folder'): SoundLibrary {
  const library = new SoundLibrary()
  paths.forEach((path, i) => {
    const found = madeFile(path, { number: i + 1 })
    library.put({ ...found, place: { ...found.place, folder } })
  })
  return library
}

const foundIn = (library: SoundLibrary, query: SoundQuery): string[] =>
  library
    .search({ ...query, limit: Infinity })
    .hits.map(({ entry }) => entry.places[0].path)
    .sort()

const KEYED = ['Keys/C/Low.wav', 'Keys/C#/Low.wav', 'Keys/C-1/Deep.wav', 'Keys/C1/Deep.wav']

describe('two folders that a sign alone tells apart', () => {
  it.each([
    ['C', 'Keys/C/Low.wav'],
    ['c', 'Keys/C/Low.wav'],
    ['C#', 'Keys/C#/Low.wav'],
    ['Keys/C#', 'Keys/C#/Low.wav'],
    ['c#', 'Keys/C#/Low.wav'],
    ['C-1', 'Keys/C-1/Deep.wav'],
    ['C1', 'Keys/C1/Deep.wav'],
  ])('are two, and %s is the one that is written so', (path, lies) => {
    expect(foundIn(libraryWith(KEYED), { within: { path, whole: true } })).toEqual([lies])
    expect(
      foundIn(libraryWith(KEYED), { within: { folder: 'folder', path, whole: true } }),
    ).toEqual([lies])
  })

  it('are one where none of them is written so', () => {
    const library = libraryWith(['Keys/C#/Low.wav', 'Keys/C+/High.wav'])
    expect(foundIn(library, { within: { path: 'C', whole: true } })).toHaveLength(2)
  })

  it('are told apart whatever else is asked for', () => {
    const query = { text: 'high', loop: true, within: { path: 'C#', whole: true } }
    // There is no loop in it, and one in the other is none of it.
    expect(foundIn(libraryWith(KEYED), query)).toEqual([])
  })
})

describe('a folder that is written in another way', () => {
  it.each(['old wood', 'OLD_WOOD', 'Old-Wood', 'Öld Wood!'])('is found by %s', (path) => {
    const library = libraryWith(['Packs/Old Wood/Cello.wav', 'Packs/Night/Violin.wav'])
    expect(foundIn(library, { within: { path, whole: true } })).toEqual([
      'Packs/Old Wood/Cello.wav',
    ])
  })

  it('is one with another that only its capitals and what stands between its words tell apart', () => {
    const library = libraryWith(['Old Wood/Cello.wav', 'old_wood/Viola.wav', 'OldWood/Bass.wav'])
    expect(foundIn(library, { within: { path: 'Old Wood', whole: true } })).toHaveLength(3)
  })
})

describe('a name of signs alone', () => {
  it.each(['...', '#', '!!', '~', '*'])('is not the place of everything: %s', (path) => {
    expect(foundIn(libraryWith(KEYED), { within: { path } })).toEqual([])
    expect(foundIn(libraryWith(KEYED), { within: { path, whole: true } })).toEqual([])
  })

  it('is that of a folder which is called so', () => {
    const library = libraryWith(['Packs/!!!/Kick.wav', 'Packs/Night/Snare.wav'])
    expect(foundIn(library, { within: { path: '!!!', whole: true } })).toEqual([
      'Packs/!!!/Kick.wav',
    ])
  })
})

describe('several folders that were named', () => {
  it('are looked through together', () => {
    const library = new SoundLibrary()
    for (const [i, folder] of ['one', 'two', 'three'].entries()) {
      const found = madeFile(`Pads/Pad ${i}.wav`, { number: i + 1 })
      library.put({ ...found, place: { ...found.place, folder } })
    }
    const within = { folder: ['one', 'three'], path: 'Pads', whole: true }
    expect(foundIn(library, { within })).toEqual(['Pads/Pad 0.wav', 'Pads/Pad 2.wav'])
  })
})
