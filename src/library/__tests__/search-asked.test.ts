// What somebody who makes music asks for beside the thing itself: that it goes on
// or is struck once, the tempo and the key of the piece it is for, and the
// instrument before the way it is played. Folders say as much of a sound as its
// name does, or nearly.

import { describe, expect, it } from 'vitest'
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

const G_MINOR: SoundKey = { root: 7, mode: 'minor' }

describe('a folder that has the words', () => {
  const library = libraryOf(
    loop('Copper/River Breaks/164 BPM/164_Dusty_01', 164),
    loop('Copper/River Breaks/164 BPM/162_Breakbeat_Slow', 162),
    loop('Silver/Break Loops/Break_Alder_82bpm', 82),
    loop('Silver/Break Loops/Break_Birch_81bpm', 81),
    loop('Silver/Break Loops/Break_Cedar_165bpm', 165),
  )

  it('is as good as a name that has them, whatever else lies between the two', () => {
    const breaks = names(library, { text: 'river break', piece: { bpm: 164 } })
    expect(breaks.slice(0, 2).sort()).toEqual(['162_Breakbeat_Slow', '164_Dusty_01'])
    expect(breaks.slice(2)).toEqual([
      'Break_Cedar_165bpm',
      'Break_Alder_82bpm',
      'Break_Birch_81bpm',
    ])
  })

  it('says which of a kind it holds, where a name says no more than the kind', () => {
    const hats = libraryOf(
      once('Copper/Hats/HH_Alder'),
      once('Copper/Closed Hats/HH_Birch'),
      once('Copper/Hats/HH_Cedar_Closed'),
    )
    const query = { text: 'closed hat' }
    expect(names(hats, query)).toEqual(['HH_Cedar_Closed', 'HH_Birch', 'HH_Alder'])
    const [named, inFolder, neither] = found(hats, query).map(({ score }) => score)
    expect(inFolder / named).toBeGreaterThan(0.9)
    expect(neither / named).toBeLessThan(0.75)
    expect(hit(hats, query, 'HH_Birch').why).toEqual(['hat', 'in a folder called closed'])
  })

  it('makes no recording of the rain of a piano that lies in it', () => {
    const rain = libraryOf(once('Rain Songs/Piano Alder C3'), once('Field/Rain Birch'))
    expect(hit(rain, { text: 'rain' }, 'Piano Alder C3').meets).toBeLessThan(0.5)
  })
})

describe('a tempo that is asked for', () => {
  it('is met best by itself, then near by, and at half or double before what is far off', () => {
    const library = libraryOf(
      loop('Loops/Break Alder 85bpm', 85),
      loop('Loops/Break Birch 170bpm', 170),
      loop('Loops/Break Cedar 160bpm', 160),
      loop('Loops/Break Dogwood 136bpm', 136),
    )
    expect(names(library, { text: 'break', piece: { bpm: 170 } })).toEqual([
      'Break Birch 170bpm',
      'Break Cedar 160bpm',
      'Break Alder 85bpm',
      'Break Dogwood 136bpm',
    ])
  })

  it('counts for more than a mood, and so does a key', () => {
    const library = libraryOf(
      loop('Cellos/Cello Dark Alder 70bpm Bmin', 70),
      loop('Cellos/Cello Birch 86bpm Gmin', 86),
      loop('Cellos/Cello Cedar 86bpm Bbmaj', 86),
    )
    const query = { text: 'dark cello', piece: { bpm: 86, key: G_MINOR } }
    expect(names(library, query)).toEqual([
      'Cello Birch 86bpm Gmin',
      'Cello Cedar 86bpm Bbmaj',
      'Cello Dark Alder 70bpm Bmin',
    ])
    // Without a piece the mood is all there is to go by.
    expect(names(library, { text: 'dark cello' })[0]).toBe('Cello Dark Alder 70bpm Bmin')
  })
})

describe('something that goes on', () => {
  const library = libraryOf(
    once('Hats/Closed Hat Alder'),
    once('Hats/Closed Hat Birch'),
    loop('Hat Loops/Hat Cedar 110bpm', 110),
    loop('Hat Loops/Hat Dogwood 123bpm', 123),
    loop('Shaker Loops/Shaker Elm 123bpm', 123),
  )

  it.each(['loop', 'loops', 'groove', 'phrase', 'lick', 'riff', 'pattern'])(
    'is meant by a "%s", and comes before the single ones of its kind and those before others',
    (word) => {
      expect(names(library, { text: `closed hat ${word}`, piece: { bpm: 123 } })).toEqual([
        'Hat Dogwood 123bpm',
        'Hat Cedar 110bpm',
        'Closed Hat Alder',
        'Closed Hat Birch',
        'Shaker Elm 123bpm',
      ])
    },
  )

  it('leaves the single ones to be found where there is no other, as what only goes for it', () => {
    const single = libraryOf(once('Hats/Closed Hat Alder'), loop('Loops/Shaker Elm 123bpm', 123))
    const [first] = found(single, { text: 'closed hat loop' })
    expect(first.entry.name).toBe('Closed Hat Alder')
    expect(first.meets).toBeGreaterThanOrEqual(0.5)
    expect(first.meets).toBeLessThan(0.7)
    expect(found(single, { text: 'closed hat' })[0].meets).toBeGreaterThan(0.9)
  })

  it('comes before a plucked note that is in the mood, and is in the key', () => {
    const cellos = libraryOf(
      once('Cellos/Slow Dark Cello Pluck Alder D'),
      loop('Cellos/Cello Birch 86bpm Gmin', 86),
      loop('Cellos/Cello Cedar 80bpm Amin', 80),
    )
    const query = { text: 'slow dark cello phrase', piece: { bpm: 86, key: G_MINOR } }
    expect(names(cellos, query)).toEqual([
      'Cello Birch 86bpm Gmin',
      'Cello Cedar 80bpm Amin',
      'Slow Dark Cello Pluck Alder D',
    ])
  })

  it('may be a phrase that was played through once, after what goes round', () => {
    const sung: Making['heard'] = {
      ...{ seconds: 6, onsetsSec: [0, 0.8, 1.9, 2.7, 4.1] },
      loop: { value: false, sure: 0.7 },
    }
    const voices = libraryOf(
      once('Vocals/Vocal Alder'),
      ['Vocals/Vocal Birch.wav', { seconds: 6, heard: sung }],
      loop('Vocal Loops/Vocal Cedar 90bpm', 90),
    )
    expect(names(voices, { text: 'vocal phrase' })).toEqual([
      'Vocal Cedar 90bpm',
      'Vocal Birch',
      'Vocal Alder',
    ])
    expect(hit(voices, { text: 'vocal phrase' }, 'Vocal Birch').why).toEqual([
      'voice',
      'goes on for a while',
    ])
  })
})

describe('something that is struck once', () => {
  const library = libraryOf(
    loop('Brass Loops/Brass Alder 110bpm', 110),
    once('Brass/Brass Birch'),
    once('Drums/Tom Cedar'),
  )

  it.each(['one shot', 'hit', 'single', 'stab'])('is meant by a "%s"', (word) => {
    expect(names(library, { text: `brass ${word}` }).slice(0, 2)).toEqual([
      'Brass Birch',
      'Brass Alder 110bpm',
    ])
    expect(searchLibrary(library, { text: 'single brass' }).unused).toEqual([])
  })

  it('makes a loop of the very thing no more than what goes for it', () => {
    const basses = libraryOf(
      loop('Bass Loops/Sub Alder 120bpm', 120),
      once('Bass/Bass Birch C1'),
      once('Bass/Sub Cedar C1'),
    )
    const meets = (name: string) => hit(basses, { text: 'sub bass one shot' }, name).meets
    expect(meets('Sub Cedar C1')).toBeGreaterThan(0.9)
    for (const name of ['Sub Alder 120bpm', 'Bass Birch C1']) {
      expect(meets(name)).toBeGreaterThanOrEqual(0.5)
      expect(meets(name)).toBeLessThan(0.7)
    }
  })

  it('comes before what lasts for seconds and nobody called a loop, where no loop is wanted as well', () => {
    const hats = libraryOf(
      ...Array.from({ length: 20 }, (_, i) =>
        once(`Hats/Hat Alder ${i + 1}`, { tailSec: 0.1 + 0.02 * i }),
      ),
      ...['Birch', 'Cedar'].map((name): Made => [
        `Hats/Hat ${name}.wav`,
        { seconds: 6, heard: { tailSec: 1, loop: { value: false, sure: 0.6 } } },
      ]),
    )
    const first = (query: SoundQuery) => names(hats, { text: 'open hat', ...query }).slice(0, 4)
    expect(first({})).toEqual(['Hat Alder 20', 'Hat Alder 19', 'Hat Alder 18', 'Hat Alder 17'])
    expect(first({ loop: false })).toEqual(first({}))
  })

  it('is not meant where a loop of them is', () => {
    expect(names(library, { text: 'brass stab loop' })[0]).toBe('Brass Alder 110bpm')
  })
})

describe('an instrument and the way it is played', () => {
  const library = libraryOf(
    once('Stabs/Chord Stab Alder'),
    once('Organs/Organ Birch C3'),
    once('Organs/Organ Stab Cedar'),
    once('Keys/Tonewheel Dogwood'),
    once('Kicks/Kick Elm'),
  )

  it('are both met first, then the instrument, and then what is played so by another', () => {
    const hits = found(library, { text: 'organ chord stab' })
    expect(hits.map(({ entry }) => entry.name)).toEqual([
      'Organ Stab Cedar',
      'Organ Birch C3',
      'Tonewheel Dogwood',
      'Chord Stab Alder',
      'Kick Elm',
    ])
    // The very thing is over .7, and what goes for it where there is no more of that over a half.
    for (const { meets } of hits.slice(0, 3)) expect(meets).toBeGreaterThanOrEqual(0.7)
    expect(hits[3].meets).toBeGreaterThanOrEqual(0.5)
    expect(hits[3].meets).toBeLessThan(0.7)
    expect(hits[4].meets).toBeLessThan(0.5)
  })

  it.each(['guitar pluck', 'vocal lead', 'string pad', 'brass stab', 'keys stab', 'mallet pluck'])(
    'are looked for in that order in "%s", whichever word comes first',
    (text) => {
      const [instrument, role] = text.split(' ')
      const both = `Copper ${text} Alder`
      const others = libraryOf(
        once(`One/Slow ${role} Birch`),
        once(`Two/Slow ${instrument} Cedar`),
        once(`Three/${both}`),
      )
      const order = [both, `Slow ${instrument} Cedar`, `Slow ${role} Birch`]
      expect(names(others, { text })).toEqual(order)
      expect(names(others, { text: `${role} of a ${instrument}` })).toEqual(order)
    },
  )

  it('are met together before one of the two that is more like what else is said of it', () => {
    const strings = libraryOf(
      loop('Strings/Dusty String Alder 90bpm', 90),
      loop('Strings/String Pad Birch 90bpm', 90),
      loop('Pads/Dusty Pad Cedar 90bpm', 90),
    )
    expect(names(strings, { text: 'dusty string pad' })).toEqual([
      'String Pad Birch 90bpm',
      'Dusty String Alder 90bpm',
      'Dusty Pad Cedar 90bpm',
    ])
  })

  it('are the very thing together though nobody says which of that instrument it is', () => {
    const voices = libraryOf(once('Vocals/Female Vocal Alder'), once('Vocals/Vocal Pad Birch'))
    const [first] = found(voices, { text: 'female vocal pad' })
    expect(first.entry.name).toBe('Vocal Pad Birch')
    expect(first.meets).toBeGreaterThanOrEqual(0.7)
    // A piano is no kind of electric piano, however it is played.
    const keys = libraryOf(once('One/Piano Stab Alder'), once('One/Electric Piano Birch'))
    const meets = (name: string) => hit(keys, { text: 'electric piano stab' }, name).meets
    expect(meets('Electric Piano Birch')).toBeGreaterThanOrEqual(0.7)
    expect(meets('Piano Stab Alder')).toBeLessThan(0.7)
  })

  it('are met first by what is called by the word for that, where it says more than the family', () => {
    const organs = libraryOf(
      loop('Organs/Organ Alder Pad 90bpm', 90),
      loop('Organs/Organ Birch Drone 90bpm', 90),
    )
    for (const text of ['organ drone', 'organ drones']) {
      expect(names(organs, { text })).toEqual(['Organ Birch Drone 90bpm', 'Organ Alder Pad 90bpm'])
    }
  })

  it('are the way it is played where a synth or a bell only says what that is like', () => {
    const pads = libraryOf(once('One/Slow Pad Alder'), once('Two/Synth Birch'), once('Two/Bell'))
    expect(names(pads, { text: 'synth pad' })[0]).toBe('Slow Pad Alder')
    expect(names(pads, { text: 'bell pad' })[0]).toBe('Slow Pad Alder')
  })
})

describe('the kind of it that is asked for', () => {
  it.each([
    ['sub bass', 'Copper Sub Alder', 'Copper Bass Birch'],
    ['finger snap', 'Copper Snap Alder', 'Copper Clap Birch'],
    ['upright bass', 'Copper Upright Bass Alder', 'Copper Bass Birch'],
    ['snare roll', 'Copper Snare Roll Alder', 'Copper Snare Birch'],
    ['rhodes', 'Copper Electric Piano Alder', 'Copper Accordion Birch'],
  ])(
    'is the very thing for "%s", and any other of its family only goes for it',
    (text, it, other) => {
      const library = libraryOf(once(`One/${other}`), once(`One/${it}`))
      const hits = found(library, { text })
      expect(hits.map(({ entry }) => entry.name)).toEqual([it, other])
      expect(hits[0].meets).toBeGreaterThanOrEqual(0.7)
      expect(hits[1].meets).toBeGreaterThanOrEqual(0.5)
      expect(hits[1].meets).toBeLessThan(0.7)
    },
  )

  it('counts for less than the note, which what is struck once does not leave', () => {
    const library = libraryOf(once('One/Bass Birch F1'), once('One/Sub Alder C1'))
    expect(names(library, { text: 'sub bass in F' })).toEqual(['Bass Birch F1', 'Sub Alder C1'])
    expect(names(library, { text: 'sub bass' })).toEqual(['Sub Alder C1', 'Bass Birch F1'])
  })

  it('is what is called so, and not what only measures as its name says', () => {
    const library = libraryOf(
      once('One/Clap Alder', { tailSec: 0.02, attackSec: 0.0005 }),
      once('One/Clap Birch'),
      once('One/Snap Cedar'),
    )
    // A clap can be as tight as a snap is, and is none.
    expect(names(library, { text: 'tight clap' })[0]).toBe('Clap Alder')
    const [first, second] = found(library, { text: 'finger snap' })
    expect(first.entry.name).toBe('Snap Cedar')
    expect(second.meets).toBeLessThan(0.7)
  })

  it.each([
    ['acid bassline', 'Copper Acid Bass Alder', 'Copper Bassline Birch'],
    ['shuffled groove', 'Copper Shuffled Drums Alder', 'Copper Groove Birch'],
  ])('is not said by a word for whatever of it goes on, as in "%s"', (text, it, other) => {
    const library = libraryOf(loop(`One/${other}`, 120), loop(`One/${it}`, 120))
    const { hits, unused } = searchLibrary(library, { text })
    expect(hits.map(({ entry }) => entry.name)).toEqual([it, other])
    for (const { meets } of hits) expect(meets).toBeGreaterThanOrEqual(0.7)
    expect(unused).toEqual([])
    // With none that has the word in its name, there is still all that it asks for.
    const loops = libraryOf(loop(`One/${it}`, 120))
    expect(searchLibrary(loops, { text })).toMatchObject({
      unused: [],
      hits: [{ score: hits[0].score }],
    })
  })

  it('may be called by another word that says the same', () => {
    const library = libraryOf(once('One/808 Alder F1'), once('One/Bass Birch F1'))
    const [first, second] = found(library, { text: 'sub bass' })
    expect(first.entry.name).toBe('808 Alder F1')
    expect(first.meets).toBeGreaterThan(0.7)
    expect(second.meets).toBeLessThan(0.7)
  })

  it('may be named by either of two words for it', () => {
    const library = libraryOf(
      once('One/Vinyl Noise Alder'),
      once('One/Vinyl Crackle Birch'),
      once('One/Drill Hum Cedar'),
    )
    const [both, one, neither] = found(library, { text: 'vinyl crackle' })
    expect([both.entry.name, one.entry.name]).toEqual(['Vinyl Crackle Birch', 'Vinyl Noise Alder'])
    expect(one.meets).toBeGreaterThanOrEqual(0.5)
    expect(neither.meets).toBeLessThan(0.5)
  })

  it('is not said of what is something else in a folder that is called after it', () => {
    const library = libraryOf(
      once('Lofi Vinyl Crackle/Vocals/Vocal Alder'),
      once('Lofi Vinyl Crackle/Texture Birch'),
    )
    expect(hit(library, { text: 'vinyl crackle' }, 'Vocal Alder').meets).toBeLessThan(0.5)
    expect(hit(library, { text: 'vinyl crackle' }, 'Texture Birch').meets).toBeGreaterThan(0.7)
  })
})

describe('one of two that exclude each other', () => {
  it.each([
    ['closed hat', 'Hat Closed', 'Hat', 'Hat Open'],
    ['female vocal', 'Vocal Female', 'Vocal', 'Vocal Male'],
    ['acoustic guitar', 'Guitar Acoustic', 'Guitar', 'Guitar Electric'],
    ['dry snare', 'Snare Dry', 'Snare', 'Snare Wet'],
  ])('is met first for "%s", then by what says neither', (text, it, neither, other) => {
    const library = libraryOf(once(`1/${other}`), once(`1/${neither} Zinnia`), once(`1/${it}`))
    expect(names(library, { text })).toEqual([it, `${neither} Zinnia`, other])
  })

  it('is told as met by nothing where all there is says neither', () => {
    const library = libraryOf(once('One/Hat Alder'), once('One/Hat Open Birch'))
    expect(searchLibrary(library, { text: 'closed hat' }).unused).toEqual(['closed'])
    const voices = libraryOf(once('One/Vocal Alder'), once('One/Male Vocal Birch'))
    expect(searchLibrary(voices, { text: 'female vocal' }).unused).toEqual(['female'])
  })

  it('may be what says neither, which is the very thing as well where it fits the piece', () => {
    const library = libraryOf(
      loop('One/Female Vocal Alder 88bpm Em', 88),
      // It says that it is a voice, and hardly sounds like one.
      loop('One/Vocal Birch 120bpm Gm', 120, { family: { value: 'pad', sure: 0.6 } }),
      loop('One/Male Vocal Cedar 120bpm Gm', 120),
    )
    const query = { text: 'female vocal loop', piece: { bpm: 120, key: G_MINOR } }
    const meets = (name: string) => hit(library, query, name).meets
    expect(names(library, query)[0]).toBe('Vocal Birch 120bpm Gm')
    expect(meets('Vocal Birch 120bpm Gm')).toBeGreaterThanOrEqual(0.7)
    expect(meets('Female Vocal Alder 88bpm Em')).toBeGreaterThan(meets('Vocal Birch 120bpm Gm'))
    expect(meets('Male Vocal Cedar 120bpm Gm')).toBeLessThan(0.7)
  })

  it('comes before what says neither all the same, where it only has to be changed a little', () => {
    const library = libraryOf(
      loop('One/Female Vocal Alder 100bpm Bbm', 100),
      loop('One/Vocal Birch 120bpm Gm', 120),
    )
    const query = { text: 'female vocal loop', piece: { bpm: 120, key: G_MINOR } }
    expect(names(library, query)[0]).toBe('Female Vocal Alder 100bpm Bbm')
  })

  it('is half of what was asked for where no thing is named', () => {
    const library = libraryOf(once('One/Bright Alder'), once('One/Bright Dry Birch'))
    const query = { text: 'something bright and dry' }
    expect(hit(library, query, 'Bright Dry Birch').meets).toBeGreaterThan(0.9)
    expect(hit(library, query, 'Bright Alder').meets).toBeLessThan(0.7)
  })
})

describe('what is played once, for a piece', () => {
  it('is a chord of its key before one that has to be moved into it', () => {
    const query = { text: 'piano chord', piece: { key: { root: 9, mode: 'minor' } } } as const
    const chords = libraryOf(
      once('Pianos/Piano Chord Alder F#m7'),
      once('Pianos/Piano Chord Birch Dm7'),
      once('Pianos/Piano Chord Cedar Fmaj7'),
    )
    expect(names(chords, query).at(-1)).toBe('Piano Chord Alder F#m7')
    // A letter alone may be of a minor chord as well. That of the key itself comes first.
    const letters = libraryOf(
      once('Pianos/Piano Chord Alder B'),
      once('Pianos/Piano Chord Birch D'),
      once('Pianos/Piano Chord Cedar A'),
    )
    expect(names(letters, query)).toEqual([
      'Piano Chord Cedar A',
      'Piano Chord Birch D',
      'Piano Chord Alder B',
    ])
  })

  it('is a phrase of no tempo, where one is asked for that goes on, unless it says so', () => {
    const phrase = (path: string): Made => [
      `${path}.wav`,
      {
        seconds: 5.3,
        heard: {
          ...{ seconds: 5.3, onsetsSec: [0, 0.8, 1.9, 2.7, 4.1] },
          loop: { value: false, sure: 0.7 },
        },
      },
    ]
    const library = libraryOf(
      phrase('One/Trumpet Lick Alder'),
      phrase('One/Trumpet Lick Birch 95bpm'),
      loop('One/Trumpet Lick Cedar 97bpm', 97),
    )
    const query = { text: 'trumpet lick', piece: { bpm: 95 } }
    expect(names(library, query)).toEqual([
      'Trumpet Lick Cedar 97bpm',
      'Trumpet Lick Birch 95bpm',
      'Trumpet Lick Alder',
    ])
  })
})
