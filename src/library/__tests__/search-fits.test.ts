// What a sound has to be changed for, and what of it nobody changes: the note that
// is asked for, the key of a piece and what can be brought to it, whether something
// is struck once where nobody says so, and which of the words says most.

import { describe, expect, it } from 'vitest'

import { searchLibrary, type SearchHit, type SoundQuery } from '../search'
import { findInstruments } from '../sets'
import { type SoundKey } from '../types'
import { type Making, madeSound } from './made-sounds'

type Made = readonly [path: string, making?: Making]

function libraryOf(...made: readonly Made[]) {
  const sounds = made.map(([path, making], number) =>
    madeSound(`${path}.wav`, { number, ...making }),
  )
  const instruments = findInstruments(sounds)
  const all = new Map([...sounds, ...instruments].map((one) => [one.id, one]))
  return { sounds: () => sounds, instruments: () => instruments, get: (id: string) => all.get(id) }
}

type Library = ReturnType<typeof libraryOf>

const found = (library: Library, query: SoundQuery): readonly SearchHit[] =>
  searchLibrary(library, { limit: 100, ...query }).hits
const names = (library: Library, query: SoundQuery): string[] =>
  found(library, query).map(({ entry }) => entry.name)

/** A loop of eight beats at a tempo. */
const loop = (path: string, bpm = 120): Made => [
  path,
  {
    seconds: (8 * 60) / bpm,
    heard: { onsetsSec: [0, 60 / bpm], loop: { value: true, sure: 0.9 } },
  },
]
/** What is struck once, with the note that was heard in it where it has one. */
const once = (path: string, note?: number): Made => [
  path,
  {
    seconds: 1.5,
    heard: {
      loop: { value: false, sure: 0.9 },
      pitch: note === undefined ? null : { value: note, sure: 0.9 },
    },
  },
]

const D_MINOR: SoundKey = { root: 2, mode: 'minor' }

describe('a note that is asked for', () => {
  const [E1, F1, G1] = [28, 29, 31]
  const library = libraryOf(
    once('Subs/Sub Alder', G1),
    once('Subs/Sub Birch', E1),
    once('Subs/Sub Cedar'),
    once('Bass Hits/Bass Hit Dogwood', F1),
    once('Subs/Sub Elm', F1),
  )
  const hits = found(library, { text: 'sub bass one shot in F' })
  const order = hits.map(({ entry }) => entry.name)

  it('counts against what has another, more than the word for a kind of it does', () => {
    expect(order.slice(0, 2)).toEqual(['Sub Elm', 'Bass Hit Dogwood'])
    expect(order.slice(3)).toEqual(['Sub Alder', 'Sub Birch'])
  })

  it('leaves what has none that is known between the two', () => {
    expect(order[2]).toBe('Sub Cedar')
  })

  it('makes one that is not known to have it no more than what goes for the thing', () => {
    const meets = (name: string) => hits.find(({ entry }) => entry.name === name)?.meets ?? 0
    expect(meets('Sub Elm')).toBeGreaterThanOrEqual(0.7)
    for (const name of ['Bass Hit Dogwood', 'Sub Cedar', 'Sub Alder', 'Sub Birch']) {
      expect(meets(name), name).toBeGreaterThanOrEqual(0.5)
      expect(meets(name), name).toBeLessThan(0.7)
    }
  })
})

describe('the key of a piece', () => {
  it('is met by what can be brought to it before what is played once in another', () => {
    const library = libraryOf(
      once('Pads/Slow Pad Alder Bbmaj'),
      once('Pads/Slow Pad Birch Amin'),
      once('Pads/Slow Pad Cedar Cmaj'),
      loop('Pad Loops/Pad Dogwood Cmin'), // Up two semitones.
      loop('Pad Loops/Pad Elm Emin'), // Down two.
      once('Pads/Slow Pad Fir Dmin'),
      once('Pads/Slow Pad Gorse Fmaj'), // The notes of D minor.
      ...['C2', 'C3', 'C4', 'C5', 'C6'].map((note) => once(`Old Pad/Pad Hazel ${note}`)),
    )
    const order = names(library, { text: 'pad', piece: { key: D_MINOR } })
    const place = (name: string) => order.findIndex((each) => each.includes(name))
    for (const fits of ['Dogwood', 'Elm', 'Fir', 'Gorse', 'Hazel']) {
      for (const other of ['Alder', 'Birch', 'Cedar']) {
        expect(place(fits), `${fits} before ${other}`).toBeLessThan(place(other))
      }
    }
    expect(place('Fir')).toBeLessThan(place('Gorse'))
  })

  it('counts for more than a mood, where that is of something played once in another', () => {
    const library = libraryOf(
      once('Pads/Sad Pad Alder Bbmaj'),
      once('Pads/Pad Birch Dmin'),
      once('Pads/Pad Cedar'),
    )
    const query = { text: 'sad pad', piece: { key: D_MINOR } }
    expect(names(library, query)[0]).toBe('Pad Birch Dmin')
    // Without the mood one of which nobody knows the key comes before one in another.
    expect(names(library, { ...query, text: 'pad' })).toEqual([
      ...['Pad Birch Dmin', 'Pad Cedar', 'Sad Pad Alder Bbmaj'],
    ])
  })
})

describe('what is struck once', () => {
  it.each([
    ['kick', 'Kicks/Kick'],
    ['clap', 'Claps/Clap'],
    ['closed hat', 'Hats/Closed Hat'],
    ['808', 'Lows/808'],
    ['sub bass', 'Lows/Sub Bass'],
    ['impact', 'Hits/Impact'],
  ])('is meant by "%s", and a loop of it only where that is said', (text, path) => {
    // The loop is the first of the two by its name.
    const library = libraryOf(loop(`${path} Alder Loop 120bpm`), once(`${path} Birch`))
    const name = path.split('/')[1]
    const [round, single] = [`${name} Alder Loop 120bpm`, `${name} Birch`]
    expect(names(library, { text })).toEqual([single, round])
    expect(names(library, { text: `${text} loop` })).toEqual([round, single])
  })

  it('is not meant by what is played over and over, nor where a field asks for a loop', () => {
    const library = libraryOf(loop('Shakers/Shaker Alder 120bpm'), once('Shakers/Shaker Birch'))
    const [one, other] = found(library, { text: 'shaker' })
    expect(one.score).toBe(other.score)
    const kicks = libraryOf(loop('Kicks/Kick Alder 120bpm'))
    expect(found(kicks, { text: 'kick', loop: true })[0].score).toBeGreaterThan(0.9)
  })

  it.each(['snare roll', 'rolling snare', 'building snare', 'snare fill'])(
    'is not meant by "%s", which takes many strokes',
    (text) => {
      const library = libraryOf(loop('Snares/Snare Alder 120bpm'), once('Snares/Snare Birch'))
      const [one, other] = found(library, { text })
      expect(one.score).toBe(other.score)
    },
  )

  it('says less than any word that was said', () => {
    // A mood is what counts for least of all that is said.
    const library = libraryOf(once('Rides/Ride Alder'), loop('Rides/Dusty Ride Birch 120bpm'))
    expect(names(library, { text: 'dusty ride' })[0]).toBe('Dusty Ride Birch 120bpm')
  })
})

describe('a name that has every word that was asked for', () => {
  it('comes first, however sure the label of another is', () => {
    const library = libraryOf(
      loop('Lows/Slow Sub Bass Alder Fmin'),
      loop('Lows/Slow Sub Bass Birch Bbmin'),
      once('Percussion Shots/xy_percussion_one_shot_sub_F', 41),
      once('Lows/xy_808_lantern_F', 29),
      once('Lows/Sub Cedar', 24),
    )
    expect(names(library, { text: '808 sub in F' })[0]).toBe('xy_808_lantern_F')
  })

  it('comes before one that has some of them, and its folder the others', () => {
    const library = libraryOf(
      once('Dusty Tape Keys/Rhodes Chord Alder'),
      once('Copper Pack/Dusty Tape Rhodes Chord 3'),
    )
    expect(names(library, { text: 'dusty tape rhodes chord' })[0]).toBe('Dusty Tape Rhodes Chord 3')
  })

  it('comes after the one that is called by those words and nothing else', () => {
    // The longer one is the first of the two by its name.
    const library = libraryOf(once('Kicks/Warm Dusty Kick'), once('Kicks/Big Warm Dusty Kick'))
    expect(names(library, { text: 'warm dusty kick' })).toEqual([
      'Warm Dusty Kick',
      'Big Warm Dusty Kick',
    ])
  })
})

describe('of two words for kinds of a thing', () => {
  /** Twenty that are chopped, and one of a woman's that is not. */
  const chops = Array.from({ length: 20 }, (_, i) => once(`Vocal Chops/Vocal Chop ${String(i)}`))

  it('the rare one tells more than the common one', () => {
    const library = libraryOf(...chops, once('Vocals/Female Vocal Alder'))
    expect(names(library, { text: 'female vocal chop' })[0]).toBe('Female Vocal Alder')
  })

  it('the rare one is said by a folder nearly as well as by a name', () => {
    const library = libraryOf(
      ...chops,
      once('Female Vocals/Lines/xy_Lantern_03'),
      once('Vocals/Female Vocal Alder'),
    )
    expect(names(library, { text: 'female vocal chop' }).slice(0, 2)).toEqual([
      'Female Vocal Alder',
      'xy_Lantern_03',
    ])
  })

  it('both count the same where as many are called by the one as by the other', () => {
    const library = libraryOf(
      once('Vocals/Female Vocal Alder'),
      once('Vocals/Female Vocal Birch'),
      once('Vocals/Vocal Chop Cedar'),
      once('Vocals/Vocal Chop Dogwood'),
      once('Vocals/Female Vocal Chop Elm'),
    )
    const hits = found(library, { text: 'female vocal chop' })
    expect(hits[0].entry.name).toBe('Female Vocal Chop Elm')
  })
})

describe('a short form of a word', () => {
  it('is that word', () => {
    const library = libraryOf(once('Harps/Harp Alder'), once('Harps/Harp Gliss Birch'))
    expect(names(library, { text: 'harp glissando' })[0]).toBe('Harp Gliss Birch')
    expect(names(library, { text: 'harp gliss' })[0]).toBe('Harp Gliss Birch')
  })
})
