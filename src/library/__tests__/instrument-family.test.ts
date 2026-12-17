// What an instrument is said to be: by its own name, by its sounds, by its
// folder, and by what can be true of something that is laid over the keys so.

import { describe, expect, it } from 'vitest'

import { drumsOf } from '../../headless/piece/shelf-kit'
import { noteName } from '../entry'
import { familyOf as nameFamily } from '../formats/family'
import { readInstrumentFile } from '../instrument-file'
import { playable } from '../playable'
import { findInstruments } from '../sets'
import { type HeardSound, type LibraryInstrument, type SoundFamily } from '../types'
import { madeHeard, madeSound, type Making } from './made-sounds'

/** A recording: its path, the keys it lies on as an sfz file has them, and what was heard in it. */
type Laid = readonly [path: string, keys: string | number, heard?: Partial<HeardSound>]

const at = (root: number, low = root, high = root): string =>
  `pitch_keycenter=${root} lokey=${low} hikey=${high}`
const OVER_ALL = at(60, 0, 127)
/** What was surely heard in a recording of one note. */
const note = (value: number): Partial<HeardSound> => ({ pitch: { value, sure: 0.9 }, tonal: 0.95 })
/** What a recording was taken for by its sound alone. */
const like = (value: SoundFamily, sure = 0.4): Partial<HeardSound> => ({ family: { value, sure } })

/** The instrument of a file in a folder, and what its sounds are. */
async function made(name: string, laid: readonly Laid[], folder = '', making: Making = {}) {
  const sounds = laid.map(([path, , heard], number) =>
    madeSound(path, { number, ...making, heard }),
  )
  const text = laid.map(([, keys], i) => {
    return `<region> sample=${i}.wav ${typeof keys === 'number' ? `key=${keys}` : keys}`
  })
  const instrument = await readInstrumentFile(
    text.join('\n'),
    'sfz',
    {
      include: () => Promise.resolve(undefined),
      sound: ({ name }) => Promise.resolve(sounds[parseInt(name, 10)]),
    },
    name,
    folder,
  )
  if (!('zones' in instrument)) throw new Error(JSON.stringify(instrument))
  return { instrument, sounds }
}
type Made = Awaited<ReturnType<typeof made>>

const familyOf = async (...given: Parameters<typeof made>) =>
  (await made(...given)).instrument.family

/** The names by which a pattern strikes its drums. */
const struckBy = ({ instrument, sounds }: Made) =>
  drumsOf({ get: (id) => sounds.find((sound) => sound.id === id) }, instrument)

/** Recordings on keys from 36 up, each on its own. */
const pads = (paths: readonly string[], heard?: Partial<HeardSound>): Laid[] =>
  paths.map((path, i) => [path, 36 + i, heard])

const DRUMS = ['Kick 1.wav', 'Snare 1.wav', 'Hat 1.wav', 'Crash.wav', 'Ride.wav', 'Splash.wav']
const numbered = (count: number, ...as: readonly SoundFamily[]): Laid[] =>
  Array.from({ length: count }, (_, i) => [`0${i}.wav`, 36 + i, like(as[i % as.length])])

describe('a kit', () => {
  it('is what has several different drums on its keys, whatever the first word of its name is', async () => {
    for (const name of ['Cymbal Heavy', 'Blue', 'Tom And Friends', 'Bass Player']) {
      const kit = await made(name, pads(DRUMS))
      expect(kit.instrument.family, name).toMatchObject({ value: 'kit', from: 'name' })
      expect(Object.keys(struckBy(kit) ?? {}), name).toEqual([
        ...['kick', 'snare', 'closed hat', 'crash', 'ride', 'splash'],
      ])
    }
  })

  it('is one also where nothing but their sounds says that they are drums', async () => {
    const kit = await made('Blue', numbered(7, 'shaker', 'hat', 'shaker', 'percussion'))
    expect(kit.instrument.family).toMatchObject({ value: 'kit', from: 'sound' })
    expect(Object.keys(struckBy(kit) ?? {})).toHaveLength(7)
    // Where they are all taken for the same, each key still has a drum of its own.
    expect((await familyOf('Blue', numbered(7, 'shaker'))).value).toBe('kit')
  })

  it('is one where most of its drums are called nothing, and most of the others are of one kind', async () => {
    const named = ['Kick 1.wav', 'Snare 1.wav', 'Crash.wav', 'Ride.wav', 'Splash.wav']
    // They were hardly taken for anything, so there are more cymbals than anything else.
    const unnamed = numbered(10, 'percussion').map(([path, key]): Laid => [
      ...([path, key, like('percussion', 0.2)] as const),
    ])
    const laid = [...unnamed, ...named.map((path, i): Laid => [path, 50 + i])]
    expect(await familyOf('Blue', laid)).toMatchObject({ value: 'kit', from: 'sound' })
    // Where the whole is called by one drum, so is each of which nobody knows more.
    expect((await familyOf('Blue Crash', laid)).value).toBe('cymbal')
  })

  it('is one by its name or its folder, where those call it one', async () => {
    const struck = numbered(4, 'bell', 'pluck', 'hat', 'bass')
    for (const [name, folder] of [
      ['Blue Drum Kit', ''],
      ['Blue Drums', ''],
      ['Blue', 'Drum Racks/Old'],
      // A mood beside it says less than that they are drums.
      ['Blue', 'Storm Drums'],
    ]) {
      const kit = await made(name, struck, folder)
      expect(kit.instrument.family, name).toMatchObject({ value: 'kit', from: 'name' })
      expect(Object.keys(struckBy(kit) ?? {}), name).toHaveLength(4)
    }
    // Their sounds alone would not say so.
    expect((await familyOf('Blue', struck)).value).not.toBe('kit')
  })

  it('stays one where somebody said what some of its drums are', async () => {
    const laid = pads(DRUMS.slice(0, 3))
    const said = [{ by: 'person', family: 'snare' }] as const
    const kit = await made('Blue', laid)
    const sounds = kit.sounds.map((sound, number) =>
      number === 1 ? madeSound('Clap 1.wav', { number, corrections: said }) : sound,
    )
    const zones = kit.instrument.zones.map((zone, i) => ({ ...zone, sound: sounds[i].id }))
    const whole = { name: 'Blue', made: 'sfz', zones, folder: '', sounds } as const
    expect(nameFamily(whole).value).toBe('kit')
    // What was said of most of them is said of the whole.
    const all = laid.map(([path], number) => madeSound(path, { number, corrections: said }))
    expect(nameFamily({ ...whole, sounds: all })).toEqual({
      value: 'snare',
      from: 'person',
      sure: 1,
    })
  })

  it('is played as one, each drum as loud as it was recorded', async () => {
    const { instrument, sounds } = await made('Cymbal Heavy', pads(DRUMS))
    const heard = new Map(sounds.map((sound) => [sound.id, sound.heard]))
    const ready = playable(instrument, (id) => heard.get(id))
    expect(ready.settings).toEqual({ release: 4, velocity: 0.35 })
    expect(ready.zones(0, 36).every(({ gainDb }) => gainDb === undefined)).toBe(true)
  })

  it.each<[what: string, name: string, laid: Laid[], family: SoundFamily]>([
    [
      'has many takes of one drum on one key',
      'Blue',
      Array.from({ length: 19 }, (_, i) => [`0${i}.wav`, 75, like('snare')]),
      'snare',
    ],
    [
      'has one kind of drum on all its keys, but for an odd one',
      'Blue',
      pads([...Array.from({ length: 9 }, (_, i) => `Snare ${i}.wav`), 'Clap.wav']),
      'snare',
    ],
    [
      'has a snare and what is struck at its rim',
      'Pale Snare',
      pads(['Snare.wav', 'Side Stick.wav', 'Rimshot.wav', 'Snare Soft.wav']),
      'snare',
    ],
    [
      'has nothing but drums for the hands',
      'Blue Percussion',
      pads(['Conga.wav', 'Bongo.wav', 'Shaker.wav', 'Maraca.wav', 'Clap.wav', 'Cowbell.wav']),
      'percussion',
    ],
    [
      'is called by one drum, and its sounds are not called at all',
      'Dusty Claps',
      numbered(6, 'snare', 'hat', 'kick'),
      'clap',
    ],
    ['has one drum laid over the keys', 'Dusty Kick', [['a.wav', at(31, 21, 60)]], 'kick'],
    [
      'is called something else, whatever its sounds were taken for',
      'Marimba',
      [48, 60, 72].map((key) => [`${key}.wav`, key, like('percussion')]),
      'mallet',
    ],
    [
      'has a snare on each of its keys, and another drum under it',
      'Blue',
      ['Kick.wav', 'Clap.wav', 'Hat.wav'].flatMap((other, i): Laid[] => [
        [`Snare ${i}.wav`, 36 + i],
        [other, 36 + i],
      ]),
      'snare',
    ],
    [
      'has as many sounds that are no drums',
      'Blue',
      pads(['Kick.wav', 'Snare.wav', 'Piano C3.wav', 'Piano G3.wav']),
      'piano',
    ],
  ])('is not what %s', async (_, name, laid, family) => {
    expect((await familyOf(name, laid)).value).toBe(family)
  })

  it('is not what has each of its drums laid over several keys, as no pattern takes it for one', async () => {
    const laid = (...paths: readonly string[]) =>
      paths.map((path, i): Laid => [path, at(38 + 5 * i, 36 + 5 * i, 40 + 5 * i)])
    const three = laid('Kick.wav', 'Snare.wav', 'Hat.wav')
    for (const [name, sounds, family] of [
      ['Blue', three, 'kick'],
      ['Blue Bass', laid('Kick.wav', 'Tom.wav'), 'bass'],
    ] as const) {
      const drums = await made(name, sounds)
      expect(drums.instrument.family.value, name).toBe(family)
      expect(struckBy(drums), name).toBeUndefined()
    }
    // One that sounds the same on all of its keys is struck by its name.
    const same = three.map(([path, keys]): Laid => [path, `${keys} pitch_keytrack=0`])
    const kit = await made('Blue', same)
    expect(kit.instrument.family.value).toBe('kit')
    expect(Object.keys(struckBy(kit) ?? {})).toEqual(['kick', 'snare', 'closed hat'])
  })

  it('is one also where somebody said of most of its drums what they are, and of each the same', async () => {
    const said = [{ by: 'person', family: 'percussion' }] as const
    const laid = pads(['Kick.wav', 'Snare.wav', 'a.wav', 'b.wav', 'c.wav'])
    const { instrument } = await made('Blue', laid)
    const sounds = laid.map(([path], number) =>
      madeSound(path, { number, ...(number > 1 && { corrections: said }) }),
    )
    const whole = {
      name: 'Blue',
      made: 'sfz',
      zones: instrument.zones,
      folder: '',
      sounds,
    } as const
    expect(nameFamily(whole).value).toBe('kit')
  })

  it('is not what has the note of each of its keys on it, whatever it was taken for', async () => {
    // Short notes that are struck are taken for drums, and here each has one key.
    const notes = Array.from({ length: 12 }, (_, i): Laid => [
      ...([`${i}.wav`, 60 + i, { ...like('percussion'), ...note(60.1 + i) }] as const),
    ])
    expect(await familyOf('Blue', notes)).toMatchObject({ value: 'synth', from: 'sound' })
  })
})

// --- What no drum is ---------------------------------------------------------------------

/** Files named by note, each heard at it. */
const set = (path: string, notes: readonly number[], making: Making = {}) =>
  notes.map((value, number) =>
    madeSound(`${path} ${noteName(value)}.wav`, { number, ...making, heard: note(value) }),
  )
const only = (found: readonly LibraryInstrument[]): LibraryInstrument => {
  expect(found).toHaveLength(1)
  return found[0]
}
const OCTAVES = [24, 36, 48, 60, 72, 84, 96, 108]

describe('what is played by its notes over many keys', () => {
  it('is no drum, whatever the word', () => {
    expect(only(findInstruments(set('Waves/Blue Triangle', OCTAVES))).family.value).toBe('synth')
    expect(only(findInstruments(set('Waves/Blue Triangle', [48, 60, 72]))).family.value).toBe(
      'synth',
    )
  })

  it('is none where each key has a recording of its own, or none has a pitch that was heard', () => {
    const keys = Array.from({ length: 49 }, (_, i) => 36 + i)
    expect(only(findInstruments(set('Waves/Blue Triangle', keys))).family.value).toBe('synth')
    // One wave of each is too short for that.
    const waves = OCTAVES.map((value, number) =>
      madeSound(`Waves/Blue Triangle ${noteName(value)}.wav`, { number }),
    )
    expect(only(findInstruments(waves)).family.value).toBe('synth')
  })

  it('is what another word of its name says, or its folder', async () => {
    const named = (path: string, notes = OCTAVES) => only(findInstruments(set(path, notes))).family
    expect(named('Bells/Organ Triangle')).toMatchObject({ value: 'organ', from: 'name' })
    expect(named('Synths/Blue Triangle')).toMatchObject({ value: 'synth', from: 'name' })
    expect(named('Vocals/Tom Long', [48, 55, 62, 69])).toMatchObject({
      ...{ value: 'voice', from: 'name' },
    })
    // So it is in a file of its own.
    const waves = OCTAVES.map((key): Laid => [`${key}.wav`, at(key, key - 5, key + 6), note(key)])
    expect((await familyOf('Organ Triangle', waves)).value).toBe('organ')
    expect((await familyOf('Blue Triangle', waves, 'Choirs/Old')).value).toBe('choir')
  })

  it('is no effect either', () => {
    const laser = only(findInstruments(set('Waves/Synth Laser', OCTAVES)))
    expect(laser.family).toMatchObject({ value: 'synth', from: 'name' })
  })

  it('can be a drum with a pitch, over no more than it has', () => {
    const named = (path: string, notes: readonly number[]) =>
      only(findInstruments(set(path, notes))).family.value
    expect(named('Orchestra/Timpani', [38, 41, 44, 47, 50, 53, 57, 60])).toBe('percussion')
    expect(named('Drums/Roto Tom', [45, 48, 50, 53, 57])).toBe('tom')
    expect(named('Drums/Kick', [24, 26, 28, 29])).toBe('kick')
  })

  it('is a drum where its zones are for many keys of which each has another one', async () => {
    const snares = Array.from({ length: 60 }, (_, i): Laid => [`Snare ${i}.wav`, 36 + i])
    expect((await familyOf('Dusty Snares', snares)).value).toBe('snare')
  })

  it('is what a person says of its sounds all the same', () => {
    const corrections = [{ by: 'person', family: 'tom' }] as const
    const told = only(findInstruments(set('Waves/Blue Organ', OCTAVES, { corrections })))
    expect(told.family).toMatchObject({ value: 'tom', from: 'person' })
  })
})

describe('an upright', () => {
  /** Files named by note, each heard at it, that were all taken for one thing. */
  const upright = (name: string, notes: readonly number[], taken: SoundFamily = 'bass') =>
    only(
      findInstruments(
        notes.map((value, number) =>
          madeSound(`Old/${name} ${noteName(value)}.wav`, {
            ...{ number, heard: { ...note(value), ...like(taken) } },
          }),
        ),
      ),
    )
  /** From here on nothing is said to be so only perhaps. */
  const SURE = 0.6
  const [LAST_OF_A_BASS, FIRST_OVER] = [72, 73]
  const [LAST_UNDER, G1] = [30, 31]

  it('is a piano where it has recordings of higher notes than a bass has', () => {
    const called = upright('Copper Piano', [36, 60, 84]).family
    for (const [name, notes] of [
      ['Copper Upright', [36, 42, 48, 54, 60, 66, 72, 78, 84]],
      ['Copper Upright', [28, 45, 60, FIRST_OVER]],
      ['Copper Uprights', [36, 60, 84]],
    ] as const) {
      const { family, tags } = upright(name, notes)
      expect(family).toMatchObject({ value: 'piano', from: 'name' })
      expect(family.sure).toBeGreaterThan(SURE)
      expect(family.sure).toBeLessThan(called.sure)
      expect(tags).not.toContain('bass')
    }
  })

  it('is a bass where they begin as low as those of one and go no higher', () => {
    for (const notes of [
      [28, 33, 38, 43, 48, 55],
      [LAST_UNDER, 43, 60, LAST_OF_A_BASS],
    ]) {
      const { family, tags } = upright('Copper Upright', notes, 'piano')
      expect(family).toMatchObject({ value: 'bass', from: 'name' })
      expect(family.sure).toBeGreaterThan(SURE)
      expect(tags).not.toContain('piano')
    }
  })

  it('is perhaps what it was taken for, and is tagged as the other, where it can be both', () => {
    const notes = [G1, 43, 60, LAST_OF_A_BASS]
    for (const [taken, value, other] of [
      ['bass', 'bass', 'piano'],
      ['piano', 'piano', 'bass'],
      ['pluck', 'piano', 'bass'],
    ] as const) {
      const { family, tags } = upright('Copper Upright', notes, taken)
      expect(family, taken).toMatchObject({ value, from: 'name' })
      expect(family.sure, taken).toBeLessThan(SURE)
      expect(tags, taken).toContain(other)
      expect(tags, taken).not.toContain(value)
    }
  })

  it('is one by its folder as well', async () => {
    const laid = [36, 48, 60, 72, 84].map((key): Laid => [`${key}.wav`, at(key, key - 5, key + 6)])
    expect((await familyOf('Blue', laid, 'Old/Copper Upright')).value).toBe('piano')
    const either = await made('Blue', laid.slice(0, 4), 'Old/Copper Upright')
    expect(either.instrument.family).toMatchObject({ value: 'piano', from: 'name' })
    expect(either.instrument.tags).toContain('bass')
  })

  it('is what another word says, however far it goes', async () => {
    const far = [36, 48, 60, 72, 84]
    expect(upright('Upright Bass', far, 'piano').family.value).toBe('bass')
    const low = upright('Soft Upright Piano', [28, 33, 38])
    expect(low.family.value).toBe('piano')
    expect(low.tags).not.toContain('bass')
    const drums = far.map((key): Laid => [`${key}.wav`, at(key, key - 5, key + 6), note(key)])
    expect((await familyOf('Upright Drums', drums)).value).not.toBe('piano')
  })

  it('is perhaps the other only where nothing says which, however little sure that is', async () => {
    const laid = [36, 48, 60, 72, 84].map((key): Laid => [`${key}.wav`, at(key, key - 5, key + 6)])
    const [within, beyond] = [laid.slice(0, 4), laid]
    for (const [name, folder, notes, value] of [
      ['Soft Piano', 'Old/Copper Upright', within, 'piano'],
      ['Blue', 'Old Piano/Soft', within, 'piano'],
      ['Blue', 'Upright Bass/Soft', within, 'bass'],
      ['Blue', 'Copper Upright/Flute/Soft', within, 'winds'],
      ['Blue', 'Copper Upright/Soft', beyond, 'piano'],
    ] as const) {
      const { family, tags } = (await made(name, notes, folder)).instrument
      expect(family.value, folder).toBe(value)
      expect(
        tags.filter((tag) => ['piano', 'bass'].includes(tag)),
        folder,
      ).toEqual([])
    }
  })
})

describe('one recording laid over the keys', () => {
  const one = (name: string, heard: Partial<HeardSound>, folder?: string, path = 'a.wav') =>
    familyOf(name, [[path, OVER_ALL, heard]], folder)

  it('is no effect by its name where a note is heard in it and another word says what it is', async () => {
    const boom = note(24)
    expect(await one('Sub Boom', boom)).toMatchObject({ value: 'bass', from: 'name' })
    expect((await one('Blue Boom', boom, 'Basses')).value).toBe('bass')
    // Without a note it is one, and so it is with none of those words.
    expect((await one('Sub Boom', {})).value).toBe('impact')
    expect(await one('Blue Boom', boom)).toMatchObject({ value: 'impact', from: 'name' })
    expect((await one('Blue Boom', { ...boom, ...like('bass', 0.6) })).value).toBe('impact')
  })

  it('is a drum by its name, whatever is heard in it', async () => {
    expect((await one('Dusty Tom', note(45))).value).toBe('tom')
    expect((await one('Dusty Conga', note(57), 'Basses')).value).toBe('percussion')
  })

  it('is neither where that was only guessed, and a note is heard in it', async () => {
    // A tune of more than a minute, taken for a beat since it has one.
    const tune = { ...note(96), ...like('beat', 0.7), seconds: 70 }
    expect(await one('Blue', tune)).toMatchObject({ value: 'synth', from: 'sound' })
    // A note that is heard in one of its two sides is enough, and in one of three layers it is not.
    const layers = [tune, like('beat', 0.7), like('beat', 0.7)].map((heard, i): Laid => [
      ...([`${i}.wav`, OVER_ALL, heard] as const),
    ])
    expect((await familyOf('Blue', layers.slice(0, 2))).value).toBe('synth')
    expect((await familyOf('Blue', layers)).value).toBe('beat')
    expect((await one('Blue', { ...note(60), ...like('riser', 0.25) })).value).toBe('synth')
    expect((await one('Blue', { ...note(60), ...like('pad', 0.45) })).value).toBe('pad')
    // Nor does it lose its notes where nobody knows what it is.
    const nameless = { ...note(60), ...like('unknown', 0) }
    expect(await one('Blue', nameless)).toMatchObject({ value: 'synth', from: 'sound', sure: 0.3 })
    // With no note in it a guess is all there is.
    expect((await one('Blue', like('beat', 0.7))).value).toBe('beat')
    expect((await one('Blue', like('unknown', 0))).value).toBe('unknown')
  })
})

describe('the folder of an instrument', () => {
  const one = (name: string, folder: string, path = 'a.wav', heard = like('pluck')) =>
    familyOf(name, [[path, OVER_ALL, heard]], folder)

  it('says what it is where its name does not', async () => {
    expect(await one('Blue', 'Basses')).toMatchObject({ value: 'bass', from: 'name' })
    expect((await one('Blue', 'Instruments/Old Guitars')).value).toBe('guitar')
    expect((await one('Blue Organ', 'Basses')).value).toBe('organ')
    expect((await one('Blue', '')).value).toBe('pluck')
  })

  it('says less than one that is nearer, and is less sure', async () => {
    const [near, far] = [await one('Blue', 'Guitars/Basses'), await one('Blue', 'Basses/Old/New')]
    expect([near.value, far.value]).toEqual(['bass', 'bass'])
    expect(near.sure).toBeGreaterThan(far.sure)
    expect((await one('Blue Bass', '')).sure).toBeGreaterThan(near.sure)
  })

  it('does not make a place or a mood of what has a note', async () => {
    const noted = { ...like('pluck'), ...note(60) }
    expect((await one('Blue', 'Storm Street', 'a.wav', noted)).value).toBe('pluck')
    expect((await one('Blue', 'Storm Street')).value).toBe('ambience')
  })

  it('says less than the names of its sounds, but not than those of a few of them', async () => {
    expect((await one('Blue', 'Night Music', 'Violin.wav')).value).toBe('strings')
    const few: Laid[] = [...numbered(4, 'pluck'), ['Violin.wav', 40]]
    expect((await familyOf('Blue', few, 'Basses')).value).toBe('bass')
  })

  it('makes of one drum no kit, and of what nobody knows a drum of some kind', async () => {
    const sticks = Array.from({ length: 5 }, (_, i): Laid => [`0${i}.wav`, 75, like('snare', 0.5)])
    expect(await familyOf('Blue', sticks, 'Drum Kit Parts')).toMatchObject({
      ...{ value: 'percussion', from: 'name' },
    })
    // But what has a note over all the keys is no drum for lying beside some.
    expect(
      (await one('Blue', 'Drum Racks', 'a.wav', { ...note(60), ...like('pluck') })).value,
    ).toBe('pluck')
    const kicks = sticks.map(([, key], i): Laid => [`Kick ${i}.wav`, key])
    expect((await familyOf('Blue', kicks, 'Drum Kit Parts')).value).toBe('kick')
  })
})

describe('the family of a set', () => {
  it('is the one that most of its sounds are of', () => {
    const sounds = [48, 55, 60, 67].map((value, number) => ({
      ...madeSound(`Old/Blue ${noteName(value)}.wav`, { number, heard: note(value) }),
      family: { value: number < 3 ? 'bell' : 'pad', from: 'sound', sure: 0.5 } as const,
    }))
    expect(only(findInstruments(sounds)).family).toEqual({
      value: 'bell',
      from: 'sound',
      sure: 0.38,
    })
  })

  it('is as sure as before where nothing of this is at hand', () => {
    const heard = madeHeard({ ...note(60), ...like('pluck', 0.25) })
    const sounds = [48, 55, 60].map((value, number) =>
      madeSound(`Old/Blue ${noteName(value)}.wav`, {
        ...{ number, heard: { ...heard, pitch: { value, sure: 0.9 } } },
      }),
    )
    expect(only(findInstruments(sounds)).family).toEqual({
      value: 'pluck',
      from: 'sound',
      sure: 0.25,
    })
  })
})
