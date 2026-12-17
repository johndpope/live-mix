// What each word of a request counts for beside the others, once it is read: the thing itself,
// what that does and is like, how it is played, and whether it goes on. And all of them together,
// where they are what a sound is called.

import { describe, expect, it } from 'vitest'
import { noteName } from '../entry'
import { searchLibrary, type SearchHit, type SoundQuery } from '../search'
import { findInstruments } from '../sets'
import { type LibrarySound } from '../types'
import { type Making, madeSound } from './made-sounds'

type Made = readonly [path: string, making?: Making, over?: Partial<LibrarySound>]

function libraryOf(...made: readonly Made[]) {
  const sounds = made.map(([path, making, over], number) => ({
    ...madeSound(path, { number, ...making }),
    ...over,
  }))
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
const loop = (path: string, bpm: number): Made => [
  `${path}.wav`,
  {
    seconds: (8 * 60) / bpm,
    heard: { onsetsSec: [0, 60 / bpm], loop: { value: true, sure: 0.9 } },
  },
]
/** What is struck once. */
const once = (path: string): [path: string, making: Making] => [
  `${path}.wav`,
  { seconds: 0.4, heard: { loop: { value: false, sure: 0.9 } } },
]
/** What was played through once, and is no loop. */
const phrase = (path: string): Made => [
  `${path}.wav`,
  { seconds: 6, heard: { onsetsSec: [0, 0.8, 1.9, 2.7, 4.1], loop: { value: false, sure: 0.7 } } },
]

/** From here on it is the very thing, and under a half it is none. */
const VERY = 0.7
const WELL = 0.5

describe('what a thing does', () => {
  it.each([...['morning', 'evening', 'lightning', 'ceiling', 'wedding'], ...['spring', 'king']])(
    'is not said by "%s", which is a thing itself',
    (word) => {
      const library = libraryOf(once('One/Frozen Alder'), once(`One/Slow ${word}`))
      const [one, other] = found(library, { text: `frozen ${word}` })
      expect(one.meets).toBe(other.meets)
    },
  )

  it('counts for as much as what it is like, and for more where that is all that is said', () => {
    for (const thing of ['Door', 'Kick', 'Drums']) {
      const two = libraryOf(once(`One/Old ${thing} Alder`), once(`One/Rattling ${thing} Birch`))
      const [one, other] = found(two, { text: `an old ${thing} rattling` })
      expect(one.score, thing).toBe(other.score)
    }
    const library = libraryOf(once('One/Dusty Alder'), once('One/Rattling Birch'))
    expect(names(library, { text: 'dusty rattling' })[0]).toBe('Rattling Birch')
  })
})

describe('what a thing is like', () => {
  it('is met best by the word for it, though another is surer to be the thing', () => {
    const as = (sure: number): Partial<LibrarySound> => ({
      family: { value: 'strings', from: 'name', sure },
    })
    const library = libraryOf(
      [...once('Strings/Lonely Strings Alder'), as(0.92)],
      [...once('Strings/Sad Alder'), as(0.7)],
    )
    expect(names(library, { text: 'sad strings' })).toEqual(['Sad Alder', 'Lonely Strings Alder'])
  })
})

describe('a thing of the world that no family is named for', () => {
  const library = libraryOf(
    once('FX/Copper FX Passing'),
    loop('Vocals/My Last Train Alder 90bpm', 90),
    once('Kicks/Dusty Train Kick Birch'),
    once('FX/Slow FX Train'),
    once('Atmos/Slow Atmos Train Depot'),
  )

  it('is what was recorded of it, then what is called after it, and not what does the same', () => {
    expect(names(library, { text: 'train passing' })).toEqual([
      'Slow Atmos Train Depot',
      'Slow FX Train',
      'Dusty Train Kick Birch',
      'My Last Train Alder 90bpm',
      'Copper FX Passing',
    ])
  })

  it('is no number', () => {
    const numbered = libraryOf(once('FX/Copper FX 7'), once('Vocals/My Last Train Alder'))
    const [one, other] = found(numbered, { text: 'train 7' })
    expect(one.score).toBe(other.score)
  })

  it('comes after a drum, or any of them, where that is what is asked for', () => {
    const drums = libraryOf(once('FX/Copper FX Train'), once('Kicks/Kick Alder'))
    for (const text of ['a kick like a train', 'train drums']) {
      expect(names(drums, { text })[0], text).toBe('Kick Alder')
    }
  })
})

describe('the word for all of a kind', () => {
  it('is met by each of them, whatever else is said', () => {
    const library = libraryOf(once('Foley/Door Alder'), once('Pads/Soft Pad Birch'))
    expect(hit(library, { text: 'soft foley' }, 'Door Alder').meets).toBeGreaterThan(0.9)
    expect(hit(library, { text: 'soft foley' }, 'Soft Pad Birch').meets).toBeLessThan(WELL)
  })

  it.each([
    ['granular texture', 'Granular Texture Alder', 'Texture Birch'],
    ['static noise', 'Static Noise Alder', 'White Noise Birch'],
  ])('is met by any of them in "%s", which are all much alike', (text, it, other) => {
    const library = libraryOf(once(`One/${other}`), once(`One/${it}`))
    expect(hit(library, { text }, it).meets).toBeGreaterThanOrEqual(VERY)
    const { meets } = hit(library, { text }, other)
    expect(meets).toBeGreaterThanOrEqual(WELL)
    expect(meets).toBeLessThan(VERY)
    // Without that word nothing but the kind is asked for.
    const [kind] = text.split(' ')
    expect(hit(library, { text: kind }, other).meets).toBeLessThan(WELL)
  })

  it.each([
    ['rain ambience', 'Rain Ambience Alder', 'Ambience Birch'],
    ['door foley', 'Foley Door Alder', 'Foley Coin Birch'],
    ['siren effect', 'Siren Effect Alder', 'Laser Effect Birch'],
  ])('makes no other thing of the world the one in "%s"', (text, it, other) => {
    const library = libraryOf(once(`One/${other}`), once(`One/${it}`))
    expect(hit(library, { text }, it).meets).toBeGreaterThanOrEqual(VERY)
    expect(hit(library, { text }, other).meets).toBeLessThan(WELL)
  })

  it('is what is said to be missing, with the kind, where there is only what is played so', () => {
    const library = libraryOf(once('Stabs/Stab Alder'))
    const unused = (text: string) => searchLibrary(library, { text }).unused
    expect(unused('organ stab')).toEqual(['organ'])
    expect(unused('rhodes keys stab')).toEqual(['keys', 'electric piano'])
    const organs = libraryOf(once('Organs/Organ Birch'))
    expect(searchLibrary(organs, { text: 'organ stab' }).unused).toEqual(['stab'])
  })
})

describe('how it is played', () => {
  it('takes nothing off the thing where that is a way to play itself, or where it is a chord', () => {
    const library = libraryOf(once('One/Pluck Alder'), once('One/Piano Birch'), once('One/Stab'))
    const meets = (text: string, name: string) => hit(library, { text }, name).meets
    expect(meets('pluck lead', 'Pluck Alder')).toBe(meets('pluck', 'Pluck Alder'))
    expect(meets('piano chord', 'Piano Birch')).toBe(meets('piano', 'Piano Birch'))
    expect(meets('piano chord', 'Stab')).toBeLessThan(WELL)
  })

  it('is counted once, with the instrument, however it is written', () => {
    const library = libraryOf(once('One/Guitar Alder'), once('One/Synth Pluck Birch'))
    for (const text of ['guitar pluck', 'guitar plucks']) {
      const [guitar, other] = found(library, { text })
      expect(guitar.entry.name, text).toBe('Guitar Alder')
      expect(guitar.meets, text).toBeGreaterThanOrEqual(VERY)
      // Nothing is taken off or added by the word itself.
      expect(other.score / guitar.score, text).toBeCloseTo(other.meets / guitar.meets, 2)
    }
  })

  it('counts for as much as what it is like where it is said by a lick or a riff', () => {
    const library = libraryOf(
      loop('One/Dusty Trumpet Alder', 90),
      loop('One/Trumpet Lick Birch', 90),
    )
    const [one, other] = found(library, { text: 'dusty trumpet lick' })
    expect(one.score).toBe(other.score)
  })

  it('counts for more than a loop that has to be changed by a twelfth', () => {
    const library = libraryOf(
      loop('One/Guitar Alder 90bpm', 90),
      loop('One/Guitar Pluck Birch 83bpm', 83),
    )
    const query = { text: 'guitar pluck', piece: { bpm: 90 } }
    expect(names(library, query)[0]).toBe('Guitar Pluck Birch 83bpm')
  })
})

describe('whether it goes on', () => {
  it('counts for as much as what it is, and for more than two words for what it is like', () => {
    const library = libraryOf(once('Cellos/Slow Dark Cello Alder'), loop('Cellos/Cello Birch', 90))
    expect(names(library, { text: 'slow dark cello loop' })[0]).toBe('Cello Birch')
  })

  it('makes a pluck of a guitar no loop of it, and leaves the organ that goes on an organ', () => {
    const library = libraryOf(
      once('Guitars/Guitar Pluck Alder'),
      loop('Guitars/Guitar Birch 90bpm', 90),
      loop('Organs/Organ Cedar 90bpm', 90),
    )
    const pluck = hit(library, { text: 'guitar pluck loop' }, 'Guitar Pluck Alder').meets
    expect(pluck).toBeGreaterThanOrEqual(WELL)
    expect(pluck).toBeLessThan(VERY)
    expect(names(library, { text: 'guitar pluck loop' })[0]).toBe('Guitar Birch 90bpm')
    // That it is struck once is said with the organ, by its stab.
    const organ = hit(library, { text: 'organ stab' }, 'Organ Cedar 90bpm').meets
    expect(organ).toBeGreaterThanOrEqual(VERY)
  })

  it.each([
    ['what it is', { family: 0.79, loop: 0.9 }],
    ['that it goes on', { family: 0.92, loop: 0.65 }],
  ])('leaves it to the tempo which of two loops is first, however sure %s is', (_, sure) => {
    const labelled = (path: string, bpm: number, known: typeof sure): Made => {
      const [file, making] = loop(path, bpm)
      const over: Partial<LibrarySound> = {
        family: { value: 'percussion', from: 'name', sure: known.family },
        loop: { value: true, from: 'name', sure: known.loop },
      }
      return [file, making, over]
    }
    const library = libraryOf(
      labelled('One/Conga Alder 98bpm', 98, { family: 0.92, loop: 0.9 }),
      labelled('One/Conga Birch 100bpm', 100, sure),
    )
    expect(names(library, { text: 'percussion loop 100 bpm' })[0]).toBe('Conga Birch 100bpm')
  })

  it('is what is called a lick as well, however short, and no chord that lies among them', () => {
    const struck = (path: string, onsetsSec: readonly number[]): Made => [
      `${path}.wav`,
      { seconds: 1.6, heard: { onsetsSec, loop: { value: false, sure: 0.9 } } },
    ]
    const library = libraryOf(
      once('One/Guitar Alder'),
      loop('One/Guitar Birch 90bpm', 90),
      struck('One/Guitar Lick Cedar', [0]),
      struck('Guitar Licks/Guitar Dogwood', [0, 0.4, 0.9]),
      struck('Guitar Licks/Guitar Elm', [0]),
      loop('Guitar Licks/Guitar Fir 90bpm', 90),
    )
    const hits = found(library, { text: 'guitar lick' })
    expect(hits.map(({ entry }) => entry.name)).toEqual([
      ...['Guitar Fir 90bpm', 'Guitar Dogwood', 'Guitar Lick Cedar'],
      ...['Guitar Birch 90bpm', 'Guitar Elm', 'Guitar Alder'],
    ])
    const [round, , short] = hits
    expect(short.meets).toBeGreaterThanOrEqual(VERY)
    expect(round.why).toContain('a loop')
    expect(short.why).not.toContain('a loop')
    expect(short.why).toContain('named lick')
  })

  it('makes no one-shot of a loop that is called a lick', () => {
    const library = libraryOf(
      loop('One/Guitar Lick Alder 90bpm', 90),
      once('One/Guitar Lick Birch'),
    )
    const [struck, round] = found(library, { text: 'guitar lick, one shot' })
    expect(struck).toMatchObject({ entry: { name: 'Guitar Lick Birch' }, meets: 0.968 })
    expect(round.meets).toBeLessThan(VERY)
  })

  it('is all there is to go by beside what it is like, where no thing is named', () => {
    const library = libraryOf(once('One/Dusty Alder'), loop('One/Dusty Birch 90bpm', 90))
    expect(hit(library, { text: 'dusty loop' }, 'Dusty Alder').meets).toBeLessThan(WELL)
    expect(hit(library, { text: 'dusty loop' }, 'Dusty Birch 90bpm').meets).toBeGreaterThan(VERY)
    // A pattern is whatever goes on, and no thing that there is none of.
    expect(hit(library, { text: 'dusty pattern' }, 'Dusty Alder').meets).toBeLessThan(WELL)
    expect(hit(library, { text: 'dusty pattern' }, 'Dusty Birch 90bpm').meets).toBeGreaterThan(VERY)
  })

  it('is not enough where a thing is named that there is none of, and still says what is nearest', () => {
    const library = libraryOf(once('Winds/Flute Alder'), loop('One/Copper Birch 90bpm', 90))
    for (const [text, name] of [
      ['cannon shot', 'Flute Alder'],
      ['a cannon loop', 'Copper Birch 90bpm'],
    ]) {
      const { meets } = hit(library, { text }, name)
      expect(meets, text).toBeGreaterThan(0)
      expect(meets, text).toBeLessThan(WELL)
    }
    // A thing that there is one of is that thing, and more so where it goes on as was asked.
    const meets = (text: string) => hit(library, { text }, 'Copper Birch 90bpm').meets
    expect(meets('a copper shot')).toBeGreaterThanOrEqual(WELL)
    expect(meets('a copper shot')).toBeLessThan(VERY)
    expect(meets('a copper loop')).toBeGreaterThanOrEqual(VERY)
  })

  it('is no loop where a loop has to be, and was only played through', () => {
    const library = libraryOf(phrase('One/Flute Alder'), loop('One/Flute Birch 90bpm', 90))
    expect(names(library, { loop: true })).toEqual(['Flute Birch 90bpm'])
    expect(names(library, { loop: false })).toEqual(['Flute Alder'])
  })
})

describe('what builds up', () => {
  it('is any riser, whatever else but a drum is named with it', () => {
    const library = libraryOf(once('FX/Uplifter Alder'), once('FX/Build Up Birch'))
    for (const text of ['synth build up', 'vocal build up']) {
      expect(hit(library, { text }, 'Uplifter Alder').meets, text).toBeGreaterThanOrEqual(VERY)
    }
  })
})

describe('another that it is to be like', () => {
  it('says which of the things that are named, and not that it is one', () => {
    const library = libraryOf(once('Foley/Door Alder'), once('Field/Rain Birch'))
    const [door] = found(library, { named: 'Door Alder' })
    const rain = hit(library, { like: door.entry.id, text: 'rain' }, 'Rain Birch')
    expect(rain.meets).toBeGreaterThan(0.9)
  })
})

describe('the name of a sound', () => {
  const NAME = 'ab_118_Lantern_Drums__Kick_Snare_'
  const library = libraryOf(
    loop(`Breaks/${NAME}`, 118),
    loop('Breaks/ab_118_Lantern_Drums__Full_', 118),
    once('Snares/Snare Alder'),
  )
  const meets = (text: string, path: string): number =>
    found(libraryOf(loop(path, 100)), { text })[0].meets

  it('asks for what is called so, whatever that is', () => {
    for (const text of ['lantern drums kick snare', 'Kick Snare Lantern', `${NAME}.wav`]) {
      expect(hit(library, { text }, NAME).meets, text).toBe(1)
      expect(hit(library, { text }, 'ab_118_Lantern_Drums__Full_').meets).toBeLessThan(VERY)
    }
    // Without its name it only goes for a snare.
    expect(hit(library, { text: 'snare' }, NAME).meets).toBeLessThan(VERY)
  })

  it('is met before all that is more of what its words say', () => {
    const loops = libraryOf(
      loop('Loops/ab_drum_loop_alder_full_100', 100),
      loop('Loops/ab_drum_loop_lantern_kick_100', 100),
    )
    const [first, second] = found(loops, { text: 'lantern drum loop' })
    expect(first.entry).toMatchObject({
      ...{ name: 'ab_drum_loop_lantern_kick_100', family: { value: 'kick' } },
    })
    expect(second.entry.family.value).toBe('beat')
  })

  it('has three words, and one that says nothing of any sound', () => {
    expect(meets('lantern bass loop', 'Lantern Bass Drum Loop')).toBe(1)
    expect(meets('thunder passing', 'Passing Thunder Hat')).toBeLessThan(WELL)
    const saying = ['warm', 'vinyl', 'house', 'closed', 'phrase', 'minor', 'Emin']
    for (const word of [...saying, 'xy', '312']) {
      expect(meets(`${word} bass loop`, `${word} Bass Drum Loop`), word).toBeLessThan(VERY)
    }
  })

  it('may be of any words where it is the whole of it', () => {
    expect(meets('breakbeat dark rimshot', 'Breakbeat_Dark_Rimshot')).toBe(1)
    expect(meets('breakbeat dark rimshot', 'Breakbeat_Dark_Rimshot_Alder')).toBeLessThan(VERY)
  })

  it('is met by whole words of the name itself, and with what it says is missing', () => {
    expect(meets('lantern hats no kick', 'Lantern Drums Hats No Kick')).toBe(1)
    expect(meets('lantern hat loop', 'Lantern Chatter Loop')).toBeLessThan(WELL)
    expect(meets('lantern bass loop', 'Lantern/Bass Drum Loop')).toBeLessThan(VERY)
  })

  it('makes nothing of what is silent', () => {
    const heard = { silent: true, lufs: null, loudestDb: null, brightnessHz: null }
    const silent = libraryOf(['Lantern Bass Loop.wav', { heard }])
    expect(found(silent, { text: 'lantern bass loop' })[0].meets).toBe(0)
  })
})

describe('an instrument and a recording that are as good as each other', () => {
  it('come in that order, whatever they are called', () => {
    const notes = [60, 64, 67, 72].map((midi): Made => [
      `Zinc Flute/Zinc Flute ${noteName(midi)}.wav`,
      { seconds: 2, heard: { pitch: { value: midi, sure: 0.9 } } },
    ])
    const library = libraryOf(once('One/Alder Flute'), ...notes)
    const [first, second] = found(library, { text: 'flute' })
    expect([first.entry.type, first.entry.name]).toEqual(['instrument', 'Zinc Flute'])
    expect(second.entry.name).toBe('Alder Flute')
    expect(second.score).toBe(first.score)
  })
})
