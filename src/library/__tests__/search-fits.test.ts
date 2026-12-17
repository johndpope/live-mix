// What a sound has to be changed for, and what of it nobody changes: the note that
// is asked for, the key of a piece and what can be brought to it, whether something
// is struck once where nobody says so, and which of the words says most.

import { describe, expect, it } from 'vitest'

import { searchLibrary, type SearchHit, type SoundQuery } from '../search'
import { kindWeights } from '../search-order'
import { WEIGHT } from '../search-wish'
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

  it('counts so against a loop in the key on another as well', () => {
    const loops = libraryOf(loop('Bass Loops/Bass Alder Amin'), loop('Bass Loops/Bass Birch'))
    expect(names(loops, { text: 'bass in F' })).toEqual(['Bass Birch', 'Bass Alder Amin'])
  })

  it('counts for less with another instrument, against it as well as for it', () => {
    const horns = libraryOf(
      ...[once('Brass/Trombone Alder', G1), once('Brass/Trombone Birch')],
      ...[once('Brass/French Horn Cedar', G1), once('Brass/French Horn Dogwood')],
    )
    const all = found(horns, { text: 'trombone in F' })
    const scoreOf = (name: string) => all.find(({ entry }) => entry.name === name)?.score ?? 0
    const itself = scoreOf('Trombone Birch') - scoreOf('Trombone Alder')
    const other = scoreOf('French Horn Dogwood') - scoreOf('French Horn Cedar')
    expect(other).toBeGreaterThan(0)
    expect(other).toBeLessThan(itself / 2)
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

describe('the right note', () => {
  const [C2, F2, G2] = [36, 41, 43]
  const nameOf = (path: string) => path.split('/')[1]

  it.each([
    // Another instrument, another way to play it, another voice and another drum.
    ['trombone', 'Brass/Trombone', 'Brass/French Horn'],
    ['808', 'Basses/808', 'Basses/Upright Bass'],
    ['cello pizzicato', 'Cellos/Cello Pizzicato', 'Cellos/Cello Glissando'],
    ['female vocal', 'Vocals/Female Vocal', 'Vocals/Male Vocal'],
    ['snare', 'Drums/Snare', 'Drums/Tom'],
    // What says that it is made in another way, or is another by its name.
    ['acoustic guitar', 'Guitars/Acoustic Guitar', 'Guitars/Electric Guitar'],
    ['acoustic bass', 'Basses/Acoustic Bass', 'Basses/Synth Bass'],
    ['electric bass', 'Basses/Electric Bass', 'Basses/Synth Bass'],
    ['synth bass', 'Basses/Synth Bass', 'Basses/Upright Bass'],
    ['upright piano', 'Pianos/Upright Piano', 'Pianos/Grand Piano'],
    ['grand piano', 'Pianos/Grand Piano', 'Pianos/Upright Piano'],
    ['closed hat', 'Hats/Closed Hat', 'Hats/Open Hat'],
    // What is a kind of it only by a word of its title, or by none at all.
    ['bell', 'Bells/Bell', 'Keys/Bell Rhodes'],
    ['piano', 'Pianos/Piano', 'Keys/Rhodes'],
    ['synth note', 'Synths/Synth', 'Risers/Synth Riser'],
  ])('makes no %s of something else that is at it', (asked, its, other) => {
    // The other is the first of the two by its name.
    const library = libraryOf(once(`${other} Alder`, F2), once(`${its} Zinnia`, G2))
    const hits = found(library, { text: `${asked} in F` })
    expect(hits.map(({ entry }) => entry.name)).toEqual([
      `${nameOf(its)} Zinnia`,
      `${nameOf(other)} Alder`,
    ])
    // Over .7 an answer tells it as the very thing.
    expect(hits[1].meets).toBeLessThan(0.7)
  })

  it.each([
    // Few of them say it, or it is only what one of them is like.
    ['sub', 'Subs/Sub', 'Basses/Bass'],
    ['grand piano', 'Pianos/Grand Piano', 'Pianos/Piano'],
    ['acoustic guitar', 'Guitars/Acoustic Guitar', 'Guitars/Guitar'],
    ['warm female vocal', 'Vocals/Warm Female Vocal', 'Vocals/Male Female Vocal'],
    ['synth bass', 'Basses/Synth Bass', 'Basses/Bass'],
    ['dark pad', 'Pads/Dark Pad', 'Pads/Bright Pad'],
    // Percussion is whatever is struck, and a bass that a synth plays is one.
    ['tom', 'Toms/Tom', 'Percussion/Bongo Tom'],
    ['synth note', 'Synths/Synth', 'Basses/Synth Bass'],
  ])('counts for more than what may go without saying of a %s', (asked, its, other) => {
    const library = libraryOf(once(`${its} Alder`, G2), once(`${other} Zinnia`, F2))
    expect(names(library, { text: `${asked} in F` })[0]).toBe(`${nameOf(other)} Zinnia`)
  })

  it('counts in full for what is called by a word that says the same, though that is a name too', () => {
    const library = libraryOf(once('Basses/Bass Alder', F2), once('Lows/808 Birch', F2))
    const [first, other] = found(library, { text: 'sub in F' })
    expect(first.entry.name).toBe('808 Birch')
    expect(first.meets).toBeGreaterThanOrEqual(0.7)
    expect(other.meets).toBeLessThan(0.7)
  })

  it('lets another instrument go for the one that is not there, and another note does not', () => {
    const library = libraryOf(
      once('Brass/French Horn Alder', F2),
      once('Brass/French Horn Birch', G2),
    )
    const [at, off] = found(library, { text: 'trombone in F' })
    expect(at.entry.name).toBe('French Horn Alder')
    // Under a half nothing is told.
    expect(at.meets).toBeGreaterThanOrEqual(0.5)
    expect(off.meets).toBeLessThan(0.5)
  })

  it('is what a loop in the key on it only comes by', () => {
    // The note was hardly heard, and the key is in the name.
    const faint = { value: F2, sure: 0.2 }
    const [path, making] = once('Basses/Bass Birch')
    const library = libraryOf(
      loop('Basses/Bass Alder Fmin'),
      [path, { ...making, heard: { ...making?.heard, pitch: faint } }],
      once('Basses/Bass Cedar', C2),
    )
    const order = names(library, { text: 'bass in F' })
    expect(order).toEqual(['Bass Birch', 'Bass Alder Fmin', 'Bass Cedar'])
  })

  it('makes no other instrument of a loop, by a field or in words', () => {
    const [path, making] = loop('Strings/Cello Alder')
    const library = libraryOf(
      [path, { ...making, heard: { ...making?.heard, pitch: { value: G2, sure: 0.9 } } }],
      loop('Strings/Harp Zinnia Dmin'),
    )
    for (const query of [{ text: 'harp in G', loop: true }, { text: 'harp loop in G' }]) {
      expect(names(library, query), query.text).toEqual(['Harp Zinnia Dmin', 'Cello Alder'])
    }
  })

  it('is all there is to go by where nothing else was said', () => {
    const library = libraryOf(once('Keys/Rhodes Alder', F2), once('Keys/Rhodes Birch', G2))
    const [at, off] = found(library, { text: 'something in F' })
    expect(at.entry.name).toBe('Rhodes Alder')
    expect(at.meets).toBeGreaterThan(0.9)
    expect(off.meets).toBeLessThan(0.1)
  })
})

describe('what is to be played at any note', () => {
  it('is what was asked for, whatever note or key it is at, and at the right one before', () => {
    const [F2, G2] = [41, 43]
    const horns = libraryOf(
      once('Brass/French Horn Alder', F2),
      once('Brass/Trombone Birch', G2),
      once('Brass/Trombone Cedar', F2),
    )
    const asked = { text: 'trombone in F', anyNote: true }
    expect(names(horns, asked)).toEqual(['Trombone Cedar', 'Trombone Birch', 'French Horn Alder'])
    // Another note is hardly against it, which it is without that, and makes it no less the thing.
    const [, other, horn] = found(horns, asked)
    expect(other.score).toBeGreaterThan(0.7)
    expect(other.meets).toBeGreaterThan(0.9)
    expect(horn.score).toBeLessThan(0.7)
    const pads = libraryOf(once('Pads/Pad Alder Amin'), once('Pads/Pad Birch Fmin'))
    const inKey = found(pads, { text: 'pad in F minor', anyNote: true })
    expect(inKey.map(({ entry }) => entry.name)).toEqual(['Pad Birch Fmin', 'Pad Alder Amin'])
    expect(inKey[1].score).toBeGreaterThan(0.7)
  })

  it('comes first at the right note, then at one that nobody knows, and then at another', () => {
    const library = libraryOf(
      once('Brass/Trombone Alder', 43),
      once('Brass/Trombone Birch'),
      once('Brass/Trombone Cedar', 41),
    )
    expect(names(library, { text: 'trombone in F', anyNote: true })).toEqual([
      ...['Trombone Cedar', 'Trombone Birch', 'Trombone Alder'],
    ])
  })

  it('says nothing of what is to be found', () => {
    const library = libraryOf(once('Pads/Pad Alder'), once('Pads/Harsh Pad Birch'))
    const refused = { text: 'not harsh' }
    expect(found(library, { ...refused, anyNote: true })).toEqual(found(library, refused))
  })
})

describe('a key that is asked for', () => {
  it('counts against what is played once in another, and not against a loop, which can be moved', () => {
    const library = libraryOf(
      once('Pads/Pad Alder Bbmin'),
      loop('Pads/Pad Birch Bbmin'),
      once('Pads/Pad Cedar'),
      once('Pads/Pad Dogwood Dmin'),
    )
    expect(names(library, { text: 'pad in D minor' })).toEqual([
      ...['Pad Dogwood Dmin', 'Pad Cedar', 'Pad Birch Bbmin', 'Pad Alder Bbmin'],
    ])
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

  it('is not meant where something else is given that goes round, which it is to be like', () => {
    const library = libraryOf(loop('Kicks/Kick Alder 120bpm'), loop('Kicks/Kick Birch 120bpm'))
    const [{ id }] = library.sounds()
    const [other] = found(library, { text: 'kick', like: id })
    expect(other.entry.name).toBe('Kick Birch 120bpm')
    expect(other.score).toBeGreaterThan(0.95)
  })

  it('is meant however it is played', () => {
    const library = libraryOf(
      loop('Lows/Sub Bass Pluck Alder 120bpm'),
      once('Lows/Sub Bass Pluck Birch'),
    )
    expect(names(library, { text: 'warm sub bass pluck' })[0]).toBe('Sub Bass Pluck Birch')
  })

  it('is not meant where a tempo is asked for, which only a loop has', () => {
    const library = libraryOf(once('Kicks/Kick Alder'), loop('Drum Loops/Drum Loop Birch Kick 120'))
    const piece = { bpm: 124 }
    expect(names(library, { text: 'kick 124 bpm', piece })[0]).toBe('Drum Loop Birch Kick 120')
    expect(names(library, { text: 'kick', piece })[0]).toBe('Kick Alder')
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

  it('comes before one that is more surely the thing, and has a word that says the same', () => {
    const [path, making] = once('808 Subs/Deep Bass Alder')
    const library = libraryOf(once('Lows/xy_808_lantern_F', 29), [
      path,
      { ...making, heard: { ...making?.heard, pitch: { value: 29, sure: 0.5 } } },
    ])
    expect(names(library, { text: '808 sub in F' })[0]).toBe('xy_808_lantern_F')
  })

  it('comes first where something is said that is not wanted as well', () => {
    const library = libraryOf(
      once('Kicks/Dusty/Kick Warm Alder'),
      once('Hits/Warm Dusty Kick 3 Birch'),
    )
    const text = 'warm dusty kick, no hats'
    expect(names(library, { text })[0]).toBe('Warm Dusty Kick 3 Birch')
  })

  it('comes first at the note that was asked for alone', () => {
    const library = libraryOf(once('Lows/Warm Dusty Sub Alder', 31), once('Lows/Sub Birch', 29))
    expect(names(library, { text: 'warm dusty sub in F' })[0]).toBe('Sub Birch')
  })

  it('comes before one that has some of them, and its folder the others', () => {
    // The other is the first of the two by its name.
    const library = libraryOf(
      once('Kicks/Dusty/Kick Warm Alder'),
      once('Copper Pack/xy Warm Dusty Kick 3'),
    )
    expect(names(library, { text: 'warm dusty kick' })[0]).toBe('xy Warm Dusty Kick 3')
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

  it('the rare one tells so much more that the other makes up for it with no mood', () => {
    const warm = Array.from({ length: 20 }, (_, i) => once(`Vocals/Warm Chop ${String(i)}`))
    const library = libraryOf(...warm, once('Vocals/Female Vocal Alder'))
    expect(names(library, { text: 'warm female vocal chop' })[0]).toBe('Female Vocal Alder')
  })

  it('both weigh together what two words weigh', () => {
    // One of 21 is called female.
    const library = libraryOf(...chops, once('Vocals/Female Vocal Alder'))
    const { female = 0, chop = 0 } = Object.fromEntries(
      kindWeights(['female', 'chop'], 'voice', library),
    )
    expect(female + chop).toBeCloseTo(2 * WEIGHT.kind)
    expect(female / chop).toBeCloseTo(Math.log2(1 + 21))
  })

  it('one that none is called by takes nothing from the other', () => {
    const [first, last] = found(libraryOf(chops[0], once('Vocals/Vocal Alder')), {
      text: 'female vocal chop',
    })
    expect(first.entry.name).toBe('Vocal Chop 0')
    expect(first.score).toBeGreaterThan(last.score)
  })

  it('a name of its own can be the rare one, whatever other things are called so', () => {
    const subs = Array.from({ length: 4 }, (_, i) => once(`Lows/Sub ${String(i)}`))
    const kicks = Array.from({ length: 20 }, (_, i) => once(`Kicks/808 Kick ${String(i)}`))
    const library = libraryOf(...subs, ...kicks, once('Lows/808 Alder'))
    expect(names(library, { text: '808 sub' })[0]).toBe('808 Alder')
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

  it('the rare one tells more as well where only a folder says the other', () => {
    const hooks = Array.from({ length: 20 }, (_, i) =>
      once(`Copper Chops/Vocals/Hooks/xy_Vocal_Hook_${String(i)}`),
    )
    const library = libraryOf(...hooks, once('Slow Lantern/Male Harmony 2'))
    expect(names(library, { text: 'male vocal chop' })[0]).toBe('Male Harmony 2')
  })

  it('one that goes without saying tells no more by being rare', () => {
    // Any of them sings, and one of them says so.
    const oohs = Array.from({ length: 20 }, (_, i) => once(`Vocals/Vocal Ooh ${String(i)}`))
    const library = libraryOf(...oohs, once('Vocals/Vocal Singing Alder'))
    expect(names(library, { text: 'ooh singing' })[0]).toMatch(/^Vocal Ooh/)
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

describe('a choir that is singing', () => {
  it('is a choir, and no other voice is one for that', () => {
    const library = libraryOf(once('Choirs/Choir Birch'), once('Vocals/Man Singing Alder'))
    expect(names(library, { text: 'choir singing' })[0]).toBe('Choir Birch')
  })
})

describe('a short form of a word', () => {
  it('is that word', () => {
    const library = libraryOf(once('Harps/Harp Alder'), once('Harps/Harp Gliss Birch'))
    expect(names(library, { text: 'harp glissando' })[0]).toBe('Harp Gliss Birch')
    expect(names(library, { text: 'harp gliss' })[0]).toBe('Harp Gliss Birch')
  })
})
