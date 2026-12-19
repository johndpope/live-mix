// What a request says beside the one thing it is for, in the way people and models
// write it: two kinds of it at once, how it is played, what it is to do, what a folder
// says of several things together. None of these makes the thing itself any less of it.

import { describe, expect, it } from 'vitest'
import { noteName } from '../entry'
import { searchLibrary, type SearchHit, type SoundQuery } from '../search'
import { type SoundKey } from '../types'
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
const names = (library: Library, query: SoundQuery): string[] =>
  found(library, query).map(({ entry }) => entry.name)
const hit = (library: Library, query: SoundQuery, name: string): SearchHit => {
  const one = found(library, query).find(({ entry }) => entry.name === name)
  if (!one) throw new Error(`${name} was not found`)
  return one
}

/** A loop of eight beats at a tempo. */
const loop = (path: string, bpm: number, heard: Making['heard'] = {}): Made => [
  `${path}.wav`,
  {
    seconds: (8 * 60) / bpm,
    heard: { onsetsSec: [0, 60 / bpm], loop: { value: true, sure: 0.9 }, ...heard },
  },
]
/** What is struck once. */
const once = (path: string, heard: Making['heard'] = {}): Made => [
  `${path}.wav`,
  { seconds: 0.4, heard: { loop: { value: false, sure: 0.9 }, ...heard } },
]

const C_MINOR: SoundKey = { root: 0, mode: 'minor' }
const A_MINOR: SoundKey = { root: 9, mode: 'minor' }

/** From here on it is the very thing, and under a half it is none. */
const VERY = 0.7
const WELL = 0.5

describe('two kinds of one thing, both asked for', () => {
  const library = libraryOf(
    once('One/Vocal Alder'),
    once('One/Female Vocal Birch'),
    once('One/Vocal Chop Cedar'),
    once('One/Female Vocal Chop Dogwood'),
    once('One/Dark Pad Elm'),
  )

  it('are both met first, then either, and what is neither still goes for the thing', () => {
    const query = { text: 'female vocal chop, breathy' }
    const hits = found(library, query)
    expect(hits[0].entry.name).toBe('Female Vocal Chop Dogwood')
    const either = hits.slice(1, 3).map(({ entry }) => entry.name)
    expect(either.sort()).toEqual(['Female Vocal Birch', 'Vocal Chop Cedar'])
    for (const { meets } of hits.slice(0, 3)) expect(meets).toBeGreaterThanOrEqual(VERY)
    const vocal = hit(library, query, 'Vocal Alder').meets
    expect(vocal).toBeGreaterThanOrEqual(WELL)
    expect(vocal).toBeLessThan(VERY)
    expect(hit(library, query, 'Dark Pad Elm').meets).toBeLessThan(WELL)
  })

  it('weigh no more together than one of them does', () => {
    const vocal = (text: string) => hit(library, { text }, 'Vocal Alder').meets
    expect(vocal('ooh vocal chop')).toBeCloseTo(vocal('vocal chop'), 2)
  })
})

describe('a word for a kind beside the word for the thing', () => {
  const library = libraryOf(
    loop('One/Synth Alder', 124),
    loop('One/Cello Arpeggio Birch', 124),
    loop('One/Synth Arp Cedar', 124),
    loop('One/Piano Dogwood', 124),
  )

  it('says how it is played, and makes no synth of a cello', () => {
    for (const text of ['synth arpeggio', 'analog synth arpeggio sequence loop']) {
      expect(names(library, { text }).slice(0, 2)).toEqual(['Synth Arp Cedar', 'Synth Alder'])
      expect(hit(library, { text }, 'Synth Alder').meets).toBeGreaterThanOrEqual(VERY)
      expect(hit(library, { text }, 'Cello Arpeggio Birch').meets).toBeLessThan(WELL)
    }
  })

  it('counts for more than the tempo and the key of the piece, where another has just those', () => {
    const others = libraryOf(
      loop('Tunes/Copper Arps Alder 115bpm Emin', 115, { family: { value: 'beat', sure: 0.7 } }),
      loop('Synths/Copper Synth Birch 124bpm Amin', 124),
      loop('Cellos/Cello Arpeggio Cedar 125bpm Bmin', 125),
    )
    const query = { text: 'synth arp', piece: { bpm: 124, key: A_MINOR } }
    expect(names(others, query)).toEqual([
      'Copper Arps Alder 115bpm Emin',
      'Copper Synth Birch 124bpm Amin',
      'Cello Arpeggio Cedar 125bpm Bmin',
    ])
  })

  it('is what is asked for where it stands alone, whatever plays it', () => {
    const arps = found(library, { text: 'arpeggio' })
    expect(arps.slice(0, 2).map(({ entry }) => entry.name)).toEqual([
      'Synth Arp Cedar',
      'Cello Arpeggio Birch',
    ])
    expect(arps[1].meets).toBeGreaterThanOrEqual(VERY)
    // Then any other synth only goes for one.
    expect(hit(library, { text: 'arpeggio' }, 'Synth Alder').meets).toBeLessThan(VERY)
  })
})

describe('chords, and a place or a time that says how they feel', () => {
  const library = libraryOf(
    loop('City/Night Bass Alder 90bpm', 90),
    loop('Keys/Slow Chords Birch 90bpm', 90),
    once('Rain/Rain On A Roof Cedar', { onsetsSec: [0] }),
  )

  it('are the chords', () => {
    for (const text of [
      ...['slow chords, late at night', 'rainy day chords', 'ambient chords'],
      'chords for the rain',
    ]) {
      const [first, ...others] = found(library, { text })
      expect(first.entry.name, text).toBe('Slow Chords Birch 90bpm')
      expect(first.meets, text).toBeGreaterThanOrEqual(VERY)
      for (const { meets } of others) expect(meets, text).toBeLessThan(WELL)
    }
  })

  it('are that place where nothing is said to be played', () => {
    expect(names(library, { text: 'rainy day' })[0]).toBe('Rain On A Roof Cedar')
  })
})

describe('a word for when it is or how near, beside a thing of the world', () => {
  const library = libraryOf(
    once('Field/Copper Night Alder'),
    once('Field/Copper Background Birch'),
    once('Field/Copper Crickets Cedar'),
    once('Field/Copper Wind Dogwood'),
    once('FX/White Noise Elm'),
  )

  it.each([
    ['crickets at night', 'Copper Crickets Cedar'],
    ['night crickets', 'Copper Crickets Cedar'],
    ['crickets in the background', 'Copper Crickets Cedar'],
    ['wind at night', 'Copper Wind Dogwood'],
    ['background noise', 'White Noise Elm'],
    ['noise at night', 'White Noise Elm'],
  ])('makes no other thing of "%s"', (text, name) => {
    const [first, ...others] = found(library, { text })
    expect(first.entry.name).toBe(name)
    expect(first.meets).toBeGreaterThanOrEqual(VERY)
    for (const { meets } of others) expect(meets).toBeLessThan(WELL)
  })

  it('is what is asked for where nothing else is', () => {
    for (const text of ['night', 'a night ambience', 'late at night in the background']) {
      const [first] = found(library, { text })
      expect(first.entry.name, text).toBe('Copper Night Alder')
      expect(first.meets, text).toBeGreaterThanOrEqual(WELL)
      expect(hit(library, { text }, 'Copper Crickets Cedar').meets, text).toBeLessThan(WELL)
    }
  })
})

describe('a place that is asked for', () => {
  it.each(['ocean', 'river', 'city', 'street', 'wind', 'fire', 'water'])(
    'is one, and nothing that is only called after it: "%s"',
    (place) => {
      const library = libraryOf(once(`Kicks/Kick ${place} Alder`), once(`Field/Copper ${place}`))
      const [first, second] = found(library, { text: `${place} at night` })
      expect(first.entry.name).toBe(`Copper ${place}`)
      expect(first.meets).toBeGreaterThanOrEqual(VERY)
      expect(second.meets).toBeLessThan(WELL)
    },
  )

  it('is a kind of music as well where it is a jungle', () => {
    const library = libraryOf(loop('Hats/Jungle Hat Alder', 170), once('Field/Copper Jungle'))
    for (const { meets } of found(library, { text: 'jungle' })) {
      expect(meets).toBeGreaterThanOrEqual(VERY)
    }
  })
})

describe('what builds up', () => {
  const library = libraryOf(
    once('FX/Uplifter Alder'),
    once('FX/Build Up Birch'),
    once('Snares/Snare Roll Cedar'),
    loop('Hats/Roller Hat Dogwood', 128),
    once('Snares/Snare Elm'),
  )

  it('is any riser, then the roll of a drum, and no other groove', () => {
    const query = { text: 'build up into the chorus, 128' }
    expect(names(library, query).slice(0, 3)).toEqual([
      'Build Up Birch',
      'Uplifter Alder',
      'Snare Roll Cedar',
    ])
    expect(hit(library, query, 'Uplifter Alder').meets).toBeGreaterThanOrEqual(VERY)
    const roll = hit(library, query, 'Snare Roll Cedar').meets
    expect(roll).toBeGreaterThanOrEqual(WELL)
    expect(roll).toBeLessThan(VERY)
    expect(hit(library, query, 'Roller Hat Dogwood').meets).toBeLessThan(WELL)
  })

  it('is the roll of the drum that is named with it before any riser', () => {
    const query = { text: 'snare roll build up' }
    expect(names(library, query)[0]).toBe('Snare Roll Cedar')
    const roll = hit(library, query, 'Snare Roll Cedar').meets
    expect(roll).toBeGreaterThan(hit(library, query, 'Uplifter Alder').meets)
    expect(hit(library, query, 'Roller Hat Dogwood').meets).toBeLessThan(WELL)
  })
})

describe('keys, and an upright', () => {
  /** An instrument of recordings three to the octave, from one note to another. */
  const upright = (name: string, low: number, high: number): Made[] =>
    Array.from({ length: (high - low) / 4 + 1 }, (_, i) => low + 4 * i).map((midi) =>
      once(`${name}/${name} ${noteName(midi)}`, {
        ...{ pitch: { value: midi, sure: 0.9 }, family: { value: 'bass', sure: 0.4 } },
      }),
    )
  const [PIANO, EITHER] = ['Copper Upright', 'Tin Upright']
  const library = libraryOf(
    ...upright(PIANO, 36, 84),
    ...upright(EITHER, 36, 60),
    loop('Loops/Electric Piano Alder', 90),
    loop('Loops/Organ Birch', 90),
    loop('Loops/Guitar Cedar', 90),
  )

  it('are a piano and an organ as well, after what is called keys', () => {
    const query = { text: 'keys' }
    const alder = hit(library, query, 'Electric Piano Alder')
    expect(alder.meets).toBeGreaterThanOrEqual(VERY)
    expect(names(library, query)[0]).toBe(alder.entry.name)
    for (const [name, family] of [
      [PIANO, 'piano'],
      ['Organ Birch', 'organ'],
    ] as const) {
      const { meets, why } = hit(library, query, name)
      expect(meets, name).toBeGreaterThanOrEqual(WELL)
      expect(meets, name).toBeLessThan(VERY)
      expect(why, name).toEqual([family])
    }
    expect(hit(library, query, 'Guitar Cedar').meets).toBeLessThan(WELL)
    // One kind of keys is not another.
    expect(hit(library, { text: 'electric piano' }, 'Organ Birch').meets).toBeLessThan(WELL)
  })

  it('is the piano that is asked for by that name, or may be, and so for the bass', () => {
    const [first, second] = found(library, { text: 'upright piano', type: 'instrument' })
    expect(first.entry.name).toBe(PIANO)
    expect(first.meets).toBeGreaterThanOrEqual(VERY)
    expect(second.entry.name).toBe(EITHER)
    expect(second.meets).toBeGreaterThanOrEqual(WELL)
    const bass = { text: 'upright bass', type: 'instrument' } as const
    expect(names(library, bass)[0]).toBe(EITHER)
    expect(hit(library, bass, EITHER).meets).toBeGreaterThanOrEqual(WELL)
    expect(hit(library, bass, PIANO).meets).toBeLessThan(hit(library, bass, EITHER).meets)
  })
})

describe('an instrument where something that goes on is asked for', () => {
  it('comes after what goes on, and is the very thing all the same, for it can be played', () => {
    const note = (name: string, midi: number) =>
      once(`Copper Flute/Copper Flute ${name}`, { pitch: { value: midi, sure: 0.9 } })
    const library = libraryOf(
      ...[note('C4', 60), note('E4', 64), note('G4', 67), note('C5', 72)],
      loop('Flute Loops/Flute Alder 90bpm', 90),
      loop('Melodies/Sax Birch 90bpm', 90),
    )
    const query = { text: 'flute melody' }
    const [first, flute] = ['Flute Alder 90bpm', 'Copper Flute'].map((name) =>
      hit(library, query, name),
    )
    expect(flute.entry.type).toBe('instrument')
    expect(flute.score).toBeLessThan(first.score)
    expect(flute.meets).toBeGreaterThanOrEqual(VERY)
    expect(flute.why).toEqual(['winds', 'named flute'])
    // A melody that another plays only goes for it.
    expect(hit(library, query, 'Sax Birch 90bpm').meets).toBeLessThan(VERY)
    // Whoever looks for what goes round and gives that as a field gets no instrument.
    expect(names(library, { ...query, loop: true })).not.toContain('Copper Flute')
  })
})

describe('an instrument that there is no loop of', () => {
  const library = libraryOf(
    once('Horns/Trombone Alder'),
    loop('Horns/Trumpet Birch 90bpm', 90),
    once('Horns/Trumpet Cedar'),
  )

  it('is nearer to one than the loop of another is, and only goes for it', () => {
    const query = { text: 'trombone loop' }
    expect(names(library, query)).toEqual([
      'Trombone Alder',
      'Trumpet Birch 90bpm',
      'Trumpet Cedar',
    ])
    for (const name of ['Trombone Alder', 'Trumpet Birch 90bpm']) {
      expect(hit(library, query, name).meets, name).toBeGreaterThanOrEqual(WELL)
      expect(hit(library, query, name).meets, name).toBeLessThan(VERY)
    }
  })

  it('comes after its own loops, and after one of another that is in the tempo and in the key', () => {
    const more = libraryOf(
      once('Horns/Trombone Alder'),
      loop('Horns/Trumpet Birch 90bpm Cmin', 90),
      loop('Horns/Trumpet Cedar 93bpm', 93),
      loop('Horns/Trombone Dogwood 120bpm', 120),
    )
    expect(names(more, { text: 'trombone loop 90 bpm C minor' })).toEqual([
      ...['Trombone Dogwood 120bpm', 'Trumpet Birch 90bpm Cmin', 'Trombone Alder'],
      'Trumpet Cedar 93bpm',
    ])
  })

  it.each<[what: string, query: SoundQuery, another: Made]>([
    ['a tempo', { text: 'trombone loop 90 bpm' }, loop('Horns/Trumpet Birch 93bpm', 93)],
    ['a key', { text: 'trombone loop C minor' }, loop('Horns/Trumpet Birch 90bpm Ebmaj', 90)],
    [
      'the tempo of a piece',
      { text: 'trombone loop', piece: { bpm: 90 } },
      loop('Horns/Trumpet Birch 90bpm', 90),
    ],
    [
      'the key of a piece',
      { text: 'trombone loop', piece: { key: C_MINOR } },
      loop('Horns/Trumpet Birch 90bpm Cmin', 90),
    ],
  ])('comes before the loop of another that only meets %s', (_, query, another) => {
    // By its folder alone it is a little less surely a trombone.
    const more = libraryOf(once('Trombones/Alder'), another)
    expect(names(more, query)[0]).toBe('Alder')
  })

  it('comes before it as well where a sound has to have the tempo to be told', () => {
    const phrase = {
      seconds: 240 / 90,
      heard: { onsetsSec: [0, 0.7, 1.3, 2], loop: { value: false, sure: 0.9 } },
    }
    const more = libraryOf(loop('Trombones/Alder 95bpm', 95), [
      'Horns/Trumpet Birch 90bpm.wav',
      phrase,
    ])
    expect(names(more, { text: 'trombone one shot', tempo: 90 })).toEqual([
      ...['Alder 95bpm', 'Trumpet Birch 90bpm'],
    ])
  })

  it('comes before one of another that only has the note, where one that is struck once is asked for', () => {
    const more = libraryOf(
      loop('Horns/Trombone Alder 90bpm', 90),
      once('Horns/Trumpet Birch F4', { pitch: { value: 65, sure: 0.9 } }),
    )
    expect(names(more, { text: 'trombone one shot F3' })[0]).toBe('Trombone Alder 90bpm')
  })

  it('is one by its name where it was filed as something else', () => {
    const basses = libraryOf(once('Bass/808 Alder'), loop('Kicks/808 Kick Birch 120bpm', 120))
    expect(names(basses, { text: '808 loop' })).toEqual(['808 Kick Birch 120bpm', '808 Alder'])
  })

  it('is not every other that is called by the same word: a piano that stands upright is no bass', () => {
    const basses = libraryOf(
      once('Basses/Upright Bass Alder'),
      loop('Pianos/Upright Piano Birch 90bpm Cmin', 90),
      loop('Basses/Bass Cedar 90bpm Cmin', 90),
    )
    expect(names(basses, { text: 'upright bass loop 90 bpm C minor' })).toEqual([
      ...['Bass Cedar 90bpm Cmin', 'Upright Bass Alder', 'Upright Piano Birch 90bpm Cmin'],
    ])
  })

  it.each([
    ['string loop', 'String Note Alder', 'Cello Birch 90bpm'],
    ['horn loop', 'Horn Alder', 'Trumpet Birch 90bpm'],
    ['grand piano loop', 'Grand Piano Alder', 'Piano Birch 90bpm'],
    ['bass guitar loop', 'Bass Guitar Alder', 'Bass Birch 90bpm'],
    ['hand drum loop', 'Hand Drum Alder', 'Conga Birch 90bpm'],
    ['strum loop', 'Guitar Strum Alder', 'Guitar Birch 90bpm'],
  ])(
    'comes after any loop of its family where most of that are one, and few say so: "%s"',
    (text, single, round) => {
      const more = libraryOf(once(`One/${single}`), loop(`One/${round}`, 90))
      expect(names(more, { text })).toEqual([round, single])
    },
  )

  it('is met the same way where one that is struck once is asked for and all there is goes round', () => {
    const horns = libraryOf(
      once('Horns/Trombone Alder'),
      loop('Horns/Trumpet Birch 90bpm', 90),
      loop('Horns/Trombone Cedar 90bpm', 90),
    )
    expect(names(horns, { text: 'trumpet one shot' })).toEqual([
      'Trumpet Birch 90bpm',
      'Trombone Alder',
      'Trombone Cedar 90bpm',
    ])
  })

  it('may be either of two that were asked for', () => {
    const drums = libraryOf(
      once('Drums/Conga Alder'),
      once('Drums/Bongo Birch'),
      loop('Drums/Timbale Cedar 90bpm', 90),
    )
    const [first, second] = names(drums, { text: 'conga or bongo loop' })
    expect([first, second].sort()).toEqual(['Bongo Birch', 'Conga Alder'])
    // A loop of the one is no less a loop for not being of the other.
    const strings = libraryOf(
      once('Strings/Cello and Viola Alder'),
      loop('Strings/Cello Birch 90bpm', 90),
    )
    expect(names(strings, { text: 'cello or viola loop' })[0]).toBe('Cello Birch 90bpm')
  })

  it('is no other for being called so by its folder alone, or by another word for it', () => {
    const horns = libraryOf(
      loop('Alder Trumpets/Birch Brass 165bpm', 165),
      loop('Alder Trumpets/Cedar Trumpet 171bpm', 171),
    )
    expect(names(horns, { text: 'trumpet loop 165 bpm' })[0]).toBe('Birch Brass 165bpm')
    const basses = libraryOf(
      loop('Bass/Sub Alder 120bpm', 120),
      loop('Bass/808 Birch 130bpm', 130),
      loop('Bass/Reese Cedar 120bpm', 120),
    )
    expect(names(basses, { text: '808 loop 120 bpm' })).toEqual([
      ...['Sub Alder 120bpm', '808 Birch 130bpm', 'Reese Cedar 120bpm'],
    ])
  })

  it('is not in what is only called after it: wind that goes on is nearer to rain than a piano', () => {
    const weather = libraryOf(
      once('Field Recordings/Rain Alder'),
      loop('Pianos/Rain Piano Birch 90bpm', 90),
      loop('Field Recordings/Wind Cedar', 60),
    )
    expect(names(weather, { text: 'rain loop' })).toEqual([
      ...['Rain Alder', 'Wind Cedar', 'Rain Piano Birch 90bpm'],
    ])
  })

  it('is no melody, which is played on any of them and seldom called one', () => {
    const synths = libraryOf(
      once('Synths/Synth Melody Alder'),
      loop('Synths/Synth Birch 120bpm', 120),
      loop('Synths/Synth Cedar 90bpm', 90),
    )
    const query = { text: 'melody loop 120 bpm' }
    expect(names(synths, query)[0]).toBe('Synth Birch 120bpm')
    expect(hit(synths, query, 'Synth Birch 120bpm').meets).toBeGreaterThanOrEqual(WELL)
  })

  it('is no voice, of which few say that they are sung, or whose they are', () => {
    const voices = libraryOf(
      once('Vocals/Alder Sung Vocal'),
      once('Vocals/Birch Female Vocal'),
      once('Vocals/Cedar Vocal'),
      once('Vocals/Dogwood Spoken Vocal'),
      loop('Vocals/Elm Vocal 90bpm', 90),
      loop('Vocals/Zinnia Vocal Chop 90bpm', 90),
    )
    const loops = ['Elm Vocal 90bpm', 'Zinnia Vocal Chop 90bpm']
    for (const text of ['sung vocal loop', 'female vocal loop']) {
      expect(names(voices, { text }).slice(0, 2), text).toEqual(loops)
    }
    expect(names(voices, { text: 'vocal chop one shot' })).toEqual([
      ...['Alder Sung Vocal', 'Birch Female Vocal', 'Cedar Vocal', 'Dogwood Spoken Vocal'],
      ...['Zinnia Vocal Chop 90bpm', 'Elm Vocal 90bpm'],
    ])
    // What is spoken says so.
    expect(names(voices, { text: 'spoken word loop' })[0]).toBe('Dogwood Spoken Vocal')
  })
})

describe('what is only measured', () => {
  /** One that is called by a word, a darker one that is not, and others that are brighter than both. */
  const padsOf = (word: string) => {
    const bright = (brightnessHz: number) => ({ brightnessHz })
    return libraryOf(
      once(`Pads/${word} Alder`, bright(900)),
      once('Pads/Pad Birch', bright(200)),
      ...[1, 2, 3, 4, 5, 6].map((n) => once(`Pads/Pad Cedar ${n}`, bright(1000 + 100 * n))),
    )
  }

  it('comes after what is called so, though that is less sure to be the thing', () => {
    const [first, second] = found(padsOf('Warm'), { text: 'warm pad' })
    expect(first.entry.name).toBe('Warm Alder')
    expect(second.entry.name).toBe('Pad Birch')
    expect(second.why).toContain('darker than most of its kind')
  })

  it('comes before it where the word means what was measured and nothing more', () => {
    const [first, second, third] = found(padsOf('Dark'), { text: 'dark pad' })
    expect(first.entry.name).toBe('Pad Birch')
    expect(first.why).toContain('dark: darker than most of its kind')
    expect(second.entry.name).toBe('Dark Alder')
    expect(third.entry.name).toBe('Pad Cedar 1')
  })
})

describe('how an instrument is played', () => {
  it('counts for less than the tempo or the key of the piece it is for', () => {
    const library = libraryOf(
      loop('Chords/Piano Alder 60bpm F#min', 60),
      loop('Pianos/Piano Birch 88bpm F#min', 88),
      loop('Pianos/Piano Cedar 60bpm Cmin', 60),
    )
    const text = 'piano chords loop'
    const [alder, birch, cedar] = library.sounds().map(({ name }) => name)
    expect(names(library, { text, piece: { bpm: 88 } })[0]).toBe(birch)
    expect(names(library, { text, piece: { key: C_MINOR } })[0]).toBe(cedar)
    // Without a piece it is all there is to go by.
    expect(names(library, { text })[0]).toBe(alder)
  })

  it('is once, where a note of it is asked for', () => {
    const library = libraryOf(
      loop('Pianos/Soft Piano Alder 88bpm', 88),
      once('Pianos/Soft Piano Birch C3'),
    )
    expect(names(library, { text: 'one soft piano note' })[0]).toBe('Soft Piano Birch C3')
    // Notes are what a line is of as well.
    expect(names(library, { text: 'soft piano in 16th notes' })[0]).toBe('Soft Piano Alder 88bpm')
  })
})

describe('what somebody is going to do with it', () => {
  it('is no kind of voice, where that is to chop it', () => {
    const library = libraryOf(
      loop('Vocals/Vocal Chop Alder 90bpm', 90),
      loop('Breaks/Dusty Break Birch 90bpm', 90),
    )
    expect(names(library, { text: 'something dusty to chop' })[0]).toBe('Dusty Break Birch 90bpm')
    expect(names(library, { text: 'a chop' })[0]).toBe('Vocal Chop Alder 90bpm')
    expect(names(library, { text: 'a vocal to chop up' })[0]).toBe('Vocal Chop Alder 90bpm')
  })
})

describe('a folder that lists several things', () => {
  const library = libraryOf(
    loop('Copper/Drum & Top Loops/Drum Loops/Drum Loops 96 BPM/xy_96_Alder', 96),
    loop('Copper/Drum & Top Loops/Top Loops/Top Loops 92 BPM/xy_92_Birch', 92),
    loop('Copper/Drum & Top Loops/xy_96_Cedar', 96, { family: { value: 'beat', sure: 0.9 } }),
  )

  it('does not say which of them a sound is, where one below it does', () => {
    const query = { text: 'top loop', piece: { bpm: 96 } }
    const drums = hit(library, query, 'xy_96_Alder').meets
    expect(drums).toBeGreaterThanOrEqual(WELL)
    expect(drums).toBeLessThan(VERY)
    expect(hit(library, query, 'xy_92_Birch').meets).toBeGreaterThanOrEqual(VERY)
    // Of what lies in it alone it is all that is said.
    expect(hit(library, query, 'xy_96_Cedar').meets).toBeGreaterThanOrEqual(VERY)
  })

  it('says it of what lies below in a folder that names nothing, and so does one that lists none', () => {
    const others = libraryOf(
      loop('Copper/Cellos & Violins/Slow 90 BPM/xy_90_Alder', 90),
      loop('Copper/Cellos/Strings/xy_90_Birch', 90),
      loop('Copper/Drum & Bass/Reese Loops/xy_174_Cedar', 174),
    )
    for (const name of ['xy_90_Alder', 'xy_90_Birch']) {
      expect(hit(others, { text: 'cello' }, name).meets, name).toBeGreaterThanOrEqual(VERY)
    }
    // A style that has the sign in its name is no list.
    const { why } = hit(others, { text: 'drum and bass reese' }, 'xy_174_Cedar')
    expect(why).toContain('tagged drum and bass')
  })
})
