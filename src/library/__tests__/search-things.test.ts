// What is asked for by what it does: a train that is passing, birds that sing, the
// roll of a drum. A thing of the world that no family is named for is a recording
// of that, and not a song about it.

import { describe, expect, it } from 'vitest'
import { searchLibrary, type SearchHit, type SoundQuery } from '../search'
import { findInstruments } from '../sets'
import { type Making, madeSound } from './made-sounds'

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
const loop = (path: string, bpm: number): Made => [
  `${path}.wav`,
  {
    seconds: (8 * 60) / bpm,
    heard: { onsetsSec: [0, 60 / bpm], loop: { value: true, sure: 0.9 } },
  },
]
/** What is struck once. */
const once = (path: string, heard: Making['heard'] = {}): Made => [
  `${path}.wav`,
  { seconds: 0.4, heard: { loop: { value: false, sure: 0.9 }, ...heard } },
]

describe('a thing of the world that no family is named for', () => {
  const library = libraryOf(
    loop('Vocals/My Last Train Alder 90bpm', 90),
    once('Kicks/Train Kick Birch'),
    once('Atmos/Copper Atmos Train Depot'),
    once('FX/Copper FX Train'),
    once('Pads/A Passing Pad'),
  )

  it.each(['train passing', 'passing train', 'a train'])(
    'is a recording of it for "%s" before the music that is called after it',
    (text) => {
      expect(names(library, { text }).slice(0, 4)).toEqual([
        'Copper Atmos Train Depot',
        'Copper FX Train',
        'My Last Train Alder 90bpm',
        'Train Kick Birch',
      ])
    },
  )

  it('is what the word for it says, and not the word for what it does', () => {
    const meets = (name: string) => hit(library, { text: 'train passing' }, name).meets
    expect(meets('Copper FX Train')).toBeGreaterThanOrEqual(0.5)
    expect(meets('A Passing Pad')).toBeLessThan(0.5)
    // A morning does nothing, and neither does a ceiling.
    const mornings = libraryOf(once('One/Frozen Alder'), once('One/Morning Birch'))
    const [one, other] = found(mornings, { text: 'frozen morning' })
    expect(one.meets).toBe(other.meets)
  })

  it.each([
    ['birds singing', 'Copper Birds Alder', 'Copper Singing Birch'],
    ['singing birds in the morning', 'Copper Birds Alder', 'Copper Singing Birch'],
    ['glass breaking', 'Copper Glass Break Alder', 'Copper Break Birch'],
    ['breaking glass', 'Copper Glass Break Alder', 'Copper Break Birch'],
  ])('is what does it for "%s", and nothing else that can', (text, it, other) => {
    const both = libraryOf(once(`One/${other}`), once(`One/${it}`))
    expect(hit(both, { text }, it).meets).toBeGreaterThanOrEqual(0.7)
    expect(hit(both, { text }, other).meets).toBeLessThan(0.5)
  })

  it.each(['glass shattering', 'shattering glass'])(
    'is the glass in "%s", which is no way to sound as "glassy" is',
    (text) => {
      const things = libraryOf(
        ...[1, 2, 3].map((n) => once(`Pads/Copper Pad ${String(n)}`, { brightnessHz: 1000 * n })),
        loop('Vocals/Glass Song Alder 90bpm', 90),
        once('FX/Shattering Birch'),
        once('FX/Copper FX Glass'),
      )
      expect(names(things, { text }).slice(0, 2)).toEqual([
        'Copper FX Glass',
        'Glass Song Alder 90bpm',
      ])
      expect(hit(things, { text }, 'Copper FX Glass').meets).toBeGreaterThanOrEqual(0.5)
      expect(hit(things, { text }, 'Shattering Birch').meets).toBeLessThan(0.5)
      // The brightest of the pads is glassy, and no glass.
      expect(hit(things, { text }, 'Copper Pad 3').meets).toBe(0)
      // Of a pad it is what that is like, in either word.
      for (const word of ['glassy', 'glass']) {
        const { why } = hit(things, { text: `${word} pad` }, 'Copper Pad 3')
        expect(why).toContain(`${word}: brighter than most of its kind`)
      }
    },
  )

  it('is no kind of music', () => {
    const music = libraryOf(once('Kicks/Techno Kick Alder'), once('FX/Techno Zap Birch'))
    expect(names(music, { text: 'techno' })[0]).toBe('Techno Kick Alder')
  })
})

/** Words for what is heard of a thing, each with the name of a sound that is that. */
const HEARD = (
  'hissing Hiss, scraping Scrape, rattling Rattle, creaking Creak, squeaking Squeak, dripping Drip, ' +
  'crackling Crackle, buzzing Buzz, humming Hum, rumbling Rumble, ticking Tick, clicking Click, ' +
  'clinking Clink, clanging Clang, jingling Jingle, tapping Tap, knocking Knock, banging Bang, ' +
  'thudding Thud, splashing Splash, bubbling Bubble, pouring Pour, sizzling Sizzle, rustling Rustle, ' +
  'whistling Whistle, howling Howl, roaring Roar, chirping Chirp, croaking Croak, screeching Screech, ' +
  'snapping Snap, cracking Crack, crunching Crunch, beeping Beep'
)
  .split(', ')
  .map((pair) => pair.split(' '))

describe('what is heard of a thing', () => {
  it.each(HEARD)('goes for it as well where that is %s, and comes after it', (word, noise) => {
    const both = libraryOf(once(`One/${noise} Birch`), once('One/Copper Lantern Cedar'))
    const hits = found(both, { text: `lantern ${word}` })
    expect(hits.map(({ entry }) => entry.name)).toEqual(['Copper Lantern Cedar', `${noise} Birch`])
    for (const { meets } of hits) {
      expect(meets).toBeGreaterThanOrEqual(0.5)
      expect(meets).toBeLessThan(0.7)
    }
  })

  it('is the very thing where the thing itself does it', () => {
    const metals = libraryOf(
      once('Percussion/Slow Scrape Alder'),
      once('FX/Copper Metal Birch'),
      once('FX/Metal Scrape Cedar'),
      once('Kicks/Plain Kick Dogwood'),
    )
    const [both, metal, scrape, kick] = found(metals, { text: 'metal scraping' })
    expect([both, metal, scrape].map(({ entry }) => entry.name)).toEqual([
      'Metal Scrape Cedar',
      'Copper Metal Birch',
      'Slow Scrape Alder',
    ])
    expect(both.meets).toBe(1)
    expect(kick.meets).toBe(0)
  })

  it.each([
    ['growling', 'Bass/Growl Bass Birch'],
    ['popping', 'Synths/Pop Synth Birch'],
  ])('is no music that is called so too: %s', (word, path) => {
    const other = libraryOf(once(path), once('One/Copper Lantern Cedar'))
    expect(found(other, { text: `lantern ${word}` })[1].meets).toBeLessThan(0.5)
  })

  it('is as much as any other word where no thing is named', () => {
    const two = libraryOf(once('One/Warm Alder'), once('One/Hiss Birch'))
    const [one, other] = found(two, { text: 'something warm and hissing' })
    expect(one.meets).toBe(other.meets)
  })
})

describe('what a sound does, and what it is made of', () => {
  it('are both looked for where one word names the two of them', () => {
    const drops = libraryOf(once('FX/Copper Drop Alder'), once('FX/Sub Drop Birch'))
    expect(names(drops, { text: 'sub drop' })).toEqual(['Sub Drop Birch', 'Copper Drop Alder'])
    const crashes = libraryOf(
      once('FX/Riser Alder'),
      once('FX/Riser Reverse Birch'),
      once('FX/Reverse Cymbal Cedar'),
    )
    const [first, second, third] = found(crashes, { text: 'reverse cymbal' })
    expect(first.entry.name).toBe('Reverse Cymbal Cedar')
    expect(second.entry.name).toBe('Riser Reverse Birch')
    expect(third.meets).toBeLessThan(0.7)
  })

  it('are both looked for where a word of their own names each', () => {
    const sweeps = libraryOf(once('FX/Alder Sweep Up'), once('FX/Noise Sweep Up Birch'))
    expect(names(sweeps, { text: 'white noise sweep up' })).toEqual([
      'Noise Sweep Up Birch',
      'Alder Sweep Up',
    ])
  })

  it('are one in the roll of a drum, which builds up', () => {
    const library = libraryOf(
      once('FX/Uplifter Alder'),
      once('Snares/Snare Birch'),
      once('Snares/Snare Roll Cedar'),
      once('FX/Snare Build Up Dogwood'),
      once('Kicks/Kick Building Site Elm'),
    )
    expect(names(library, { text: 'snare roll build up' }).slice(0, 3)).toEqual([
      'Snare Build Up Dogwood',
      'Snare Roll Cedar',
      'Uplifter Alder',
    ])
    const meets = (name: string) => hit(library, { text: 'snare roll build up' }, name).meets
    expect(meets('Snare Roll Cedar')).toBeGreaterThan(meets('Uplifter Alder'))
    expect(meets('Kick Building Site Elm')).toBeLessThan(0.5)
  })
})
