// Instruments that files named by note make, while something in their folder
// changes. The id of one is worked out from its recordings, so it has another
// afterwards. A piece was made with the old one, and somebody gave it a name.

import { describe, expect, it } from 'vitest'

import { Heirs } from '../heirs'
import { SoundLibrary } from '../library'
import { type Correction, type LibraryInstrument } from '../types'
import { madeFile } from './made-sounds'

/** The files of a folder that are called so, one for each note, with the numbers of their ids from `first` on. */
const notes = (called: string, first: number, ...all: readonly string[]) =>
  all.map((note, i) => madeFile(`${called} ${note}.wav`, { number: first + i, seconds: 2 }))

const BOWLS = notes('Bowls/Tin Bowl', 0, 'C3', 'G3', 'D4')
const [LOW, MIDDLE] = BOWLS
/** What comes into the same folder later. */
const [E3, B3] = notes('Bowls/Tin Bowl', 10, 'E3', 'B3')

type File = (typeof BOWLS)[number]

function libraryWith(files: readonly File[]): SoundLibrary {
  const library = new SoundLibrary()
  for (const file of files) library.put(file)
  return library
}

/** The same library in another program, by what is kept of it. */
const again = (library: SoundLibrary): SoundLibrary =>
  SoundLibrary.from(
    JSON.parse(JSON.stringify(library.index())),
    JSON.parse(JSON.stringify(library.corrections())),
  )

function called(library: SoundLibrary, name: string): LibraryInstrument {
  const found = library.instruments().find((each) => each.name === name)
  if (!found) throw new Error(`there is no instrument called ${name}`)
  return found
}

const BY_PERSON: Correction = { by: 'person', name: 'Evening bowls', tag: ['warm'] }

describe('an instrument that files named by note make', () => {
  it('is found by its old id once one more file lies in its folder, with what was said of it', () => {
    const library = libraryWith(BOWLS)
    const old = called(library, 'Tin Bowl')
    library.correct(old.id, BY_PERSON)
    library.put(E3)
    const now = library.get(old.id)
    expect(now).toMatchObject({ type: 'instrument', name: 'Evening bowls' })
    expect(now?.tags).toContain('warm')
    expect(now?.id).not.toBe(old.id)
    expect(library.instruments()).toEqual([now])
    // The new id is the one that a library has which never knew the old one.
    expect(now?.id).toBe(called(libraryWith([...BOWLS, E3]), 'Tin Bowl').id)
  })

  it('is found by it over several changes, and in another program that opens the library later', () => {
    const library = libraryWith(BOWLS)
    const ids = [called(library, 'Tin Bowl').id]
    library.correct(ids[0], BY_PERSON)
    let later = again(library)
    for (const file of [E3, B3]) {
      later.put(file)
      later = again(later)
      ids.push(called(later, 'Evening bowls').id)
    }
    expect(new Set(ids).size).toBe(3)
    for (const id of ids) expect(later.get(id)?.id).toBe(ids[2])
    // A file that is written over by another recording is one more change.
    later.put(madeFile('Bowls/Tin Bowl G3.wav', { number: 30, seconds: 2 }))
    expect(later.get(ids[0])).toMatchObject({ name: 'Evening bowls' })
    expect(ids).not.toContain(later.get(ids[0])?.id)
  })

  it('is found by it where another note is said of one of its recordings', () => {
    const library = again(libraryWith([...BOWLS, E3]))
    const { id } = called(library, 'Tin Bowl')
    library.correct(id, BY_PERSON)
    library.correct(E3.id, { by: 'model', note: 53 })
    const now = library.get(id)
    expect(now).toMatchObject({ name: 'Evening bowls' })
    expect(now?.id).not.toBe(id)
    // As it was before, it goes by its first id again, and the other leads there.
    library.correct(E3.id, { by: 'model', note: 52 })
    expect(library.get(id)?.id).toBe(id)
    expect(library.get(now?.id ?? '')?.id).toBe(id)
  })

  it('is found by it once its notes are right again, where a wrong one had left no instrument', () => {
    const library = libraryWith(BOWLS)
    const { id } = called(library, 'Tin Bowl')
    // With the G of another file there are two notes, and two make no instrument.
    library.correct(LOW.id, { by: 'model', note: 55 })
    expect(library.instruments()).toEqual([])
    expect(library.get(id)).toBeUndefined()
    library.correct(LOW.id, { by: 'model', note: 50 })
    expect(library.get(id)).toMatchObject({ type: 'instrument', name: 'Tin Bowl' })
  })

  it('is found by it beside another that is called the same, by the recordings that it still has', () => {
    // Those that are counted are a set of their own, which is called by the rest of their names.
    const counted = ['C4', 'E4', 'A4', 'C5'].flatMap((note, i) =>
      notes(`Bowls/0${i + 1} Tin Bowl`, 70 + i, note),
    )
    const library = libraryWith([...BOWLS, ...counted.slice(0, 3)])
    const recordingsOf = (id = ''): string[] => {
      const found = library.get(id)
      return found?.type === 'instrument' ? found.zones.map(({ sound }) => sound) : []
    }
    const old = library.instruments().map(({ id, name }) => ({ id, name, had: recordingsOf(id) }))
    expect(old.map(({ name }) => name)).toEqual(['Tin Bowl', 'Tin Bowl'])
    // Both have one more before anybody asks.
    for (const file of [E3, counted[3]]) library.put(file)
    for (const { id, had } of old) {
      expect(library.get(id)?.id).not.toBe(id)
      expect(recordingsOf(id)).toEqual(expect.arrayContaining(had))
      expect(recordingsOf(id)).toHaveLength(had.length + 1)
    }
  })

  it('does not come back with a recording that is lost, where its folder was moved into another', () => {
    const library = libraryWith([...BOWLS, E3])
    const { id } = called(library, 'Tin Bowl')
    const pathsOf = (files: readonly File[]): string[] => files.map(({ place }) => place.path)
    // One of its files is deleted, and later all that is left is moved.
    library.looked('packs', pathsOf(BOWLS))
    const left = called(library, 'Tin Bowl').id
    expect(left).not.toBe(id)
    const moved = BOWLS.map(({ place, ...file }) => ({
      ...file,
      place: { ...place, path: `Attic/${place.path}` },
    }))
    for (const file of moved) library.put(file)
    library.looked('packs', pathsOf(moved))
    for (const each of [library, again(library)]) {
      expect(each.instruments().map((one) => one.id)).toEqual([left])
      expect(each.get(id)?.id).toBe(left)
    }
    // Its own folder with all four in it is another matter.
    library.looked('packs', pathsOf([...moved, ...BOWLS, E3]))
    expect(library.get(id)?.id).toBe(id)
  })

  it('is the last of several that took its place and are there', () => {
    const heirs = new Heirs()
    for (const by of ['second', 'third']) heirs.follow({ id: 'first', by })
    expect(heirs.heirOf('first', () => true)).toBe('third')
    expect(heirs.heirOf('first', (id) => id === 'second')).toBe('second')
    // The one that was followed again last is the last of them.
    heirs.follow({ id: 'first', by: 'second' })
    expect(heirs.heirOf('first', () => true)).toBe('second')
  })

  it('can be told of by who changed it, for a program that knows only what was said', () => {
    const library = libraryWith(BOWLS)
    const { id } = called(library, 'Tin Bowl')
    // The index is written after a scan alone, and what was said at once.
    const index: unknown = JSON.parse(JSON.stringify(library.index()))
    library.correct(id, BY_PERSON)
    library.correct(MIDDLE.id, { by: 'model', note: 57 })
    const now = library.get(id)
    library.correct(now?.id ?? '', { by: 'model', was: [id] })
    const later = SoundLibrary.from(index, JSON.parse(JSON.stringify(library.corrections())))
    expect(later.get(id)).toEqual(now)
    expect(later.leftOut).toBe(0)
  })

  it('keeps what is said of it later before what was said of the one it was', () => {
    const library = libraryWith(BOWLS)
    const { id } = called(library, 'Tin Bowl')
    library.correct(id, BY_PERSON)
    library.correct(id, { by: 'person', rejected: 'it hums' })
    library.put(E3)
    const now = library.get(id)
    expect(now?.rejected).toMatchObject({ value: 'it hums', from: 'person' })
    expect(library.rejected()).toEqual([now])
    library.correct(now?.id ?? '', { by: 'person', name: 'Bowls', rejected: null })
    expect(library.get(id)).toMatchObject({ name: 'Bowls', tags: now?.tags })
    expect(now?.tags).toContain('warm')
    expect(library.get(id)).not.toHaveProperty('rejected')
    expect(library.rejected()).toEqual([])
  })
})

describe('what is not followed', () => {
  it('is another instrument of the same folder', () => {
    const cups = notes('Bowls/Clay Cup', 20, 'C3', 'C4', 'C5')
    const library = libraryWith([...BOWLS, ...cups])
    const [bowl, cup] = ['Tin Bowl', 'Clay Cup'].map((name) => called(library, name).id)
    library.correct(cup, { by: 'person', name: 'Cups' })
    // One of the two has one more recording, and the other loses all that it had.
    library.put(E3)
    expect(library.get(cup)?.id).toBe(cup)
    expect(library.get(bowl)).toMatchObject({ name: 'Tin Bowl' })
    for (const { id } of cups) library.forget(id)
    // What comes in the same moment is called something else.
    for (const file of notes('Bowls/Stone Jug', 50, 'C3', 'C4', 'C5')) library.put(file)
    expect(library.instruments().map(({ name }) => name)).toEqual(['Stone Jug', 'Tin Bowl'])
    expect(library.get(cup)).toBeUndefined()
  })

  it('is one of another folder that is called the same', () => {
    const others = notes('Attic/Tin Bowl', 40, 'C3', 'C4', 'C5')
    const library = libraryWith([...BOWLS, ...others])
    const ids = library.instruments().map(({ id }) => id)
    library.put(E3)
    const now = ids.map((id) => library.get(id)?.id)
    expect(new Set(now).size).toBe(2)
    const [bowl, ...more] = now.filter((id) => !ids.includes(id ?? ''))
    expect(more).toEqual([])
    // One that goes from its folder and one that comes into a third are two.
    for (const { id } of [...BOWLS, E3]) library.forget(id)
    for (const file of notes('Cellar/Tin Bowl', 60, 'C3', 'C4', 'C5')) library.put(file)
    expect(library.instruments()).toHaveLength(2)
    expect(library.get(bowl ?? '')).toBeUndefined()
  })

  it('is anything while nothing has changed, or while the disk of the folder is away', () => {
    const library = again(libraryWith(BOWLS))
    const { id } = called(library, 'Tin Bowl')
    expect(library.index()).not.toHaveProperty('followed')
    library.gone('packs')
    expect(library.get(id)?.id).toBe(id)
    library.looked(
      'packs',
      BOWLS.map(({ place }) => place.path),
    )
    expect(library.get(id)?.id).toBe(id)
    // Read again as it is, all of it is what it was.
    for (const file of BOWLS) library.put(file)
    expect(library.get(id)?.id).toBe(id)
    expect(again(library).index()).toEqual(library.index())
    expect(library.index()).not.toHaveProperty('followed')
    // With one of its files gone it is another, until that is back.
    library.looked(
      'packs',
      [LOW, MIDDLE].map(({ place }) => place.path),
    )
    expect(library.get(id)).toBeUndefined()
    library.looked(
      'packs',
      BOWLS.map(({ place }) => place.path),
    )
    expect(library.get(id)?.id).toBe(id)
  })

  it('is what a damaged index says', () => {
    const library = libraryWith(BOWLS)
    const { id } = called(library, 'Tin Bowl')
    const strange = { ...library.index(), followed: [{ id: 'nothing', by: id }, 7] }
    const read = SoundLibrary.from(JSON.parse(JSON.stringify(strange)), undefined)
    expect(read.leftOut).toBe(2)
    expect(read.get(id)?.id).toBe(id)
    expect(read.index()).not.toHaveProperty('followed')
  })
})
