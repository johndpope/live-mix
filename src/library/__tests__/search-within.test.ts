// Looking only for what a person means: what lies in one of the folders they
// named or in a pack, what has a name that they know, and instruments alone.

import { describe, expect, it } from 'vitest'
import { type LibraryInstrument, type SoundPlace } from '../types'
import { searchLibrary, type SoundQuery } from '../search'
import { findInstruments, madePlace, madeSound } from './made-sounds'

/** A library of one sound for each path, and of the instruments they make. */
function libraryOf(paths: readonly string[], folder?: (path: string) => string) {
  const sounds = paths.map((path, number) => {
    const sound = madeSound(path, { number })
    return folder ? { ...sound, places: [madePlace(path, { folder: folder(path) })] } : sound
  })
  const instruments = findInstruments(sounds)
  const all = new Map([...sounds, ...instruments].map((one) => [one.id, one]))
  return { sounds: () => sounds, instruments: () => instruments, get: (id: string) => all.get(id) }
}

const madeSounds = (...paths: string[]) => paths.map((path, number) => madeSound(path, { number }))

type Library = ReturnType<typeof libraryOf>

const found = (library: Library, query: SoundQuery): string[] =>
  searchLibrary(library, { limit: 100, ...query })
    .hits.map(({ entry }) => entry.name)
    .sort()

const PACKS = [
  'Splice/Dusty Breaks Vol. 2/Drums/Kick One.wav',
  'Splice/Dusty Breaks Vol. 2/Loops/Break Two.wav',
  'Splice/Night_Strings/Cello Three.wav',
  'Mine/Dusty Breaks.wav',
]

describe('an instrument that names make', () => {
  it('lies in the folder that all of its recordings are in, and in none where one of them is as well', () => {
    const sounds = ['C3', 'F3', 'A3'].map((note, number) =>
      madeSound(`Pianos/Upright/Alder Piano ${note}.wav`, { number }),
    )
    const copy = madePlace('Favourites/Alder Piano C3.wav')
    const [first, ...others] = sounds
    const copied = [{ ...first, places: [copy, ...first.places] }, ...others]
    const instruments = findInstruments(sounds)
    const all = new Map([...copied, ...instruments].map((one) => [one.id, one]))
    const library: Library = {
      ...{ sounds: () => copied, instruments: () => instruments },
      get: (id: string) => all.get(id),
    }
    const text = 'piano'
    expect(found(library, { text, within: { path: 'Favourites' } })).toEqual(['Alder Piano C3'])
    expect(found(library, { text, within: { path: 'Upright' } })).toHaveLength(4)
  })
})

describe('a search in one place', () => {
  const library = libraryOf(PACKS)

  it('gives all that lies in a pack, in its folders too, when no word is asked for', () => {
    expect(found(library, { within: { path: 'Dusty Breaks Vol. 2' } })).toEqual([
      'Break Two',
      'Kick One',
    ])
  })

  it('takes a part of its name, in any writing', () => {
    for (const path of ['dusty breaks', 'DUSTY-BREAKS', 'breaks vol 2', 'vol 2', 'dustybreaks']) {
      expect(found(library, { within: { path } }), path).toEqual(['Break Two', 'Kick One'])
    }
    expect(found(library, { within: { path: 'night strings' } })).toEqual(['Cello Three'])
  })

  it('takes its whole name alone where that is asked', () => {
    const whole = (path: string): string[] => found(library, { within: { path, whole: true } })
    expect(whole('Dusty Breaks')).toEqual([])
    expect(whole('dusty-breaks vol 2')).toEqual(['Break Two', 'Kick One'])
    expect(whole('Splice/Dusty Breaks Vol. 2')).toEqual(['Break Two', 'Kick One'])
    expect(whole('Dusty Breaks Vol. 2/Drum')).toEqual([])
    expect(whole('Breaks Vol. 2/Drums')).toEqual([])
    expect(whole('')).toHaveLength(4)
  })

  it('takes one in another script, and one with or without its accents', () => {
    const other = libraryOf(['Café Noir/Kick.wav', '夜の弦/Cello.wav', 'Cafe\u0301 Two/Hat.wav'])
    expect(found(other, { within: { path: 'cafe noir' } })).toEqual(['Kick'])
    expect(found(other, { within: { path: 'café' } })).toEqual(['Hat', 'Kick'])
    expect(found(other, { within: { path: '夜の弦' } })).toEqual(['Cello'])
  })

  it('takes several folders, one in the other', () => {
    expect(found(library, { within: { path: 'Vol. 2/Loops' } })).toEqual(['Break Two'])
    expect(found(library, { within: { path: 'Splice\\Dusty Breaks Vol. 2\\Drums' } })).toEqual([
      'Kick One',
    ])
    // "Drums" is in the pack, and not the pack in it.
    expect(found(library, { within: { path: 'Drums/Dusty' } })).toEqual([])
    expect(found(library, { within: { path: 'Splice/Drums' } })).toEqual([])
  })

  it('goes by the folders and not by the name of a file', () => {
    expect(found(library, { within: { path: 'Mine' } })).toEqual(['Dusty Breaks'])
    expect(found(library, { within: { path: 'Cello' } })).toEqual([])
    expect(found(library, { within: { path: 'Mine/Dusty' } })).toEqual([])
  })

  it('is asked together with the words', () => {
    const [first] = searchLibrary(library, {
      text: 'kick',
      within: { path: 'Dusty Breaks' },
    }).hits
    expect(first.entry.name).toBe('Kick One')
    expect(found(library, { text: 'cello', within: { path: 'Dusty Breaks' } })).not.toContain(
      'Cello Three',
    )
  })
})

describe('a search in a folder that was named', () => {
  it('goes by its id, with a path in it when there is one', () => {
    const library = libraryOf(PACKS, (path) => (path.startsWith('Mine') ? 'own' : 'packs'))
    expect(found(library, { within: { folder: 'own' } })).toEqual(['Dusty Breaks'])
    expect(found(library, { within: { folder: 'packs' } })).toHaveLength(3)
    expect(found(library, { within: { folder: 'packs', path: 'night' } })).toEqual(['Cello Three'])
    expect(found(library, { within: { folder: 'own', path: 'night' } })).toEqual([])
    expect(found(library, { within: { folder: 'elsewhere' } })).toEqual([])
  })

  it('finds a sound by each of its places, and only where one of them is both', () => {
    const library = libraryOf(['Kick.wav'])
    const places: SoundPlace[] = [
      madePlace('Old/Kick.wav', { folder: 'own' }),
      madePlace('Packs/Kick.wav', { folder: 'packs' }),
    ]
    const twice = { ...library, sounds: () => library.sounds().map((one) => ({ ...one, places })) }
    expect(found(twice, { within: { folder: 'own' } })).toEqual(['Kick'])
    expect(found(twice, { within: { path: 'packs' } })).toEqual(['Kick'])
    expect(found(twice, { within: { folder: 'own', path: 'packs' } })).toEqual([])
  })
})

describe('a search by a name', () => {
  const library = libraryOf([
    'Pack One/Dusty Kick 01.wav',
    'Pack Two/dusty_kick_01.wav',
    'Pack One/Dusty Kick 011.wav',
    'Pack One/Café.wav',
  ])

  it('gives all that is called so, however it is written, and nothing that is only like it', () => {
    for (const named of ['Dusty Kick 01', 'dusty-kick-01', ' DUSTY  KICK 01 ']) {
      expect(found(library, { named }), named).toHaveLength(2)
    }
    expect(found(library, { named: 'cafe' })).toEqual(['Café'])
    expect(found(library, { named: 'Dusty Kick' })).toEqual([])
    expect(found(library, { named: 'Dusty Kick 01', within: { path: 'two' } })).toHaveLength(1)
  })

  it('gives what has a file of that name as well, whatever it is called itself', () => {
    const [kick, other] = madeSounds('Pack One/BD 12.wav', 'Pack One/Round Felt Kick.wav')
    const copy = madePlace('Pack Two/Big Round Kick.wav')
    const gone = madePlace('Old/Far Round Kick.wav', { away: true })
    const twice = { ...kick, places: [...kick.places, copy, gone] }
    const own = { ...library, sounds: () => [other, twice], instruments: () => [] }
    expect(found(own, { named: 'big_round_kick' })).toEqual(['BD 12'])
    expect(found(own, { named: 'BD-12' })).toEqual(['BD 12'])
    expect(found(own, { named: 'Far Round Kick' })).toEqual([])
    expect(found(own, { named: 'Big Round' })).toEqual([])
    // So it is where the words of a search are all of that name.
    const { hits } = searchLibrary(own, { text: 'Big Round Kick' })
    expect(hits.find(({ entry }) => entry.name === 'BD 12')?.meets).toBe(1)
  })
})

describe('an instrument', () => {
  const notes = ['C2', 'C3', 'C4', 'C5', 'C6'].map((note) => `Packs/Old Cello/Cello ${note}.wav`)

  it('that names alone make lies where its recordings do', () => {
    const library = libraryOf([...notes, 'Packs/Drums/Kick.wav'])
    const [instrument] = library.instruments()
    expect(instrument.places).toEqual([])
    expect(found(library, { within: { path: 'old cello' } })).toContain(instrument.name)
    expect(found(library, { within: { path: 'drums' } })).toEqual(['Kick'])
  })

  it('is asked for alone, or left out', () => {
    const library = libraryOf([...notes, 'Packs/Drums/Kick.wav'])
    const [instrument] = library.instruments()
    expect(found(library, { type: 'instrument' })).toEqual([instrument.name])
    expect(found(library, { type: 'sound' })).toHaveLength(6)
  })

  it('that a file makes lies where its file does', () => {
    const library = libraryOf(notes)
    const written: LibraryInstrument = {
      ...library.instruments()[0],
      places: [madePlace('Presets/Cello.sfz')],
    }
    const held = { ...library, instruments: () => [written] }
    expect(found(held, { within: { path: 'presets' } })).toEqual([written.name])
    expect(found(held, { within: { path: 'old cello' } })).not.toContain(written.name)
  })
})
