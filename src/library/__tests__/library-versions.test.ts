// Instruments that were made here, in a library: each version is an entry of its
// own for as long as its file is there, and the name leads to the newest.

import { describe, expect, it } from 'vitest'

import { SoundLibrary } from '../library'
import { type Correction, type LibraryInstrument } from '../types'
import { madeFile, madeId, madePlace } from './made-sounds'

const PLUCKS = ['C3', 'E3', 'G3'].map((note, number) =>
  madeFile(`Strings/Pluck ${note}.wav`, { number, seconds: 2 }),
)

/** A version of an instrument that plays all of these sounds. */
function version(number: number, name = 'evening guitar'): LibraryInstrument {
  return {
    ...{ type: 'instrument', id: madeId(100 + number + 10 * name.length), name },
    family: { value: 'guitar', from: 'name', sure: 0.9 },
    made: 'sfz',
    zones: PLUCKS.map(({ id }, i) => ({
      ...{ sound: id, rootNote: 48 + 4 * i, lowNote: 46 + 4 * i, highNote: 49 + 4 * i },
    })),
    own: { version: number },
    ...{ lowNote: 46, highNote: 57, tags: [], notes: [], places: [] },
  }
}

const placeOf = (called: string) => madePlace(`${called}.sfz`, { folder: 'own' })

function libraryWith(...numbers: readonly number[]): SoundLibrary {
  const library = new SoundLibrary()
  for (const pluck of PLUCKS) library.put(pluck)
  for (const number of numbers) {
    library.putInstrument(version(number), placeOf(`evening guitar@${number}`))
  }
  return library
}

const listed = (library: SoundLibrary) =>
  library.instruments().map(({ name, own }) => [name, own?.version])

describe('a stretch of a recording', () => {
  it('is a sound of its own as it is, faded and turned over, each at its own place', () => {
    const library = new SoundLibrary()
    const stretch = { from: 100, to: 9000 }
    const places = [stretch, { ...stretch, fade: 800 }, { ...stretch, turned: 300 }].map((one) =>
      madePlace('Takes/evening.wav', { stretch: one }),
    )
    places.forEach((place, number) => {
      library.put({ ...madeFile('Takes/evening.wav', { number }), place })
    })
    expect(places.map((place) => library.known(place))).toEqual([0, 1, 2].map(madeId))
  })
})

describe('the versions of an instrument', () => {
  it('are one instrument in the list, which is the newest', () => {
    // Whatever order their files were read in.
    const library = libraryWith(2, 10, 9)
    expect(listed(library)).toContainEqual(['evening guitar', 10])
    const { hits } = library.search({ text: 'evening guitar', named: 'evening guitar' })
    expect(hits.map(({ entry }) => entry.id)).toEqual([version(10).id])
    expect(library.counts().instruments).toBe(2)
  })

  it('are each found by their ids, and are called by their numbers then', () => {
    const library = libraryWith(1, 2)
    expect(library.get(version(1).id)?.name).toBe('evening guitar@1')
    expect(library.get(version(2).id)?.name).toBe('evening guitar')
  })

  it('leave the name to the one before them when they go', () => {
    const library = libraryWith(1, 2)
    library.forget(version(2).id)
    expect(library.get(version(1).id)?.name).toBe('evening guitar')
  })

  it('are what somebody said of the ones before them, but for why one is not to be used', () => {
    const library = libraryWith(1, 2)
    const say = (number: number, said: Omit<Correction, 'by'>) =>
      library.correct(version(number).id, { by: 'person', ...said })
    const names = () => [1, 2, 3].flatMap((number) => library.get(version(number).id)?.name ?? [])
    say(1, { name: 'attic strings', tag: ['mine'], rejected: 'too loud' })
    library.putInstrument(version(3), placeOf('evening guitar@3'))
    expect(names()).toEqual(['attic strings@1', 'attic strings@2', 'attic strings'])
    const newest = library.get(version(3).id)
    expect(newest?.tags).toContain('mine')
    expect(newest?.rejected).toBeUndefined()
    expect(library.get(version(1).id)?.rejected?.value).toBe('too loud')
    const { hits } = library.search({ text: 'attic strings', named: 'attic strings' })
    expect(hits.map(({ entry }) => entry.id)).toEqual([version(3).id])
    // What is said of a later one counts from there on.
    say(2, { name: 'low strings', untag: ['mine'] })
    expect(names()).toEqual(['attic strings@1', 'low strings@2', 'low strings'])
    expect(library.get(version(3).id)?.tags).not.toContain('mine')
  })

  it('are of one name however that is written, and of no other', () => {
    const library = libraryWith(1)
    library.putInstrument(version(2, 'Evening  Guitar'), placeOf('Evening  Guitar@2'))
    library.putInstrument(version(1, 'evening guitars'), placeOf('evening guitars@1'))
    expect(listed(library)).toEqual([
      ['Evening  Guitar', 2],
      ['evening guitars', 1],
      ['Pluck', undefined],
    ])
  })

  it('take nothing from the list that their recordings make by their names', () => {
    const library = libraryWith()
    const before = listed(library)
    expect(before).toEqual([['Pluck', undefined]])
    expect(listed(libraryWith(1))).toEqual([['evening guitar', 1], ...before])
  })
})
