import { describe, expect, it, vi } from 'vitest'
import { SoundLibrary, UNREADABLE, type FoundSound } from '../library'
import { readInstrumentFile } from '../instrument-file'
import { instrumentsIn } from '../sets'
import { type Correction, type LibrarySound } from '../types'
import { madeFile, madeId, madePlace, madeSound, manyFiles, type Making } from './made-sounds'

vi.mock('../sets', { spy: true })

/** A library with these files read into it, each another sound. */
function libraryOf(...paths: string[]): SoundLibrary {
  const library = new SoundLibrary()
  paths.forEach((path, number) => {
    library.put(madeFile(path, { number }))
  })
  return library
}

const sound = (library: SoundLibrary, number: number): LibrarySound => {
  const entry = library.get(madeId(number))
  if (entry?.type !== 'sound') throw new Error(`no sound ${number}`)
  return entry
}

const paths = (one: LibrarySound): string[] =>
  one.places.map(({ path, away }) => (away ? `${path} (away)` : path))

/** Everything a library answers with, to hold two of them against each other. */
const whole = (library: SoundLibrary) => ({
  sounds: library.sounds(),
  instruments: library.instruments(),
  counts: library.counts(),
  unread: library.unread(),
  corrections: library.corrections(),
})

const throughJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

const reopened = (library: SoundLibrary): SoundLibrary =>
  SoundLibrary.from(throughJson(library.index()), throughJson(library.corrections()))

describe('a file that was read', () => {
  it('is known by its place until it changes there', () => {
    const library = libraryOf('Kicks/Kick 01.wav')
    const place = madePlace('Kicks/Kick 01.wav')
    expect(library.known(place)).toBe(madeId(0))
    expect(library.known({ ...place, size: place.size + 1 })).toBeUndefined()
    expect(library.known({ ...place, changedMs: place.changedMs + 1 })).toBeUndefined()
    expect(library.known({ ...place, folder: 'other' })).toBeUndefined()
    expect(library.known(madePlace('Kicks/Kick 02.wav'))).toBeUndefined()
  })

  it('is one sound with two places when there are two copies of it', () => {
    const library = new SoundLibrary()
    library.put(madeFile('Kicks/Kick 01.wav', { number: 1, facts: { tempo: 92 } }))
    library.put(madeFile('Best of/K1.wav', { number: 1 }))
    expect(library.sounds()).toHaveLength(1)
    expect(paths(sound(library, 1))).toEqual(['Kicks/Kick 01.wav', 'Best of/K1.wav'])
    // Each of them can say something the other does not.
    expect(sound(library, 1).family.value).toBe('kick')
    expect(sound(library, 1).tags).toContain('best')
    expect(library.known(madePlace('Best of/K1.wav'))).toBe(madeId(1))
    expect(library.known(madePlace('Kicks/Kick 01.wav'))).toBe(madeId(1))
  })

  it('leaves its old sound when the file at its place is another', () => {
    const library = libraryOf('Kick.wav', 'Snare.wav')
    const changed = madePlace('Kick.wav', { size: 2222 })
    library.put({ ...madeFile('Kick.wav', { number: 7 }), place: changed })
    expect(library.sounds()).toHaveLength(3)
    expect(paths(sound(library, 0))).toEqual(['Kick.wav (away)'])
    expect(paths(sound(library, 7))).toEqual(['Kick.wav'])
    expect(library.known(changed)).toBe(madeId(7))
    // Once more, and now it is a copy of the snare.
    const again = madePlace('Kick.wav', { size: 3333 })
    library.put({ ...madeFile('Kick.wav', { number: 1 }), place: again })
    expect(paths(sound(library, 1))).toEqual(['Snare.wav', 'Kick.wav'])
    // The first one turns up somewhere else, and has no need of where it was.
    library.put(madeFile('Found.wav', { number: 0 }))
    expect(paths(sound(library, 0))).toEqual(['Found.wav'])
  })

  it('is believed for what any copy of it says, and for what it says itself when it is alone', () => {
    const library = new SoundLibrary()
    const making = (facts: Making['facts']): Making => ({ seconds: 8, facts })
    const tempo = () => sound(library, 0).tempo
    library.put(madeFile('a.wav', making({ tempo: 120, oneShot: false })))
    library.put(madeFile('b.wav', making({ texts: ['Snare'] })))
    expect(tempo()).toMatchObject({ value: 120, from: 'file' })
    expect(sound(library, 0).family.value).toBe('snare')
    // Where two of them disagree it is the one that was read last.
    library.put({
      ...madeFile('b.wav', making({ tempo: 60 })),
      place: madePlace('b.wav', { size: 5 }),
    })
    expect(tempo()?.value).toBe(60)
    // Written again with no tempo in it, where no copy says one.
    const alone = new SoundLibrary()
    alone.put(madeFile('a.wav', making({ tempo: 120, oneShot: false })))
    const again = { ...madeFile('a.wav', making({})), place: madePlace('a.wav', { size: 5 }) }
    alone.put(again)
    expect(sound(alone, 0).tempo).toBeNull()
  })

  it('keeps the name it was given, cut like any other, when a copy comes with none', () => {
    const library = new SoundLibrary()
    library.put({ ...madeFile('export 7.wav'), name: `Dusty snare\n${'x'.repeat(500)}` })
    library.put(madeFile('export 8.wav'))
    const { name, family } = sound(library, 0)
    expect(name).toBe(`Dusty snare ${'x'.repeat(108)}`)
    expect(family).toMatchObject({ value: 'snare', from: 'name' })
  })

  it('is kept with the reason when it could not be read, until it changes', () => {
    const library = libraryOf('Kick.wav')
    const place = madePlace('Broken.wav')
    library.unreadable(place, 'The file ends in the middle of its header.')
    expect(library.known(place)).toBe(UNREADABLE)
    expect(library.known({ ...place, size: 1 })).toBeUndefined()
    expect(library.counts()).toMatchObject({ sounds: 1, unreadable: 1 })
    expect(library.unread()).toEqual([
      { place, reason: 'The file ends in the middle of its header.' },
    ])
    library.put({ ...madeFile('Broken.wav', { number: 5 }), place: { ...place, size: 1 } })
    expect(library.counts()).toMatchObject({ sounds: 2, unreadable: 0 })
    // And the other way: what lay there is away, and is not taken for what cannot be read.
    library.unreadable({ ...place, size: 2 }, 'It was cut short.')
    expect(library.counts()).toMatchObject({ sounds: 2, away: 1, unreadable: 1 })
    expect(paths(sound(library, 5))).toEqual(['Broken.wav (away)'])
    // A reason can quote the file it is about.
    library.unreadable({ ...place, size: 3 }, `It is called "\u202e${'x'.repeat(5000)}".`)
    const [{ reason }] = library.unread()
    expect(reason.length).toBeLessThanOrEqual(300)
    expect(reason).toMatch(/^It is called " ?x+$/)
  })
})

describe('a folder that was walked', () => {
  it('marks what was not seen as away, and as here again when it is seen', () => {
    const library = libraryOf('Kick.wav', 'Snare.wav', 'Hat.wav')
    library.put(madeFile('Copies/Hat.wav', { number: 2 }))
    library.unreadable(madePlace('Broken.wav'), 'It is no sound.')
    library.looked('packs', ['Kick.wav', 'Copies/Hat.wav', 'new.wav'])
    expect(library.sounds()).toHaveLength(3)
    expect(paths(sound(library, 0))).toEqual(['Kick.wav'])
    expect(paths(sound(library, 1))).toEqual(['Snare.wav (away)'])
    expect(paths(sound(library, 2))).toEqual(['Copies/Hat.wav', 'Hat.wav (away)'])
    expect(library.counts()).toMatchObject({ away: 1, unreadable: 0 })
    library.looked('packs', ['Kick.wav', 'Snare.wav', 'Hat.wav', 'Copies/Hat.wav'])
    expect(library.counts().away).toBe(0)
    expect(paths(sound(library, 1))).toEqual(['Snare.wav'])
    // Most walks find all as it was, and then nothing is judged again.
    const before = library.sounds()
    library.looked('packs', ['Kick.wav', 'Snare.wav', 'Hat.wav', 'Copies/Hat.wav'])
    expect(library.sounds()).toBe(before)
  })

  it('calls a sound what it is called where it is, and where it was when it is nowhere', () => {
    const library = new SoundLibrary()
    library.put(madeFile('Dusty/Snare Alder.wav'))
    library.put(madeFile('Warm/Snare Birch.wav'))
    expect(sound(library, 0)).toMatchObject({
      name: 'Snare Alder',
      tags: ['alder', 'dusty', 'birch', 'warm'],
    })
    library.looked('packs', ['Warm/Snare Birch.wav'])
    expect(sound(library, 0)).toMatchObject({ name: 'Snare Birch', tags: ['birch', 'warm'] })
    library.gone('packs')
    expect(sound(library, 0)).toMatchObject({ name: 'Snare Alder', family: { value: 'snare' } })
  })

  it('keeps the sounds of a folder that is gone, and gets them back', () => {
    const library = libraryOf('Kick.wav', 'Snare.wav')
    library.put({
      ...madeFile('Hat.wav', { number: 3 }),
      place: madePlace('Hat.wav', { folder: 'disk' }),
    })
    library.unreadable(madePlace('Broken.wav'), 'It is no sound.')
    const before = whole(library)
    library.gone('packs')
    expect(library.sounds()).toHaveLength(3)
    expect(library.counts()).toMatchObject({ away: 2, unreadable: 0 })
    expect(paths(sound(library, 3))).toEqual(['Hat.wav'])
    // Nothing has to be read again: the places are known as they were.
    expect(library.known(madePlace('Kick.wav'))).toBe(madeId(0))
    expect(library.known(madePlace('Broken.wav'))).toBe(UNREADABLE)
    library.looked('packs', ['Kick.wav', 'Snare.wav', 'Broken.wav'])
    expect(whole(library)).toEqual(before)
  })

  it('forgets a folder, or one sound, and keeps the rest', () => {
    const library = libraryOf('Kick.wav', 'Snare.wav', 'Hat.wav')
    const disk = (path: string, number: number): FoundSound => ({
      ...madeFile(path, { number }),
      place: madePlace(path, { folder: 'disk' }),
    })
    library.put(disk('Kick again.wav', 0))
    library.put(disk('Tom.wav', 9))
    library.forget(madeId(1))
    expect(library.get(madeId(1))).toBeUndefined()
    expect(library.known(madePlace('Snare.wav'))).toBeUndefined()
    library.forget('packs')
    expect(library.sounds().map(({ id }) => id)).toEqual([madeId(0), madeId(9)])
    expect(paths(sound(library, 0))).toEqual(['Kick again.wav'])
    expect(library.known(madePlace('Kick.wav'))).toBeUndefined()
  })

  it('forgets with a folder what lay there before another file did', () => {
    const library = libraryOf('Kick.wav')
    const disk = madePlace('Hat.wav', { folder: 'disk' })
    library.put({ ...madeFile('Hat.wav', { number: 3 }), place: disk })
    for (const place of [madePlace('Kick.wav'), disk]) {
      library.unreadable({ ...place, size: 5 }, 'It was cut short.')
    }
    expect(library.sounds()).toHaveLength(2)
    library.forget('packs')
    expect(library.sounds().map(({ id }) => id)).toEqual([madeId(3)])
    library.forget('disk')
    expect(library.sounds()).toEqual([])
    expect(library.counts()).toMatchObject({ sounds: 0, unreadable: 0 })
    expect(library.index()).toEqual(new SoundLibrary().index())
  })
})

describe('what was said of a sound', () => {
  it('outlives a move and a second scan', () => {
    const library = new SoundLibrary()
    const making: Making = { number: 4, facts: { texts: ['Snare'] } }
    library.put(madeFile('Snares/Snare 12.wav', making))
    expect(sound(library, 4).family).toMatchObject({ value: 'snare' })
    library.correct(madeId(4), { by: 'person', family: 'clap' })
    expect(sound(library, 4).family).toMatchObject({ value: 'clap', from: 'person', sure: 1 })

    // The file was moved, and the folder is walked and read again after the app was closed.
    const later = reopened(library)
    expect(later.known(madePlace('Mine/Best/Snare 12.wav'))).toBeUndefined()
    later.put(madeFile('Mine/Best/Snare 12.wav', making))
    later.looked('packs', ['Mine/Best/Snare 12.wav'])
    expect(later.sounds()).toHaveLength(1)
    const [moved] = later.sounds()
    expect(moved.id).toBe(madeId(4))
    expect(moved.places[0]).toEqual(madePlace('Mine/Best/Snare 12.wav'))
    expect(moved.places.filter(({ away }) => !away)).toHaveLength(1)
    expect(moved.family).toMatchObject({ value: 'clap', from: 'person', sure: 1 })
    expect(moved.family.also?.value).toBe('snare')
  })

  it('outlives a better ear and a folder that was forgotten', () => {
    const library = libraryOf('Snare 12.wav')
    library.correct(madeId(0), { by: 'person', family: 'clap' })
    const { heard, ...file } = madeFile('Snare 12.wav')
    const better = { ...heard, version: 2, family: { value: 'snare' as const, sure: 0.99 } }
    library.put({ ...file, heard: better })
    expect(sound(library, 0)).toMatchObject({ heard: { version: 2 }, family: { value: 'clap' } })
    library.forget('packs')
    library.put({ ...file, heard })
    expect(sound(library, 0).family.value).toBe('clap')
  })

  it('is kept for a sound that is not there yet', () => {
    const library = new SoundLibrary()
    library.correct(madeId(0), { by: 'model', tempo: 93, loop: true })
    expect(library.sounds()).toEqual([])
    const later = reopened(library)
    later.put(madeFile('thing.wav'))
    expect(sound(later, 0).tempo).toMatchObject({ value: 93, from: 'model' })
  })

  it('adds to what was said before', () => {
    const library = libraryOf('Snare old.wav')
    library.correct(madeId(0), { by: 'person', family: 'clap', tag: ['mine', 'dry'] })
    library.correct(madeId(0), { by: 'person', note: 50, untag: ['dry', 'old'], family: undefined })
    library.correct(madeId(0), { by: 'person', tag: ['Old ', ' '] })
    library.correct(madeId(0), { by: 'model', family: 'rim', name: ' A\nclap' })
    // A name with nothing in it is none.
    library.correct(madeId(0), { by: 'model', name: ' ' })
    expect(sound(reopened(library), 0)).toMatchObject({
      name: 'A clap',
      family: { value: 'clap', from: 'person' },
      note: { value: 50, from: 'person' },
      tags: ['old', 'mine'],
    })
  })

  it('can be why it is not to be used again, until that is taken back', () => {
    const library = libraryOf('Snare.wav', 'Kick.wav')
    expect(sound(library, 0)).not.toHaveProperty('rejected')
    library.correct(madeId(0), { by: 'model', rejected: ' clicks\nat its end ' })
    library.correct(madeId(0), { by: 'model', family: 'rim' })
    expect(sound(reopened(library), 0)).toMatchObject({
      family: { value: 'rim' },
      rejected: { value: 'clicks at its end', from: 'model', sure: 0.9 },
    })
    // What the person says stands over it, also where that is that nothing is wrong with it.
    library.correct(madeId(0), { by: 'person', rejected: null })
    expect(sound(reopened(library), 0)).not.toHaveProperty('rejected')
    library.correct(madeId(0), { by: 'person', rejected: 'a click in it' })
    library.correct(madeId(0), { by: 'model', rejected: null })
    expect(sound(reopened(library), 0).rejected).toEqual({
      ...{ value: 'a click in it', from: 'person', sure: 1 },
    })
    expect(sound(library, 1)).not.toHaveProperty('rejected')
  })

  it('lists what is not to be used again, wherever it lies and for as long as it is so', () => {
    const library = libraryOf(
      'Snare.wav',
      'Kick.wav',
      'Cello/C2.wav',
      'Cello/G2.wav',
      'Cello/C3.wav',
    )
    const ids = (its = library) => its.rejected().map(({ id }) => id)
    expect(ids()).toEqual([])
    const [{ id: cello }] = library.instruments()
    library.correct(cello, { by: 'person', rejected: 'out of tune' })
    library.correct(madeId(1), { by: 'model', rejected: 'it clicks' })
    library.correct(madeId(0), { by: 'model', family: 'rim' })
    // One that the library does not have is in no list, and is once it is there.
    library.correct(madeId(9), { by: 'person', rejected: 'too long' })
    expect(ids()).toEqual([cello, madeId(1)])
    expect(library.rejected()[1]).toBe(library.get(madeId(1)))
    expect(ids(reopened(library))).toEqual([cello, madeId(1)])
    library.correct(madeId(1), { by: 'person', rejected: null })
    expect(ids()).toEqual([cello])
  })

  it('lists what a person said can be used, and nothing that only a model said so of', () => {
    const library = libraryOf('Snare.wav', 'Kick.wav', 'Hat.wav')
    const ids = (its = library) => its.allowed().map(({ id }) => id)
    library.correct(madeId(0), { by: 'person', family: 'rim' })
    library.correct(madeId(1), { by: 'model', rejected: null })
    library.correct(madeId(9), { by: 'person', rejected: null })
    expect(ids()).toEqual([])
    library.correct(madeId(2), { by: 'person', rejected: null })
    library.correct(madeId(2), { by: 'model', rejected: 'it clicks' })
    expect(library.allowed()).toEqual([library.get(madeId(2))])
    expect(ids(reopened(library))).toEqual([madeId(2)])
    library.correct(madeId(2), { by: 'person', rejected: 'too short' })
    expect(ids()).toEqual([])
  })

  it.each(['of files that are named by note', 'with a file of its own'])(
    'can be why an instrument %s is not to be used again',
    (made) => {
      const library = libraryOf('Cello/C2.wav', 'Cello/G2.wav', 'Cello/C3.wav')
      const [byName] = library.instruments()
      const own = { ...byName, id: madeId(77), made: 'sfz' as const, name: 'Own cello' }
      library.putInstrument(own, madePlace('Own.sfz'))
      const { id } = made.startsWith('of') ? byName : own
      library.correct(id, { by: 'person', rejected: 'out of tune' })
      expect(reopened(library).get(id)).toMatchObject({
        type: 'instrument',
        rejected: { value: 'out of tune', from: 'person', sure: 1 },
      })
    },
  )

  it('names an instrument as well', () => {
    const library = libraryOf('Cello/C2.wav', 'Cello/G2.wav', 'Cello/C3.wav')
    const [{ id }] = library.instruments()
    library.correct(id, { by: 'person', name: 'My cello', family: 'bass', tag: ['mine'] })
    expect(library.get(id)).toMatchObject({
      type: 'instrument',
      name: 'My cello',
      family: { value: 'bass', from: 'person', sure: 1 },
      tags: ['cello', 'mine'],
    })
  })
})

describe('the instruments of a library', () => {
  it('come and go with their files', () => {
    const library = libraryOf('Cello/C2.wav', 'Cello/G2.wav')
    expect(library.instruments()).toEqual([])
    library.put(madeFile('Cello/C3.wav', { number: 2 }))
    expect(library.instruments()).toHaveLength(1)
    const [{ id, zones }] = library.instruments()
    expect(zones).toHaveLength(3)
    expect(library.get(id)).toBe(library.instruments()[0])
    library.put(madeFile('Cello/G3.wav', { number: 3 }))
    expect(library.instruments()[0].zones).toHaveLength(4)
    library.looked('packs', ['Cello/C2.wav', 'Cello/G2.wav'])
    expect(library.instruments()).toEqual([])
    library.forget('packs')
    expect(library.instruments()).toEqual([])
  })

  it('are not worked out for a name that no library gives', () => {
    const library = libraryOf('Cello/C2.wav', 'Cello/G2.wav', 'Cello/C3.wav')
    vi.mocked(instrumentsIn).mockClear()
    expect(library.get('felt-piano')).toBeUndefined()
    expect(instrumentsIn).not.toHaveBeenCalled()
    expect(library.get(madeId(500))).toBeUndefined()
    expect(instrumentsIn).toHaveBeenCalled()
  })

  it('are made again when somebody says what a recording is', () => {
    // The name of the last gives no octave, and no pitch was heard in it.
    const library = libraryOf('Cello/C2.wav', 'Cello/G2.wav', 'Cello/C3.wav', 'Cello/E.wav')
    const roots = () => library.instruments()[0].zones.map(({ rootNote }) => rootNote)
    expect(roots()).toEqual([36, 43, 48])
    library.correct(madeId(3), { by: 'person', note: 52 })
    expect(roots()).toEqual([36, 43, 48, 52])
  })

  it('can have a file of their own, which is a place like any other', async () => {
    const library = libraryOf('Cello/low.wav', 'Cello/high.wav')
    const made = await readInstrumentFile(
      '<region> sample=low.wav lokey=36 hikey=47 pitch_keycenter=40\n' +
        '<region> sample=high.wav lokey=48 hikey=60 pitch_keycenter=52',
      'sfz',
      {
        include: () => Promise.resolve(undefined),
        sound: ({ name }) => Promise.resolve(sound(library, name === 'low.wav' ? 0 : 1)),
      },
      'Cello',
    )
    if (!('zones' in made)) throw new Error(JSON.stringify(made))
    const place = madePlace('Cello/Cello.sfz')
    library.putInstrument(made, place)
    expect(library.known(place)).toBe(made.id)
    expect(library.get(made.id)).toEqual({ ...made, places: [place] })
    // Read once more by a better reader, which says more of the same zones.
    const better = { ...made, tags: ['cello'], notes: ['The file also asks for its release.'] }
    library.putInstrument(better, place)
    expect(library.get(made.id)).toEqual({ ...better, places: [place] })
    expect(whole(reopened(library))).toEqual(whole(library))
    library.looked('packs', ['Cello/low.wav', 'Cello/high.wav'])
    expect(library.instruments()[0].places).toEqual([{ ...place, away: true }])
    // Its file was written anew, and what it made before is no more.
    const anew = { ...place, size: 2000 }
    library.putInstrument({ ...made, id: madeId(500), name: 'Cello, louder' }, anew)
    expect(library.instruments().map(({ name }) => name)).toEqual(['Cello, louder'])
    library.correct(madeId(500), { by: 'person', name: 'Mine' })
    expect(library.get(madeId(500))).toMatchObject({ name: 'Mine', places: [anew] })
    library.forget(madeId(500))
    expect(library.instruments()).toEqual([])
    expect(library.known(anew)).toBeUndefined()
  })

  it('are not made out of names once more where a file of their own plays the same sounds', () => {
    const files = ['Cello/C2.wav', 'Cello/G2.wav', 'Cello/C3.wav']
    const library = libraryOf(...files)
    const names = () => library.instruments().map(({ name }) => name)
    const [made] = library.instruments()
    expect(names()).toEqual(['Cello'])
    const own = { ...made, id: madeId(500), name: 'Small cello', made: 'sfz' as const }
    library.putInstrument(own, madePlace('Cello/small.sfz'))
    expect(names()).toEqual(['Small cello'])
    // One more note, which that file does not play.
    library.put(madeFile('Cello/G3.wav', { number: 3 }))
    expect(names()).toEqual(['Small cello', 'Cello'])
    library.looked('packs', [...files, 'Cello/small.sfz'])
    expect(names()).toEqual(['Small cello'])
    // The file is away, and the sounds are still there to play.
    library.looked('packs', files)
    expect(names()).toEqual(['Small cello', 'Cello'])
  })

  it('are found by their id also when a file of their own has taken their place in the list', () => {
    const library = libraryOf('Cello/C2.wav', 'Cello/G2.wav', 'Cello/C3.wav')
    const [made] = library.instruments()
    const own = { ...made, id: madeId(500), name: 'Small cello', made: 'sfz' as const }
    library.putInstrument(own, madePlace('Cello/small.sfz'))
    expect(library.instruments().map(({ id }) => id)).toEqual([madeId(500)])
    // A piece was kept with the id that it had before.
    expect(library.get(made.id)).toEqual(made)
    library.correct(made.id, { by: 'person', name: 'Mine' })
    expect(library.get(made.id)).toMatchObject({ name: 'Mine' })
    expect(library.instruments().map(({ name }) => name)).toEqual(['Small cello'])
    library.forget('packs')
    expect(library.get(made.id)).toBeUndefined()
  })

  it('can be made of stretches of one file, each a sound of its own that is found by its id', () => {
    const library = libraryOf('Piano/all of it.caf')
    const file = madePlace('Piano/all of it.caf')
    const notes = [1, 2, 3].map((number) => ({ from: 1000 * number, to: 1000 * number + 900 }))
    notes.forEach((stretch, i) => {
      const { place, ...read } = madeFile('Piano/all of it.caf', { number: i + 1 })
      library.put({ ...read, place: { ...place, stretch }, name: `Piano ${'CGE'[i]}3` })
    })
    expect(library.known(file)).toBe(madeId(0))
    expect(notes.map((stretch) => library.known({ ...file, stretch }))).toEqual(
      [1, 2, 3].map(madeId),
    )
    expect(library.known({ ...file, stretch: { from: 1000, to: 1901 } })).toBeUndefined()
    // They are named by note and lie in one folder, and are no files of it all the same.
    expect(library.instruments()).toEqual([])
    expect(library.sounds().map(({ id }) => id)).toEqual([madeId(0)])
    expect(library.counts()).toMatchObject({ sounds: 1, families: { piano: 1 } })
    expect(library.search({ text: 'piano' }).hits).toHaveLength(1)
    expect(sound(library, 2)).toMatchObject({
      ...{ name: 'Piano G3', family: { value: 'piano' } },
      places: [{ path: 'Piano/all of it.caf', stretch: notes[1] }],
    })
    const kept = reopened(library)
    expect(whole(kept)).toEqual(whole(library))
    expect(sound(kept, 2)).toEqual(sound(library, 2))
    // Each goes where its file goes.
    library.looked('packs', [])
    expect(sound(library, 2).places).toEqual([{ ...file, stretch: notes[1], away: true }])
    library.looked('packs', ['Piano/all of it.caf'])
    expect(sound(library, 2).places).toEqual([{ ...file, stretch: notes[1] }])
    library.forget(madeId(2))
    expect(library.known({ ...file, stretch: notes[1] })).toBeUndefined()
    expect(library.known(file)).toBe(madeId(0))
    // One that is a file somewhere is listed as any other is.
    library.put(madeFile('Best of/low.wav', { number: 1 }))
    expect(library.sounds().map(({ id }) => id)).toEqual([madeId(0), madeId(1)])
    library.forget('packs')
    expect(library.get(madeId(3))).toBeUndefined()
  })

  it('are in one order, and one for a folder and its copy, however they came', () => {
    const names = ['Viola C3', 'Viola G3', 'Viola C4', 'Cello C2', 'Cello G2', 'Cello C3']
    const library = libraryOf(...names.map((name) => `Set/${name}.wav`))
    // The copy of the violas is called something else, and comes before them in no order but by name.
    const copied = ['Alto C3', 'Alto G3', 'Alto C4']
    copied.forEach((name, number) => library.put(madeFile(`Copy/${name}.wav`, { number })))
    const names_ = (of: SoundLibrary) => of.instruments().map(({ name }) => name)
    expect(names_(library)).toEqual(['Alto', 'Cello'])
    expect(reopened(library).instruments()).toEqual(library.instruments())
    expect(library.instruments()).toBe(library.instruments())
    expect(library.sounds()).toBe(library.sounds())
  })
})

describe('what is kept', () => {
  /** A library with something of everything in it. */
  function full(): SoundLibrary {
    const library = libraryOf('Cello/C2 pp.wav', 'Cello/G2 pp.wav', 'Cello/C3 pp.wav', 'Kick.wav')
    const loop = madeFile('Loops/Dusty Loop 92bpm Am.caf', {
      number: 10,
      seconds: (16 * 60) / 92,
      facts: {
        tempo: 92,
        beats: 16,
        meter: [4, 4],
        oneShot: false,
        rootNote: 57,
        fineCents: 12,
        key: { root: 9, mode: 'minor' },
        loop: { startFrame: 10, endFrame: 4000 },
        markers: [{ frame: 5, name: 'one' }, { frame: 50 }],
        kinds: ['Drum Kit', 'Drums'],
        texts: ['Dusty'],
      },
      heard: {
        pitch: { value: 57.1, sure: 0.7 },
        key: { value: { root: 9, mode: 'minor' }, sure: 0.5 },
        noteShares: [0.2, 0, 0.1, 0, 0.25, 0, 0, 0.05, 0, 0.4, 0, 0],
        tempo: { value: { bpm: 92.1, beats: 16 }, sure: 0.8 },
        onsetsSec: [0, 0.5, 1.25],
      },
    })
    library.put({ ...loop, header: { ...loop.header, format: 'caf' } })
    library.put({ ...madeFile('export 7.wav', { number: 11 }), name: 'Warm pad in D minor' })
    library.put(madeFile('Copies/Kick.wav', { number: 3 }))
    library.put({
      ...madeFile('Kick.wav', { number: 12 }),
      place: madePlace('Kick.wav', { size: 9 }),
    })
    // A sound whose only place went to one that the library had before it.
    library.put(madeFile('Hat.wav', { number: 30 }))
    library.put({
      ...madeFile('Hat.wav', { number: 3 }),
      place: madePlace('Hat.wav', { size: 8 }),
    })
    library.putInstrument(
      {
        type: 'instrument',
        id: madeId(600),
        name: 'Keys',
        family: {
          value: 'keys',
          from: 'name',
          sure: 0.9,
          also: { value: 'piano', from: 'sound', sure: 0.4 },
        },
        made: 'sfz',
        zones: [
          {
            sound: madeId(3),
            rootNote: 60,
            tuneCents: -12,
            lowNote: 48,
            highNote: 61,
            lowVelocity: 1,
            highVelocity: 90,
            gainDb: -3,
            pan: 0.5,
            startFrame: 10,
            endFrame: 900,
            loop: { startFrame: 20, endFrame: 800, crossfadeSec: 0.01 },
            turn: { group: 1, position: 2, of: 3 },
          },
        ],
        lowNote: 48,
        highNote: 61,
        tags: ['mellow'],
        notes: ['Two of its sounds were not found.'],
        places: [],
      },
      madePlace('Keys/Keys.sfz'),
    )
    library.unreadable(madePlace('Broken.wav'), 'It is no sound.')
    library.correct(madeId(3), { by: 'person', family: 'tom', tag: ['mine'], key: null })
    library.correct(madeId(99), { by: 'model', beats: 4 })
    library.put({
      ...madeFile('Tom.wav', { number: 20 }),
      place: madePlace('Tom.wav', { folder: 'disk' }),
    })
    library.gone('disk')
    return library
  }

  it('is read again as the same library', () => {
    const library = full()
    const later = reopened(library)
    expect(later.leftOut).toBe(0)
    expect(whole(later)).toEqual(whole(library))
    expect(later.index()).toEqual(library.index())
    for (const path of ['Kick.wav', 'Copies/Kick.wav', 'Broken.wav', 'Cello/C3 pp.wav']) {
      const size = path === 'Kick.wav' ? 9 : 1000
      expect(later.known(madePlace(path, { size }))).toBe(library.known(madePlace(path, { size })))
      expect(later.known(madePlace(path, { size }))).toBeDefined()
    }
    expect(sound(later, 11).name).toBe('Warm pad in D minor')
    expect(sound(later, 11).family.value).toBe('pad')
  })

  it('gives a library that works, whatever it is', () => {
    const good = throughJson(full().index()) as { sounds: unknown[] }
    const nonsense: unknown[] = [
      undefined,
      null,
      7,
      'a letter',
      [],
      [[]],
      {},
      { version: 1 },
      { version: 99, sounds: good.sounds },
      { version: 1, sounds: 'all of them', unreadable: 5, instruments: { length: 3 } },
      {
        version: 1,
        sounds: [null, 1, 'x', [], {}, { id: madeId(1) }],
        instruments: [{}],
        unreadable: [{}],
      },
      JSON.parse(
        '{"version":1,"__proto__":{"sounds":[1,2,3]},"sounds":[{"__proto__":{"id":"lib:aaaaaaaaaaaa"}}]}',
      ),
    ]
    for (const index of nonsense) {
      for (const corrections of [undefined, index, { version: 1, corrections: [{}, null, 4] }]) {
        const library = SoundLibrary.from(index, corrections)
        expect(library.sounds()).toEqual([])
        expect(library.instruments()).toEqual([])
        library.put(madeFile('Kick.wav'))
        expect(library.search({ text: 'kick' }).hits).toHaveLength(1)
      }
    }
    expect(SoundLibrary.from(undefined, undefined).leftOut).toBe(0)
    expect(SoundLibrary.from({ version: 1, sounds: [null, 1, {}] }, undefined).leftOut).toBe(3)
    expect(SoundLibrary.from('a letter', 'another').leftOut).toBe(2)
  })

  /** A kept index as it can be spoiled: the shape is there, and what is in it can be anything. */
  interface Spoiled {
    sounds: {
      header: { facts: Record<string, unknown> }
      heard: Record<string, unknown> & { onsetsSec: unknown[] }
      places: unknown[]
    }[]
    instruments: Record<string, unknown>[]
    unreadable: unknown
  }

  it.each<[what: string, spoil: (index: Spoiled) => void, stays: boolean]>([
    ['a length that is a word', ({ sounds: [one] }) => (one.heard.seconds = 'long'), false],
    ['three shares of four', ({ sounds: [one] }) => (one.heard.shares = [1, 0, 0]), false],
    ['a share that is a word', ({ sounds: [one] }) => (one.heard.shares = [1, 0, 0, 'x']), false],
    [
      'a family that nobody knows',
      ({ sounds: [one] }) => (one.heard.family = { value: 'x', sure: 1 }),
      false,
    ],
    [
      'a key that is none of the twelve',
      ({ sounds: [one] }) => (one.heard.key = { value: { root: 12, mode: 'minor' }, sure: 1 }),
      false,
    ],
    // What every object has is no family, and 1e999 in a text is a number without end.
    [
      'a family called constructor',
      ({ sounds: [one] }) => (one.heard.family = { value: 'constructor', sure: 1 }),
      false,
    ],
    ['a length without end', ({ sounds: [one] }) => (one.heard.seconds = Infinity), false],
    ['no place', ({ sounds: [one] }) => (one.places = []), false],
    ['a place with no path', ({ sounds: [one] }) => one.places.push({ folder: 'packs' }), true],
    [
      'a place in a file that says not which part of it',
      ({ sounds: [one] }) => one.places.push({ ...madePlace('x.caf'), stretch: { from: 4 } }),
      true,
    ],
    ['a hit at no time', ({ sounds: [one] }) => one.heard.onsetsSec.push(null), true],
    ['a tempo that is a word', ({ sounds: [one] }) => (one.header.facts.tempo = 'fast'), true],
    [
      'eleven notes of twelve',
      ({ sounds: [one] }) => (one.heard.noteShares = Array.from({ length: 11 }, () => 0.09)),
      true,
    ],
    [
      'a note that has less than nothing of what sounds',
      ({ sounds: [one] }) =>
        (one.heard.noteShares = [-0.2, 0.6, 0.6, ...Array.from({ length: 9 }, () => 0)]),
      true,
    ],
    [
      'notes that have more than all of it',
      ({ sounds: [one] }) => (one.heard.noteShares = Array.from({ length: 12 }, () => 1e308)),
      true,
    ],
    ['an instrument of no sounds', (index) => index.instruments.push({ zones: [] }), true],
    ['a list that is none', (index) => (index.unreadable = 'all'), true],
  ])('leaves out %s, counts it, and keeps the rest', (_, spoil, stays) => {
    const library = full()
    const index = throughJson(library.index()) as Spoiled
    spoil(index)
    const later = SoundLibrary.from(index, undefined)
    expect(later.leftOut).toBe(1)
    expect(later.get(madeId(0)) !== undefined).toBe(stays)
    expect(later.sounds()).toHaveLength(library.sounds().length - (stays ? 0 : 1))
    // Every figure, key and place that is left can be looked at.
    const { hits } = later.search({ text: 'short warm kick in D minor', limit: 100 })
    expect(hits).toHaveLength(later.sounds().length + later.instruments().length)
  })

  it('keeps every word of a person that can be read', () => {
    const said = {
      version: 1,
      corrections: [
        {
          id: madeId(3),
          said: [
            { by: 'person', family: 'tom', loop: 'maybe', key: { root: 12, mode: 'minor' } },
            { by: 'nobody', family: 'bell' },
            { by: 'person', tag: ['mine', 4] },
          ],
        },
        { id: 'a kick', said: [{ by: 'person', family: 'tom' }] },
      ],
    }
    const library = SoundLibrary.from(undefined, throughJson(said))
    // A "maybe", a key there is none of, a word of nobody's, a tag, and one about no sound.
    expect(library.leftOut).toBe(5)
    library.put(madeFile('Kick.wav', { number: 3 }))
    library.correct(madeId(3), throughJson({ by: 'nobody', family: 'bell' }) as Correction)
    expect(sound(library, 3)).toMatchObject({
      family: { value: 'tom', from: 'person' },
      loop: { from: 'sound' },
      key: null,
      tags: ['mine'],
    })
  })

  it('keeps all that can be said of a sound, also that it has no key', () => {
    const library = libraryOf('Warm Pad Loop 90bpm Am.wav')
    const said: Correction = {
      by: 'person',
      name: 'Mine',
      family: 'synth',
      loop: false,
      note: null,
      key: null,
      tempo: null,
      beats: 6,
      tag: ['cold'],
      untag: ['warm'],
      rejected: 'too cold',
    }
    library.correct(madeId(0), said)
    const later = reopened(library)
    expect(later.corrections()).toEqual({
      version: 1,
      corrections: [{ id: madeId(0), said: [said] }],
    })
    expect(sound(later, 0)).toMatchObject({
      name: 'Mine',
      family: { value: 'synth' },
      loop: { value: false },
      key: null,
      tempo: null,
      beats: { value: 6 },
      tags: ['cold'],
      rejected: { value: 'too cold' },
    })
  })

  it('is not changed by names that mean something to the language', () => {
    const text = JSON.stringify(full().index())
      .replaceAll('"packs"', '"__proto__"')
      .replaceAll('Kick.wav', 'constructor')
      .replace('"facts":{}', '"facts":{"__proto__":{"tempo":77},"constructor":{"tempo":78}}')
    const said =
      '{"version":1,"corrections":[{"id":"__proto__","said":[{"by":"person","__proto__":{"polluted":1}}]}]}'
    const library = SoundLibrary.from(JSON.parse(text), JSON.parse(said))
    expect(library.known(madePlace('constructor', { folder: '__proto__', size: 9 }))).toBe(
      madeId(12),
    )
    expect(library.sounds().some(({ tempo }) => tempo?.value === 77)).toBe(false)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(({} as Record<string, unknown>).tempo).toBeUndefined()
    library.looked('__proto__', [])
    expect(library.counts().away).toBe(library.sounds().length)
  })
})

describe('what a library holds', () => {
  it('is counted', () => {
    const library = libraryOf(
      'Kick 1.wav',
      'Kick 2.wav',
      'Snare Loop 120bpm.wav',
      'Cello/C2.wav',
      'Cello/G2.wav',
      'Cello/C3.wav',
    )
    library.unreadable(madePlace('Broken.wav'), 'It is no sound.')
    const { families, ...counts } = library.counts()
    expect(counts).toEqual({ sounds: 6, loops: 1, instruments: 1, away: 0, unreadable: 1 })
    expect(families).toMatchObject({ kick: 2, snare: 1, strings: 3, pad: 0 })
    expect(Object.values(families).reduce((sum, each) => sum + each, 0)).toBe(6)
  })

  it('judges a sound as it would be judged alone', () => {
    const library = libraryOf('Kicks/Kick 01.wav')
    expect(sound(library, 0)).toEqual(madeSound('Kicks/Kick 01.wav'))
  })
})

describe('with 50,000 sounds', () => {
  it('is put, known, corrected and searched without a wait', () => {
    const files = [...manyFiles(50_000)]
    const library = new SoundLibrary()
    const took: Record<string, number> = {}
    const timed = <T>(what: string, run: () => T): T => {
      const from = performance.now()
      const made = run()
      took[what] = Math.round(performance.now() - from)
      return made
    }
    timed('put', () => {
      for (const file of files) library.put(file)
    })
    const known = timed('known', () =>
      files.filter((file) => library.known(file.place) === file.id),
    )
    expect(known).toHaveLength(50_000)
    const got = timed('get', () => files.filter((file) => library.get(file.id)?.id === file.id))
    expect(got).toHaveLength(50_000)
    timed('instruments', () => library.instruments())
    const first = timed('first search', () => library.search({ text: 'dusty snare' }))
    expect(first.hits.every(({ entry }) => entry.family.value === 'snare')).toBe(true)
    const next = timed('next search', () => library.search({ text: 'warm pad in D minor' }))
    expect(next.hits).toHaveLength(10)
    // A word of a person's, and the sound is found by it at once.
    const one = files[123].id
    const after = timed('correct and search', () => {
      library.correct(one, { by: 'person', tag: ['zanzibar'] })
      return library.search({ text: 'zanzibar' })
    })
    expect(after.hits[0].entry.id).toBe(one)
    const index = timed('index', () => JSON.stringify(library.index()))
    const later = timed('from', () => SoundLibrary.from(JSON.parse(index), library.corrections()))
    expect(later.counts()).toEqual(library.counts())

    console.info(
      `50,000 sounds, in ms: ${Object.entries(took)
        .map(([what, ms]) => `${what} ${ms}`)
        .join(', ')}; the index is ${Math.round(index.length / 1e6)} MB`,
    )
    // Several times what it takes on a busy machine: this fails for a walk over all in each step.
    expect(took.put + took.known + took.get).toBeLessThan(15_000)
    expect(took['next search']).toBeLessThan(3_000)
    expect(took['correct and search']).toBeLessThan(3_000)
  }, 60_000)
})
