// Where in a person's library a call means: a folder that was named to it, one
// inside that, or any folder by what it is called.

import { describe, expect, it } from 'vitest'
import { lyingIn, placeNamed } from '../tools/packs'
import { libraryOf, listed } from './tools-support'

const library = libraryOf({
  '/home/me/Packs': [
    listed('packs/Old Wood/loops/Cello.wav', { number: 1 }),
    listed('packs/Night Strings Vol. 2/Violin.wav', { number: 2 }),
  ],
  '/home/me/Music/My Samples': [listed('Breaks/Break.wav', { number: 3 })],
  '/home/me/Music/My Samples/Own Takes': [listed('Viola/Long.wav', { number: 4 })],
  '/home/me/Empty': [],
})
const [packs, own, takes, empty] = library.folders().map(({ id }) => id)

describe('a folder that was named', () => {
  it.each([
    ['/home/me/Packs', packs],
    ['/home/me/Packs/', packs],
    ['~/Packs', packs],
    ['packs', packs],
    ['home\\me\\Packs', packs],
    ['my samples', own],
    ['Music/My Samples', own],
    // What lies in two of them is meant by the nearer one.
    ['/home/me/Music/My Samples/Own Takes', takes],
    // It is there also before anything in it was read.
    ['/home/me/Empty', empty],
  ])('is meant by %s', async (asked, folder) => {
    expect(await placeNamed(library, asked)).toEqual({ within: { folder, path: '' } })
  })

  it('is meant as it is written where a sign alone tells two of them apart', async () => {
    const keyed = libraryOf({
      '/home/me/C': [listed('Low/One.wav', { number: 1 })],
      '/home/me/C#': [listed('Low/Two.wav', { number: 2 })],
    })
    const [plain, sharp] = keyed.folders().map(({ id }) => id)
    for (const [asked, folder] of [
      ['/home/me/C', plain],
      ['/home/me/C#', sharp],
    ]) {
      expect(await placeNamed(keyed, asked)).toEqual({ within: { folder, path: '' } })
      const within = { folder, path: 'Low', whole: true }
      expect(await placeNamed(keyed, `${asked}/Low`)).toEqual({ within })
    }
  })
})

describe('a folder inside another', () => {
  it.each([
    ['/home/me/Packs/packs/Old Wood', { folder: packs, path: 'packs/Old Wood', whole: true }],
    ['~/Packs/packs/old wood/loops', { folder: packs, path: 'packs/old wood/loops', whole: true }],
    ['My Samples\\Breaks', { folder: own, path: 'Breaks', whole: true }],
    ['/home/me/Music/My Samples/Own Takes/Viola', { folder: takes, path: 'Viola', whole: true }],
    ['Old Wood', { path: 'Old Wood', whole: true }],
    ['Old Wood/loops', { path: 'Old Wood/loops', whole: true }],
    // A part of a name is enough.
    ['Vol. 2', { path: 'Vol. 2' }],
    ['My Samples/Break', { folder: own, path: 'Break' }],
  ])('is meant by %s', async (asked, within) => {
    expect(await placeNamed(library, asked)).toEqual({ within })
  })

  it('that is called just this comes before those that have it in their names', async () => {
    const loops = libraryOf({
      '/home/me/Packs': [
        listed('packs/Club Loops/Organ.wav', { number: 1 }),
        listed('packs/Old Wood/Loops/Cello.wav', { number: 2 }),
        listed('packs/Night Strings/loops/Violin.wav', { number: 3 }),
      ],
    })
    const place = await placeNamed(loops, 'loops')
    expect(place).toEqual({ within: { path: 'loops', whole: true } })
    const within = 'within' in place ? place.within : {}
    const { hits } = await loops.search({ within })
    expect(hits.map(({ entry }) => entry.name).sort()).toEqual(['Cello', 'Violin'])
  })
})

describe('what lies in a place', () => {
  const inPlace = async (asked: string, of = library): Promise<string[]> => {
    const place = await placeNamed(of, asked)
    if ('near' in place) throw new Error(`there is no ${asked}`)
    const lying = await lyingIn(of, place.within)
    return lying.map(({ entry, at, folders }) => `${entry.name} in ${[at, ...folders].join(' | ')}`)
  }

  it('is told with the folder that is meant, and with those it is in from there on', async () => {
    expect((await inPlace('/home/me/Packs')).sort()).toEqual([
      'Cello in /home/me/Packs | packs | Old Wood | loops',
      'Violin in /home/me/Packs | packs | Night Strings Vol. 2',
    ])
    expect(await inPlace('Old Wood')).toEqual(['Cello in /home/me/Packs/packs/Old Wood | loops'])
    expect(await inPlace('vol 2')).toEqual(['Violin in /home/me/Packs/packs/Night Strings Vol. 2'])
    expect(await inPlace('Own Takes')).toEqual([
      'Long in /home/me/Music/My Samples/Own Takes | Viola',
    ])
  })

  it('is told with the folder that is called just that, and not with one over it', async () => {
    const loops = libraryOf({ '/a': [listed('Club Loops/loops/Organ.wav', { number: 1 })] })
    expect(await inPlace('loops', loops)).toEqual(['Organ in /a/Club Loops/loops'])
    expect(await inPlace('loop', loops)).toEqual(['Organ in /a/Club Loops | loops'])
  })

  it('is told of once for each place, where a sound is there twice', async () => {
    const twice = libraryOf({
      '/a': [listed('Drums/Kick.wav', { number: 1 }), listed('Copies/Kick.wav', { number: 1 })],
      '/b': [listed('Drums/Kick.wav', { number: 1 })],
    })
    expect((await inPlace('/a', twice)).sort()).toEqual([
      'Kick in /a | Copies',
      'Kick in /a | Drums',
    ])
    expect((await inPlace('Drums', twice)).sort()).toEqual(['Kick in /a/Drums', 'Kick in /b/Drums'])
  })

  it('is not told of where it has gone, unless the folder that was named is not there itself', async () => {
    const { found } = listed('Drums/Snare.wav', { number: 2 })
    const gone = { found: { ...found, place: { ...found.place, away: true } } }
    const left = libraryOf({ '/a': [listed('Drums/Kick.wav', { number: 1 }), gone] })
    expect(await inPlace('/a', left)).toEqual(['Kick in /a | Drums'])
    // It is on a disk that can be put in again.
    const folders = () => left.folders().map((folder) => ({ ...folder, there: false }))
    expect((await inPlace('/a', { ...left, folders })).sort()).toEqual([
      'Kick in /a | Drums',
      'Snare in /a | Drums',
    ])
  })
})

describe('two named folders of one name', () => {
  const twice = libraryOf({
    '/disk/Samples': [listed('Drums/Kick.wav', { number: 1 })],
    '/home/me/Samples': [listed('Pads/Soft Pad.wav', { number: 2 })],
    '/home/me/Packs': [listed('Samples/Strings/Cello.wav', { number: 3 })],
  })
  const namesBy = async (asked: string): Promise<string[]> => {
    const place = await placeNamed(twice, asked)
    if ('near' in place) throw new Error(`there is no ${asked}`)
    const { hits } = await twice.search({ within: place.within, limit: Infinity })
    return hits.map(({ entry }) => entry.name).sort()
  }

  it('are both meant by it, and one of them by its whole path', async () => {
    expect(await namesBy('Samples')).toEqual(['Kick', 'Soft Pad'])
    expect(await namesBy('/disk/Samples')).toEqual(['Kick'])
    expect(await namesBy('/home/me/Samples')).toEqual(['Soft Pad'])
  })

  it('are both looked through for a folder inside, and so is all else after them', async () => {
    expect(await namesBy('Samples/Drums')).toEqual(['Kick'])
    expect(await namesBy('Samples/Pads')).toEqual(['Soft Pad'])
    expect(await namesBy('Samples/Strings')).toEqual(['Cello'])
  })

  it('are told apart by a sign where one of them is written as it was asked for', async () => {
    const keyed = libraryOf({
      '/a/C': [listed('One.wav', { number: 1 })],
      '/b/C#': [listed('Two.wav', { number: 2 })],
    })
    const [, sharp] = keyed.folders().map(({ id }) => id)
    expect(await placeNamed(keyed, 'C#')).toEqual({ within: { folder: sharp, path: '' } })
  })
})

describe('a folder that is not there', () => {
  it.each(['...', '/', '~', '#', '!!', '*', './'])(
    'is what a name of signs alone means: %s',
    async (asked) => {
      expect(await placeNamed(library, asked)).toEqual({ near: [] })
    },
  )

  it('is answered with those that are called much like it', async () => {
    const near = async (asked: string): Promise<readonly string[]> => {
      const found = await placeNamed(library, asked)
      return 'near' in found ? found.near : [`found by ${asked}`]
    }
    expect((await near('Old Woods'))[0]).toBe('Old Wood')
    expect((await near('/home/me/Packs/packs/Nite Strings Vol 2'))[0]).toBe('Night Strings Vol. 2')
    expect((await near('/home/you/My Sample'))[0]).toBe('My Samples')
    expect(await near('Trumpets')).toEqual([])
  })
})
