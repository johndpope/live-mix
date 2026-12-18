// Looking for what goes into a piece: what has to be changed least to go round
// at its tempo and in its key comes first, and what is played once goes into
// any.

import { describe, expect, it } from 'vitest'
import { searchLibrary, type SoundQuery } from '../search'
import { type LibrarySound, type SoundKey } from '../types'
import { findInstruments, type Making, madeSound } from './made-sounds'

type Made = readonly [path: string, making?: Making]

function libraryOf(made: readonly Made[]) {
  const sounds = made.map(([path, making], number) => madeSound(path, { number, ...making }))
  const instruments = findInstruments(sounds)
  const all = new Map([...sounds, ...instruments].map((one) => [one.id, one]))
  return {
    ...{ sounds: () => sounds, instruments: () => instruments },
    get: (id: string) => all.get(id),
  }
}

/** A loop of so many beats, whose name says how fast it is. */
const loop = (name: string, bpm: number, beats = 16): Made => [
  `Loops/${name} loop ${bpm}bpm.wav`,
  { seconds: (beats * 60) / bpm, heard: { onsetsSec: [0, 60 / bpm] } },
]

const E_MINOR: SoundKey = { root: 4, mode: 'minor' }

const found = (made: readonly Made[], query: SoundQuery) =>
  searchLibrary(libraryOf(made), { limit: 100, ...query }).hits.map(({ entry, score, why }) => ({
    ...{ name: entry.name, score, why },
  }))
const names = (made: readonly Made[], query: SoundQuery): string[] =>
  found(made, query).map(({ name }) => name)

describe('a loop for a piece at a tempo', () => {
  const made = [loop('Far', 140), loop('Near', 110), loop('There', 100), loop('Nearer', 96)]

  it('comes before another that has to be changed more, and one that cannot be brought there is last', () => {
    expect(names(made, { piece: { bpm: 100 } })).toEqual([
      'There loop 100bpm',
      'Nearer loop 96bpm',
      'Near loop 110bpm',
      'Far loop 140bpm',
    ])
    const [there, , near, far] = found(made, { piece: { bpm: 100 } })
    expect(there.why).toEqual(['goes round at 100 BPM'])
    expect(near.why).toEqual(['goes round at 100 BPM'])
    expect(far).toMatchObject({ score: 0, why: [] })
    expect(there.score).toBeGreaterThan(near.score + 0.1)
  })

  it('goes there at half its tempo or at double, for half of what one at its own is worth', () => {
    const made = [loop('Half', 50, 8), loop('Double', 200, 32), loop('Same', 100)]
    const [first, second, third] = found(made, { piece: { bpm: 100 } })
    expect(first.name).toBe('Same loop 100bpm')
    expect(second.score).toBeCloseTo(first.score / 2, 3)
    expect(third.score).toBe(second.score)
  })

  it('can be what has no beat, which goes on for as long as it is wanted', () => {
    const rain: Made = ['Field/Rain on a roof loop.wav', { seconds: 60 }]
    const [first, second] = found([loop('Near', 110), rain], { piece: { bpm: 100 } })
    expect(first).toEqual({ name: 'Rain on a roof loop', score: 1, why: [] })
    expect(second.name).toBe('Near loop 110bpm')
  })

  it('is worth less where nothing says how fast it is', () => {
    const unknown: Made = [
      'Loops/Plain loop.wav',
      { seconds: 9.6, heard: { onsetsSec: [0, 0.6], loop: { value: true, sure: 0.9 } } },
    ]
    expect(names([unknown, loop('There', 100)], { piece: { bpm: 100 } })).toEqual([
      'There loop 100bpm',
      'Plain loop',
    ])
  })
})

describe('a loop for a piece in a key', () => {
  const made = [
    loop('Cello Amin', 100),
    loop('Cello Bbmaj', 100),
    loop('Cello Emin', 100),
    loop('Cello', 100),
    loop('Cello Gmaj', 100),
    loop('Cello Fmin', 100),
  ]

  it('comes first where it has its notes, and then by how far it has to be moved', () => {
    const hits = found(made, { piece: { key: E_MINOR } })
    expect(hits.slice(0, 2).map(({ name }) => name)).toEqual([
      'Cello Emin loop 100bpm',
      'Cello Gmaj loop 100bpm',
    ])
    expect(hits[0].score).toBe(hits[1].score)
    expect(hits.slice(2).map(({ name }) => name)).toEqual([
      'Cello Fmin loop 100bpm', // Down one semitone.
      'Cello Bbmaj loop 100bpm', // Down three.
      'Cello Amin loop 100bpm', // Down five.
      'Cello loop 100bpm', // Nobody knows where from.
    ])
    expect(hits[0].why).toEqual(['can be in E minor'])
    expect(hits[5].why).toEqual([])
  })

  it('comes before one that is only perhaps in it', () => {
    expect(
      names([loop('Cello Em', 100), loop('Viola Emin', 100)], { piece: { key: E_MINOR } }),
    ).toEqual(['Viola Emin loop 100bpm', 'Cello Em loop 100bpm'])
  })

  it('has a key to leave also where it is known by a note', () => {
    const pitched = { pitch: { value: 41, sure: 0.9 }, onsetsSec: [0, 0.6] }
    const made: Made[] = [
      ['Bass/Sub loop F1 100bpm.wav', { seconds: 9.6, heard: pitched }],
      ['Bass/Sub F1.wav', { heard: { pitch: pitched.pitch } }],
    ]
    const [once, round] = found(made, { piece: { key: E_MINOR } })
    expect(once).toEqual({ name: 'Sub F1', score: 1, why: [] })
    expect(round.score).toBeLessThan(0.7)
    expect(round.why).toEqual(['can be in E minor'])
  })

  it('counts for something where nobody knows the key, when its tempo is right', () => {
    const made = [loop('Cello Emin', 140), loop('Cello', 100)]
    const [unknown, far] = found(made, { piece: { bpm: 100, key: E_MINOR } })
    expect([unknown.name, far.name]).toEqual(['Cello loop 100bpm', 'Cello Emin loop 140bpm'])
    expect(unknown.score).toBeGreaterThan(far.score + 0.1)
  })

  it('is found for either key on its root where no more is known, after those that are surely in it', () => {
    const known = [loop('Cello Amin', 100), loop('Cello Amaj', 100), loop('Cello Bbmin', 100)]
    const letter: Made = ['Loops/Cello loop 100bpm A.wav', loop('', 100)[1]]
    const made = [letter, ...known, loop('Cello', 100)]
    for (const [mode, sure, other] of [
      ['minor', 'Cello Amin loop 100bpm', 'Cello Amaj loop 100bpm'],
      ['major', 'Cello Amaj loop 100bpm', 'Cello Amin loop 100bpm'],
    ] as const) {
      const key = { root: 9, mode }
      expect(names(made, { key })).toEqual([sure, 'Cello loop 100bpm A'])
      expect(names(made, { text: `cello A ${mode}` }).slice(0, 2)).toEqual([
        ...[sure, 'Cello loop 100bpm A'],
      ])
      // For a piece it comes before one that is surely in the other key on its root, which has to
      // be moved by three semitones, and before one of which nothing is known.
      const forPiece = names(made, { piece: { key } })
      const at = (name: string) => forPiece.indexOf(name)
      expect(at(sure)).toBe(0)
      expect(at(other)).toBeGreaterThan(at('Cello loop 100bpm A'))
      expect(at('Cello loop 100bpm')).toBeGreaterThan(at(other))
      const [, why] = found(made, { key }).map((hit) => hit.why)
      expect(why).toEqual(['in A, major or minor not heard'])
    }
    expect(names(made, { key: { root: 10, mode: 'minor' } })).toEqual(['Cello Bbmin loop 100bpm'])
  })

  it('is found for the note its key stands on too, before one in another key and one of which nothing is known', () => {
    const letter: Made = ['Loops/Cello loop 100bpm A.wav', loop('', 100)[1]]
    const made = [loop('Cello', 100), loop('Cello Bbmin', 100), letter]
    const [first, ...others] = found(made, { text: 'cello at A3' })
    expect(first.name).toBe('Cello loop 100bpm A')
    expect(first.why).toContain('in A, major or minor not heard')
    expect(others.map(({ name }) => name)).toEqual(['Cello loop 100bpm', 'Cello Bbmin loop 100bpm'])
    expect(first.score).toBeGreaterThan(others[0].score)
    expect(others[0].score).toBeGreaterThan(others[1].score)
  })

  it('is taken as it is where it has no key to leave', () => {
    const [drums, rain] = found(
      [loop('Dusty break', 100), ['Field/Rain on a roof.wav', { seconds: 60 }]],
      { piece: { key: E_MINOR } },
    )
    expect([drums.score, rain.score]).toEqual([1, 1])
    expect([...drums.why, ...rain.why]).toEqual([])
  })
})

describe('what is played once', () => {
  it('goes into any piece', () => {
    const pitched: Partial<LibrarySound['heard']> = { pitch: { value: 60, sure: 0.9 } }
    const made: Made[] = [
      ['Drums/Kick One.wav'],
      ['Keys/Piano C4.wav', { heard: pitched }],
      ...['C2', 'C3', 'C4', 'C5', 'C6'].map((note): Made => [`Old Cello/Cello ${note}.wav`]),
    ]
    for (const { name, score, why } of found(made, { piece: { bpm: 93, key: E_MINOR } })) {
      expect(score, name).toBeGreaterThanOrEqual(0.9)
      expect(why.join(), name).not.toContain('93')
    }
  })

  it('is no less what was asked for than a loop that fits', () => {
    const made: Made[] = [loop('Snare', 100), ['Drums/Snare.wav'], loop('Snare', 140)]
    expect(names(made, { text: 'snare', piece: { bpm: 100 } })).toEqual([
      'Snare',
      'Snare loop 100bpm',
      'Snare loop 140bpm',
    ])
  })
})

describe('the words beside the piece', () => {
  it('count for more than how well it fits', () => {
    const made = [loop('Cello', 112), loop('Trumpet', 100), loop('Cello', 100)]
    expect(names(made, { text: 'cello', piece: { bpm: 100 } })).toEqual([
      'Cello loop 100bpm',
      'Cello loop 112bpm',
      'Trumpet loop 100bpm',
    ])
  })
})

describe('how well a sound is the thing that was asked for', () => {
  const all = (made: readonly Made[], query: SoundQuery) =>
    new Map(
      searchLibrary(libraryOf(made), { limit: 100, ...query }).hits.map((hit) => [
        hit.entry.name,
        hit,
      ]),
    )
  const far = loop('Cello', 140)
  const kick: Made = ['Drums/Kick One.wav']

  it('is told whatever piece it is for', () => {
    const hits = all([far, kick], { text: 'cello', piece: { bpm: 100, key: E_MINOR } })
    expect(hits.get('Cello loop 140bpm')?.meets).toBeGreaterThan(0.95)
    expect(hits.get('Kick One')).toMatchObject({ meets: 0 })
    // It goes into any piece, and that alone makes it no cello.
    expect(hits.get('Kick One')?.score).toBeGreaterThan(0.3)
  })

  it('does not go by what else is said of it', () => {
    const made: Made[] = [['Strings/Cello One.wav'], ['Strings/Dusty Violin Two.wav'], kick]
    const hits = all(made, { text: 'an old dusty cello full of sorrow' })
    expect(hits.get('Cello One')?.meets).toBeGreaterThan(0.95)
    expect(hits.get('Cello One')?.score).toBeLessThan(0.6)
    // Of the strings as well, and no cello.
    expect(hits.get('Dusty Violin Two')?.meets).toBeCloseTo(0.6, 1)
    expect(hits.get('Kick One')?.meets).toBe(0)
  })

  it('takes one kind of foley, weather or effect for no other', () => {
    const made: Made[] = [
      ['Foley/Footsteps on gravel.wav'],
      ['Foley/Dumpster.wav'],
      ['Foley/Door Slam.wav'],
      ['Ambience/Heavy Rain.wav'],
      ['Ambience/Forest.wav'],
      ['Effects/Dog Bark.wav'],
      ['Effects/Laser.wav'],
    ]
    const meant = (text: string) =>
      [...all(made, { text })].filter(([, { meets }]) => meets >= 0.5).map(([name]) => name)
    expect(meant('footsteps in the snow')).toEqual(['Footsteps on gravel'])
    expect(meant('soft rain')).toEqual(['Heavy Rain'])
    expect(meant('barking dog')).toEqual(['Dog Bark'])
    // By the name of the whole family all of it is meant.
    expect(meant('foley').sort()).toEqual(['Door Slam', 'Dumpster', 'Footsteps on gravel'])
  })

  it('is the share of the words where they name no thing, and 1 without any', () => {
    const made: Made[] = [['One/Frozen Morning.wav'], ['One/Frozen Evening.wav'], kick]
    const piece = { bpm: 100, key: { root: 9, mode: 'minor' } } as const
    const words = all(made, { text: 'frozen morning', piece })
    expect(words.get('Frozen Morning')?.meets).toBe(1)
    expect(words.get('Frozen Evening')?.meets).toBe(0.5)
    expect(all([far], { piece: { bpm: 100 } }).get('Cello loop 140bpm')).toMatchObject({
      ...{ meets: 1, score: 0 },
    })
  })

  it('is how much it is like another where that is asked for', () => {
    const made: Made[] = [['Drums/Kick Two.wav'], kick, ['Drums/Snare One.wav']]
    const [model] = searchLibrary(libraryOf(made), { named: 'Kick Two' }).hits
    const hits = all(made, { like: model.entry.id, text: 'frozen' })
    expect(hits.get('Kick One')?.meets).toBe(1)
    expect(hits.get('Snare One')?.meets).toBe(0.5)
  })

  it('is the thing that the words name, however little that is like the other', () => {
    const made: Made[] = [['Drums/Kick Two.wav'], kick, ['Drums/Snare One.wav']]
    const [model] = searchLibrary(libraryOf(made), { named: 'Kick Two' }).hits
    const hits = all(made, { like: model.entry.id, text: 'snare' })
    expect(hits.get('Snare One')?.meets).toBeGreaterThan(0.9)
    expect(hits.get('Kick One')?.meets).toBeLessThan(0.5)
  })
})

describe('a sound that was not there when it was last looked for', () => {
  it('is said to be away', () => {
    const library = libraryOf([['Drums/Kick One.wav'], ['Drums/Kick Two.wav']])
    const sounds = library.sounds().map((sound, i) => ({
      ...sound,
      places: sound.places.map((place) => ({ ...place, away: i === 0 })),
    }))
    const { hits } = searchLibrary({ ...library, sounds: () => sounds }, { text: 'kick' })
    expect(hits.map(({ entry, away }) => [entry.name, away])).toEqual([
      ['Kick Two', false],
      ['Kick One', true],
    ])
  })
})
