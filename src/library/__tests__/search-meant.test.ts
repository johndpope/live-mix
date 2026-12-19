// What a search takes to be the thing that was asked for, and what only goes by
// its name: a piano called after the rain, a snare with nothing in it, a beat
// at twice the tempo.

import { describe, expect, it } from 'vitest'
import { SoundLibrary } from '../library'
import { searchLibrary, type SearchHit, type SoundQuery } from '../search'
import { type LibraryInstrument, type LibrarySound } from '../types'
import { findInstruments, type Making, madeFile, madePlace, madeSound } from './made-sounds'

type Made = readonly [path: string, making?: Making]

function libraryOf(...made: readonly Made[]) {
  const sounds = made.map(([path, making], number) => madeSound(path, { number, ...making }))
  return libraryWith(sounds)
}

function libraryWith(sounds: readonly LibrarySound[]) {
  const instruments = findInstruments(sounds)
  const all = new Map([...sounds, ...instruments].map((one) => [one.id, one]))
  return { sounds: () => sounds, instruments: () => instruments, get: (id: string) => all.get(id) }
}

type Library = Parameters<typeof searchLibrary>[0]

const found = (library: Library, query: SoundQuery): readonly SearchHit[] =>
  searchLibrary(library, { limit: 100, ...query }).hits
const names = (library: Library, query: SoundQuery): string[] =>
  found(library, query).map(({ entry }) => entry.name)
const hit = (library: Library, query: SoundQuery, name: string): SearchHit => {
  const one = found(library, query).find(({ entry }) => entry.name === name)
  if (!one) throw new Error(`${name} was not found`)
  return one
}

const SILENT: Making = {
  heard: { silent: true, lufs: null, loudestDb: null, brightnessHz: null },
}

describe('a sound that is silent', () => {
  const library = libraryOf(
    ['Drums/Dusty Snare Alder.wav', SILENT],
    ['Drums/Snare Birch.wav'],
    ['Bells/Bell Cedar.wav'],
  )

  it('comes last, whatever it is called, and is told as silent', () => {
    expect(names(library, { text: 'dusty snare' })).toEqual([
      'Snare Birch',
      'Bell Cedar',
      'Dusty Snare Alder',
    ])
    expect(hit(library, { text: 'dusty snare' }, 'Dusty Snare Alder')).toMatchObject({
      score: 0,
      meets: 0,
      why: ['silent: there is nothing in it to hear'],
    })
  })

  it('comes after what is away, which can be plugged in again', () => {
    const library = libraryOf(
      ['Drums/Dusty Snare Alder.wav', SILENT],
      ['Bells/Small Bell.wav'],
      ['Bells/Tall Bell.wav'],
    )
    const sounds = library
      .sounds()
      .map((sound) =>
        sound.name === 'Small Bell'
          ? { ...sound, places: sound.places.map((place) => ({ ...place, away: true })) }
          : sound,
      )
    expect(names(libraryWith(sounds), { text: 'dusty snare' })).toEqual([
      'Tall Bell',
      'Small Bell',
      'Dusty Snare Alder',
    ])
  })

  it('meets no word, so that a word that nothing else meets is handed back', () => {
    expect(searchLibrary(library, { text: 'dusty snare' }).unused).toEqual(['dusty'])
  })

  it('is in the list all the same, by its name and where it lies', () => {
    expect(names(library, { named: 'dusty snare alder' })).toEqual(['Dusty Snare Alder'])
    expect(names(library, { within: { path: 'Drums' } })).toEqual([
      'Snare Birch',
      'Dusty Snare Alder',
    ])
    expect(hit(library, {}, 'Dusty Snare Alder')).toMatchObject({ score: 0, meets: 0 })
  })

  it('makes an instrument silent only when all of it is', () => {
    const notes = ['C2', 'C3', 'C4', 'C5', 'C6']
    const cello = (silent: readonly string[]) =>
      libraryOf(
        ...notes.map((note): Made => [
          `Cellos/Cello ${note}.wav`,
          silent.includes(note) ? SILENT : {},
        ]),
        ['Bells/Bell.wav'],
      )
    expect(names(cello(['C4']), { text: 'cello' })[0]).toBe('Cello')
    expect(hit(cello(['C4']), { text: 'cello' }, 'Cello').meets).toBeGreaterThan(0.9)
    expect(names(cello(notes), { text: 'cello' })[0]).toBe('Bell')
    expect(hit(cello(notes), { text: 'cello' }, 'Cello').why).toEqual([
      'silent: there is nothing in it to hear',
    ])
  })
})

describe('a word for how something sounds', () => {
  it.each(['Atmospheric', 'Atmos', 'Atmosphere', 'Ethereal'])(
    'is met by %s where it says the same, after the word itself',
    (word) => {
      const library = libraryOf(
        ['Guitars/Guitar Alder.wav'],
        [`Guitars/Birch ${word} Guitar.wav`],
        ['Guitars/Cedar Ambient Guitar.wav'],
        ['Pads/Ambient Pad Alder.wav'],
      )
      const { hits, unused } = searchLibrary(library, { text: 'ambient guitar' })
      expect(hits.map(({ entry }) => entry.name)).toEqual([
        'Cedar Ambient Guitar',
        `Birch ${word} Guitar`,
        'Guitar Alder',
        'Ambient Pad Alder',
      ])
      expect(unused).toEqual([])
      expect(hits[1].why).toEqual([
        'guitar',
        `named ${word === 'Atmos' ? 'atmosphere' : word.toLowerCase()}`,
      ])
    },
  )

  it.each([
    ['dreamy pad', 'Floating Pad'],
    ['lonely guitar', 'Somber Guitar'],
    ['gentle piano', 'Peaceful Piano'],
    ['spooky pad', 'Haunting Pad'],
    ['breathy vocal', 'Airy Vocal'],
  ])('finds for %s what is called %s', (text, name) => {
    const [, other] = name.split(' ')
    const library = libraryOf([`Alder ${other}.wav`], [`${name}.wav`])
    const [first] = found(library, { text })
    expect(first.entry.name).toBe(name)
    expect(first.why).toContain(`named ${name.split(' ')[0].toLowerCase()}`)
  })

  it('is met by one of a folder too, and by one of the name that somebody gave a sound', () => {
    const library = libraryOf(
      ['Guitars/Guitar Alder.wav'],
      ['Ethereal Guitars/Guitar Birch.wav'],
      ['Guitars/07.wav', { corrections: [{ by: 'person', name: 'Dreamy Guitar' }] }],
    )
    const query = { text: 'ambient guitar' }
    expect(names(library, query).at(-1)).toBe('Guitar Alder')
    expect(hit(library, query, 'Guitar Birch').why).toEqual(['guitar', 'tagged ethereal'])
    expect(hit(library, query, 'Dreamy Guitar').why).toEqual(['guitar', 'named dreamy'])
  })

  it('is handed back where nothing is called by it or by another that says the same', () => {
    const library = libraryOf(['Guitars/Guitar Alder.wav'], ['Guitars/Guitar Dry Birch.wav'])
    expect(searchLibrary(library, { text: 'ambient guitar' }).unused).toEqual(['ambient'])
  })

  it('says how the voice is, where a voice is asked for with a texture', () => {
    const library = libraryOf(
      ['Textures/Dusty Texture Alder.wav'],
      ['Vocals/Vocal Birch.wav'],
      ['Vocals/Dusty Vocal Texture Cedar.wav'],
    )
    const text = 'dusty vocal texture'
    expect(names(library, { text })[0]).toBe('Dusty Vocal Texture Cedar')
    expect(hit(library, { text }, 'Vocal Birch').meets).toBeGreaterThan(0.9)
    expect(hit(library, { text }, 'Dusty Texture Alder').meets).toBe(0)
  })
})

describe('a word for a thing of the world', () => {
  const library = libraryOf(
    ['Guitar Loops/Rainy Harbour Guitar.wav'],
    ['Songs/Rain Kick.wav'],
    ['Field/Walk 07.wav', { corrections: [{ by: 'person', tag: ['rain'] }] }],
    ['Field/Soft Rain Texture.wav'],
    ['Field/Wet Street Rain.wav'],
    ['Piano Loops/Rainfall Piano.wav'],
    ['Pads/Dusty Pad.wav'],
  )
  const meets = (name: string, text = 'rain') => hit(library, { text }, name).meets

  it('is met by what is of its kind, and hardly by music that is called after it', () => {
    expect(names(library, { text: 'rain' }).slice(3).sort()).toEqual([
      'Dusty Pad',
      'Rain Kick',
      'Rainfall Piano',
      'Rainy Harbour Guitar',
    ])
    expect(meets('Wet Street Rain')).toBe(1)
    expect(meets('Soft Rain Texture')).toBe(1)
    // Nobody knows what this is, but that somebody said so.
    expect(meets('Walk 07')).toBe(1)
    // Under a half is what only goes along with it.
    expect(meets('Rainy Harbour Guitar')).toBeLessThan(0.5)
    expect(meets('Rain Kick')).toBeLessThan(0.5)
    expect(meets('Rainfall Piano')).toBeLessThan(0.5)
  })

  it('may be one that somebody made as well', () => {
    const doors = libraryOf(['Foley/Door 3.wav'], ['Piano Loops/Open Door Piano.wav'])
    expect(hit(doors, { text: 'door' }, 'Door 3').meets).toBe(1)
    expect(hit(doors, { text: 'door' }, 'Open Door Piano').meets).toBeLessThan(0.5)
  })

  it('leaves the words beside it to be said of anything', () => {
    // Three wishes of 1, .6 and .4, and a pad that is called dusty meets the last.
    expect(hit(library, { text: 'dusty rain' }, 'Dusty Pad').score).toBeCloseTo(0.4 / 2, 3)
  })

  it('is no word that nothing meets, where a name has it', () => {
    const songs = libraryOf(['Guitar Loops/Rainy Harbour Guitar.wav'])
    expect(searchLibrary(songs, { text: 'rain' })).toMatchObject({
      hits: [{ why: ['named rain'] }],
      unused: [],
    })
  })

  it('says how an instrument sounds where one is asked for with it', () => {
    expect(names(library, { text: 'rainy guitar' })[0]).toBe('Rainy Harbour Guitar')
    expect(meets('Rainy Harbour Guitar', 'rainy guitar')).toBeGreaterThan(0.9)
  })

  it.each([
    // A mood, a style of music and what an effect does to a drum are said of any sound.
    ['ambient', 'Pads/Ambient Pad.wav'],
    ['jungle', 'Beats/Jungle Beat.wav'],
    ['glitch', 'Percussion/Glitch Perc.wav'],
    ['granular', 'Pads/Granular Pad.wav'],
    // And these are of the instruments that are called so.
    ['cello', 'Pads/Cello Pad.wav'],
    ['808', 'Kicks/Kick 808.wav'],
  ])('is not %s, which %s is as well', (text, path) => {
    const [first] = found(libraryOf([path], ['Bells/Alder.wav']), { text })
    expect(first.meets).toBeGreaterThanOrEqual(0.7)
  })
})

describe('a word for music that says more than that', () => {
  const library = libraryOf(
    ['Starters/Alder Song Starter 96 F.wav', { seconds: 20 }],
    ['Loops/Birch Full Loop 96 D.wav', { seconds: 20 }],
    ['Violas/Cedar Viola Arrangement.wav', { seconds: 12 }],
    ['Loops/Dogwood Music Loop 96 D.wav', { seconds: 10 }],
    ['Loops/Elm Melody 96 D.wav', { seconds: 10 }],
    ['Chord Loops/Fir 96 D.wav', { seconds: 10 }],
    ['Pianos/Warm Piano Loop 96 D.wav', { seconds: 10 }],
    ['Kicks/Warm Kick 3.wav', { seconds: 0.4 }],
  )

  it.each([
    ['song starter', 'Alder Song Starter 96 F'],
    ['full loop', 'Birch Full Loop 96 D'],
    ['arrangement', 'Cedar Viola Arrangement'],
    ['music loop', 'Dogwood Music Loop 96 D'],
    ['melody', 'Elm Melody 96 D'],
    ['chord loop', 'Fir 96 D'],
    ['chords', 'Fir 96 D'],
  ])('finds for "%s" what is called so before anything else', (text, name) => {
    const [first, second] = found(library, { text })
    expect(first.entry.name).toBe(name)
    expect(first.meets).toBeGreaterThan(0.8)
    expect(first.score).toBeGreaterThan(second.score + 0.1)
  })

  it('is met by all other music too, where it says of most of it what it is', () => {
    const meets = (text: string, name: string) => hit(library, { text }, name).meets
    expect(meets('melody', 'Warm Piano Loop 96 D')).toBeGreaterThanOrEqual(0.5)
    expect(meets('music loop', 'Warm Piano Loop 96 D')).toBeGreaterThanOrEqual(0.5)
    expect(meets('song starter', 'Warm Piano Loop 96 D')).toBeLessThan(0.5)
    expect(meets('arrangement', 'Warm Piano Loop 96 D')).toBeLessThan(0.5)
  })

  it('is no drum and no effect for the title of a pack', () => {
    const packs = libraryOf(
      ['Copper Melodic House/Drum Loops/xy_120_Alder.wav', { seconds: 8 }],
      ['Copper Melodic House/FX/xy_Birch.wav'],
      ['Melody/Cedar Vocals Loop 120.wav', { seconds: 8 }],
      ['Copper Melodic House/Music/xy_120_Dogwood.wav', { seconds: 8 }],
      ['Drums/Elm Melodic Tom Loop 120.wav', { seconds: 8 }],
    )
    const meets = (name: string) => hit(packs, { text: 'melody' }, name).meets
    expect(meets('xy_120_Alder')).toBeLessThan(0.5)
    expect(meets('xy_Birch')).toBeLessThan(0.5)
    // What is sung can be one, and so can what is of no family and a drum by its own name.
    expect(meets('Cedar Vocals Loop 120')).toBeGreaterThan(0.7)
    expect(meets('xy_120_Dogwood')).toBeGreaterThan(0.7)
    expect(meets('Elm Melodic Tom Loop 120')).toBeGreaterThan(0.7)
  })

  it('is met by no drum that only has another word of the request', () => {
    expect(hit(library, { text: 'warm melody' }, 'Warm Kick 3').meets).toBe(0)
  })

  it('is told once as the reason, and what plays it as another', () => {
    // A melody goes on, which is asked for with it.
    const goesOn = 'a loop'
    expect(hit(library, { text: 'melody' }, 'Elm Melody 96 D').why).toEqual([
      'named melody',
      goesOn,
    ])
    expect(hit(library, { text: 'melody' }, 'Warm Piano Loop 96 D').why).toEqual(['piano', goesOn])
  })
})

describe('a name that ends in the word for a sound', () => {
  const library = libraryOf(
    ['Choirs/Slow Choir 1.wav'],
    ['Choirs/Slow Choir 2.wav'],
    ['Choirs/Tallchoir 3.wav'],
    ['Basses/Slow Bass 1.wav'],
    ['Basses/Copperbass 2.wav'],
  )

  it('finds what is called so, and then the others of its kind', () => {
    expect(names(library, { text: 'tallchoir' }).slice(0, 3)).toEqual([
      'Tallchoir 3',
      'Slow Choir 1',
      'Slow Choir 2',
    ])
    expect(names(library, { text: 'copperbass' }).slice(0, 2)).toEqual([
      'Copperbass 2',
      'Slow Bass 1',
    ])
    expect(searchLibrary(library, { text: 'paperchoir' }).unused).toEqual(['paperchoir'])
  })
})

describe('what is asked for of a folder of two things', () => {
  it('is met by what may be either, after what surely is one', () => {
    const library = libraryOf(
      ['Drums/Alder Clap.wav'],
      ['Snares & Claps/Birch.wav'],
      ['Drums/Cedar Kick.wav'],
    )
    for (const text of ['clap', 'snare']) {
      expect(hit(library, { text }, 'Birch').meets).toBeGreaterThanOrEqual(0.5)
      expect(hit(library, { text }, 'Cedar Kick').meets).toBeLessThan(0.5)
    }
    expect(names(library, { text: 'clap' })[0]).toBe('Alder Clap')
  })
})

describe('what an instrument does', () => {
  it.each(['Pad', 'Lead', 'Pluck', 'Stab'])(
    'is a %s by its name as much as what is nothing else',
    (word) => {
      const library = libraryOf(
        [`Guitars/Alder Guitar ${word}.wav`],
        [`Synths/Birch ${word}.wav`],
        ['Guitars/Cedar Guitar.wav'],
      )
      const text = word.toLowerCase()
      const [guitar, other] = [`Alder Guitar ${word}`, `Birch ${word}`].map((name) =>
        hit(library, { text }, name),
      )
      expect(guitar.entry.family.value).toBe('guitar')
      expect(guitar.meets).toBe(other.meets)
      expect(guitar.meets).toBeGreaterThan(0.9)
      expect(hit(library, { text }, 'Cedar Guitar').meets).toBeLessThan(0.5)
    },
  )

  it('is as sure as its word, and not as what plays it is known', () => {
    const library = libraryOf(
      ['Loops/Alder Chord 96 D.wav', { seconds: 10 }],
      ['Violas/Birch Viola Chord 96 D.wav', { seconds: 10 }],
    )
    const [unnamed, viola] = ['Alder Chord 96 D', 'Birch Viola Chord 96 D'].map((name) =>
      hit(library, { text: 'chords' }, name),
    )
    expect(unnamed.entry.family.sure).toBeLessThan(viola.entry.family.sure)
    expect(unnamed.meets).toBe(viola.meets)
  })
})

describe('a range of tempos', () => {
  const loopOf = (name: string, bpm: number): Made => [
    `Loops/${name} loop ${String(bpm)}bpm.wav`,
    { seconds: (16 * 60) / bpm, heard: { loop: { value: true, sure: 0.9 } } },
  ]
  const library = libraryOf(
    loopOf('Beat Alder', 170),
    loopOf('Beat Birch', 85),
    loopOf('Beat Cedar', 43),
    loopOf('Beat Dogwood', 120),
    loopOf('Guitar Elm', 170),
    loopOf('Guitar Fir', 90),
    ['Drums/Kick Alder.wav'],
  )

  it('is met by drums at half and double of it as well, after those within', () => {
    const hits = found(library, { text: 'beat', tempo: [80, 90] })
    expect(hits.map(({ entry }) => entry.name)).toEqual([
      'Beat Birch loop 85bpm',
      'Beat Alder loop 170bpm',
      'Beat Cedar loop 43bpm',
      'Guitar Fir loop 90bpm',
    ])
    expect(hits[0].score).toBeGreaterThan(hits[1].score + 0.1)
    expect(hits.map(({ why }) => why.at(-1))).toEqual(['85 BPM', '170 BPM', '43 BPM', '90 BPM'])
  })

  it('is a condition for all else', () => {
    expect(names(library, { text: 'guitar', tempo: [80, 90] })).not.toContain(
      'Guitar Elm loop 170bpm',
    )
    expect(names(library, { tempo: [80, 90] })).not.toContain('Kick Alder')
    expect(names(library, { tempo: [165, 175] }).sort()).toEqual([
      'Beat Alder loop 170bpm',
      'Beat Birch loop 85bpm',
      'Guitar Elm loop 170bpm',
    ])
  })

  it('leaves a tempo in the words to say which of them comes first', () => {
    const [first] = names(library, { text: 'beat at 120 bpm', tempo: [80, 180] })
    expect(first).toBe('Beat Dogwood loop 120bpm')
  })
})

describe('one tempo', () => {
  const loopOf = (name: string, making: Making): Made => [
    `Loops/${name}.wav`,
    { ...making, heard: { loop: { value: true, sure: 0.9 }, ...making.heard } },
  ]
  const library = libraryOf(
    loopOf('Guitar Alder', {
      seconds: 8,
      heard: { tempo: { value: { bpm: 120, beats: 16 }, sure: 0.6 } },
    }),
    loopOf('Guitar Birch 120bpm', { seconds: 8 }),
    loopOf('Guitar Cedar 60bpm', { seconds: 16 }),
    loopOf('Guitar Dogwood 90bpm', { seconds: 64 / 6 }),
  )

  it('is met at half and double of it too, and better where it is surely known', () => {
    expect(names(library, { text: 'guitar', tempo: 120 })).toEqual([
      'Guitar Birch 120bpm',
      'Guitar Alder',
      'Guitar Cedar 60bpm',
    ])
  })

  it('is the one that counts, whatever tempo the words have', () => {
    const hits = found(library, { text: 'guitar at 60 bpm', tempo: 120 })
    expect(hits.map(({ entry }) => entry.name).at(-1)).toBe('Guitar Cedar 60bpm')
  })
})

describe('what the library has no more of', () => {
  const library = libraryOf(
    ...['C2', 'C3', 'C4', 'C5', 'C6'].map((note): Made => [`Cellos/Cello ${note}.wav`]),
  )

  it('makes an instrument neither silent nor away where its recordings are not known', () => {
    const [cello] = library.instruments()
    const alone = {
      ...{ sounds: () => [], instruments: () => [cello] },
      get: (id: string) => (id === cello.id ? cello : undefined),
    }
    expect(found(alone, { text: 'cello' })).toMatchObject([
      { away: false, why: ['strings', 'named cello'] },
    ])
  })

  it('makes an instrument away that has a file, where one of its recordings is', () => {
    const [cello] = library.instruments()
    const own = { ...cello, places: [{ ...library.sounds()[0].places[0], path: 'Cello.sfz' }] }
    const gone = library
      .sounds()
      .map((sound, i) =>
        i === 2
          ? { ...sound, places: sound.places.map((each) => ({ ...each, away: true })) }
          : sound,
      )
    const awayWith = (sounds: readonly LibrarySound[]): boolean => {
      const all = new Map([...sounds, own].map((one) => [one.id, one]))
      const its = {
        ...{ sounds: () => sounds, instruments: () => [{ ...own }] },
        get: (id: string) => all.get(id),
      }
      return hit(its, { text: 'cello', type: 'instrument' }, cello.name).away
    }
    expect(awayWith(library.sounds())).toBe(false)
    expect(awayWith(gone)).toBe(true)
  })

  it('makes it away only for as long as the disk with its recordings is gone', () => {
    const own = new SoundLibrary()
    const paths = library.sounds().map(({ places: [{ path }] }) => path)
    paths.forEach((path, number) => own.put(madeFile(path, { number })))
    // It lies in another folder than they do, and stays the same while those go.
    const cello: LibraryInstrument = { ...library.instruments()[0], made: 'sfz' }
    own.putInstrument(cello, madePlace('Kept/Cello.sfz', { folder: 'here' }))
    const isAway = (): boolean => hit(own, { text: 'cello', type: 'instrument' }, cello.name).away
    expect(isAway()).toBe(false)
    own.gone('packs')
    expect(isAway()).toBe(true)
    own.looked('packs', paths)
    expect(isAway()).toBe(false)
  })

  it('makes a sound with no place not away', () => {
    const sounds = library.sounds().map((sound) => ({ ...sound, places: [] }))
    expect(found(libraryWith(sounds), { text: 'cello' }).some(({ away }) => away)).toBe(false)
  })
})
