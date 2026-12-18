import { describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { SoundLibrary } from '../library'
import { searchLibrary, type SoundQuery } from '../search'
import { SOUND_FAMILIES, type LibraryEntry, type LibrarySound, type SoundFamily } from '../types'
import { stem } from '../words'
import { findInstruments, madeFile, madeId, madeShelf, madeSound, type Making } from './made-sounds'

/** A library of these sounds and the instruments they make. */
function shelf(sounds: readonly LibrarySound[] = madeShelf()) {
  const instruments = findInstruments(sounds)
  const all = new Map<string, LibraryEntry>([...instruments, ...sounds].map((one) => [one.id, one]))
  return {
    sounds: () => sounds,
    instruments: () => instruments,
    get: (id: string) => all.get(id),
    /** The sound with this in its name. */
    named: (name: string): LibrarySound => {
      const sound = sounds.find((one) => one.name.includes(name))
      if (!sound) throw new Error(`no ${name} among the made sounds`)
      return sound
    },
  }
}

const library = shelf()
const names = (query: SoundQuery | string, from = library): string[] =>
  searchLibrary(from, typeof query === 'string' ? { text: query } : query).hits.map(
    ({ entry }) => entry.name,
  )
const families = (query: SoundQuery): SoundFamily[] =>
  searchLibrary(library, query).hits.map(({ entry }) => entry.family.value)

/** A library of a few sounds, each a path and what it is like. */
const shelfOf = (...sounds: [path: string, making?: Making][]) =>
  shelf(sounds.map(([path, making], number) => madeSound(path, { number, ...making })))
const among = (query: SoundQuery | string, ...sounds: [path: string, making?: Making][]) =>
  names(query, shelfOf(...sounds))
/** How a search says that a sound meets it. */
const why = (text: string, name: string, from = library): readonly string[] | undefined =>
  searchLibrary(from, { text, limit: 100 }).hits.find(({ entry }) => entry.name === name)?.why

describe('a search in words', () => {
  it('has a library of at least sixty sounds to look in', () => {
    expect(library.sounds().length).toBeGreaterThanOrEqual(60)
  })

  it('finds dusty snares first, then other snares, then other dusty drums', () => {
    const found = names({ text: 'Dusty snare', limit: 60 })
    expect(found.slice(0, 2).sort()).toEqual(['Dusty Snare 01', 'Dusty Snare 02'])
    // A snare is struck once where nobody asks for a loop of it.
    const loops = found.filter((name) => name.includes('Snare Loop'))
    expect(loops[0]).toBe('Dusty Snare Loop 90bpm')
    expect(found.indexOf('Snare Tape Room')).toBeLessThan(found.indexOf(loops[0]))
    expect(names('Dusty snare loop')[0]).toBe('Dusty Snare Loop 90bpm')
    const snares = library.sounds().filter(({ family }) => family.value === 'snare').length
    expect(found.slice(0, snares).every((name) => name.includes('Snare'))).toBe(true)
    // Of those not named for it, the one with the least air comes before the one with the most.
    expect(found.indexOf('Snare Tape Room')).toBeLessThan(found.indexOf('Snare Crisp'))
    expect(found[snares]).toMatch(/Dusty/)
    expect(found.indexOf('Dusty Kick 01')).toBeLessThan(found.indexOf('Kick Plain 01'))
    expect(found.indexOf('Dusty Kick 01')).toBeLessThan(found.indexOf('Vocal Phrase Dusty Dm'))
    // And every drum before whatever is none.
    const groups = families({ text: 'snare', limit: 100 }).map((family) => SOUND_FAMILIES[family])
    expect(groups.lastIndexOf('drums')).toBeLessThan(groups.findIndex((group) => group !== 'drums'))
  })

  it('finds a warm pad in D minor, then one in its relative, then those farther off', () => {
    const found = names({ text: 'warm pad in D minor', limit: 60 })
    expect(found.slice(0, 2)).toEqual(['Warm Pad Dm', 'Warm Pad F major'])
    const at = (name: string) => found.indexOf(name)
    // A minor is next to D minor and Bb minor is far from it. Both pads are not called warm.
    expect(at('Pad Slow Am')).toBeLessThan(at('Pad Bright Bbm'))
    expect(at('Warm Pad F#m')).toBeLessThan(at('Pad Bright Bbm'))
    const pads = library.sounds().filter(({ family }) => family.value === 'pad').length
    expect(found.slice(0, pads).every((name) => name.includes('Pad'))).toBe(true)
  })

  it('takes every part of a longer wish', () => {
    const found = names({ text: 'dusty snare 90 bpm loop', limit: 60 })
    expect(found.slice(0, 2)).toEqual(['Dusty Snare Loop 90bpm', 'Snare Loop 90bpm'])
    // 180 is the double of 90, and 140 is nothing to it.
    expect(found.indexOf('Snare Loop 180bpm')).toBeLessThan(found.indexOf('Snare Loop 140bpm'))
  })

  it('finds other forms of a word', () => {
    expect(names('something like glass').slice(0, 3).sort()).toEqual([
      'Glass Break',
      'Glass Pad Dm',
      'Glassy Bell E5',
    ])
    expect(names('distortion')[0]).toBe('Bass Distorted A1')
    expect(names({ text: 'snares', limit: 5 })).toEqual(names({ text: 'snare', limit: 5 }))
  })

  it.each([
    ['dark', 'darkness'],
    ['glass', 'glassy', 'glasses'],
    ['snap', 'snappy', 'snaps'],
    ['evolve', 'evolving', 'evolved'],
    ['distort', 'distorted', 'distortion'],
    ['shake', 'shaker', 'shaking'],
    ['melody', 'melodies'],
    ['brush', 'brushes', 'brushed'],
    ['whisper', 'whispers', 'whispering'],
    ['bus', 'buses'],
    ['chorus', 'choruses'],
  ])('takes %s and %s for one word', (...forms) => {
    expect(new Set(forms.map(stem)).size).toBe(1)
  })

  it.each([
    ['Café', 'café'],
    ['Lo-Fi', 'lofi'],
    ['8-bit', '8-bit'],
    ['DnB', 'drum & bass'],
    ['wood/metal', 'metal'],
    ['雨', '雨'],
    ['not my best', 'not my best'],
  ])('finds what somebody calls %s by %s', (said, asked) => {
    for (const correction of [{ tag: [said] }, { name: said }]) {
      const corrections = [{ by: 'person' as const, ...correction }]
      const from = shelfOf(['Bell Alder.wav'], ['Bell Birch.wav', { corrections }])
      const { hits, unused } = searchLibrary(from, { text: asked })
      expect(hits[0].entry.id).toBe(madeId(1))
      expect(unused).toEqual([])
    }
  })

  it('takes what a feeling is called for the word that says it, however short that is', () => {
    expect(['darkness', 'sadness', 'wetness'].map(stem)).toEqual(['dark', 'sad', 'wet'])
  })

  it('takes a short word for no other that begins or ends with it', () => {
    expect(['ring', 'bring', 'string', 'stringy'].map(stem)).toEqual([
      'ring',
      'bring',
      'string',
      'string',
    ])
    expect(stem('water')).not.toBe(stem('watt'))
    // A flutter is no flute, and a party no part. "His" is of no "hi" and of no hiss, nor is "off" one of "of".
    expect(['flutter', 'flutters', 'party', 'parties', 'longing'].map(stem)).toEqual([
      ...['flutter', 'flutter', 'party', 'party', 'longing'],
    ])
    expect(['his', 'was', 'off'].map(stem)).toEqual(['his', 'was', 'off'])
    expect(['hiss', 'hissy', 'glass', 'glassy', 'snappy'].map(stem)).toEqual([
      ...['hiss', 'hiss', 'glass', 'glass', 'snap'],
    ])
  })

  it('goes by what was measured where no name has the word', () => {
    expect(names('short open hat')[0]).toBe('Hat Open 01')
    expect(names('long riser')[0]).toBe('Riser Long')
    expect(names('dark e-piano')[0]).toBe('E-Piano Warm C4')
    expect(names('boomy kick')[0]).toMatch(/Dusty Kick/)
    expect([names('low kick')[0], names('high kick')[0]]).toEqual(['Kick Deeper', 'Kick Click'])
  })

  it('goes by the loudest moment of each for what is loud or quiet, however long it lasts', () => {
    const loud = (lufs: number | null, loudestDb: number, seconds = 2): Making => ({
      heard: { lufs, loudestDb, seconds },
    })
    const drones: [string, Making][] = [
      ['Drone Alder.wav', loud(-30, -5)],
      ['Drone Birch.wav', loud(-12, -10)],
      ['Drone Cedar.wav', loud(null, -20)],
      ['Drone Dogwood.wav', loud(null, -8)],
    ]
    expect(among('loud drone', ...drones)[0]).toBe('Drone Alder')
    expect(among('quiet drone', ...drones)[0]).toBe('Drone Cedar')
    // The short one is too short to have a loudness. By its loudest moment it is 12 dB softer, and yet its figure is
    // the higher one beside the loudness of the other.
    const kicks: [string, Making][] = [
      ['Kick Short.wav', loud(null, -21.7, 0.35)],
      ['Kick Long.wav', loud(-22.6, -9.7, 0.8)],
    ]
    expect(among('loud kick', ...kicks)[0]).toBe('Kick Long')
    expect(among('quiet kick', ...kicks)[0]).toBe('Kick Short')
  })

  /** What is measured of three sounds that differ in one thing, from the least of it to the most. */
  const LEAST_TO_MOST = {
    brightness: [300, 1000, 4000].map((brightnessHz) => ({ brightnessHz })),
    bass: [0.1, 0.3, 0.7].map((low) => ({ shares: [low, 0.9 - low, 0.1, 0] as const })),
    air: [0, 0.1, 0.4].map((air) => ({ shares: [0.2, 0.3, 0.5 - air, air] as const })),
    tail: [0.05, 0.5, 3].map((tailSec) => ({ tailSec })),
    'time to start': [0.001, 0.02, 0.5].map((attackSec) => ({ attackSec })),
    length: [0.5, 2, 8].map((seconds) => ({ seconds })),
    tone: [0.1, 0.5, 0.9].map((tonal) => ({ tonal })),
  }

  it.each([
    ['warm', 'least', 'brightness'],
    ['dark', 'least', 'brightness'],
    ['soft', 'least', 'brightness'],
    ['bright', 'most', 'brightness'],
    ['hard', 'most', 'brightness'],
    ['dusty', 'least', 'air'],
    ['lo-fi', 'least', 'air'],
    ['crisp', 'most', 'air'],
    ['thin', 'least', 'bass'],
    ['huge', 'most', 'bass'],
    ['huge', 'most', 'tail'],
    ['wet', 'most', 'tail'],
    ['dry', 'least', 'tail'],
    ['tight', 'least', 'tail'],
    ['tight', 'least', 'time to start'],
    ['hard', 'least', 'time to start'],
    ['soft', 'most', 'time to start'],
    ['short', 'least', 'length'],
    ['long', 'most', 'length'],
    ['distorted', 'least', 'tone'],
    ['clean', 'most', 'tone'],
  ] as const)('finds for "%s" the sound with the %s %s', (word, end, figure) => {
    // Where the word says nothing of them, the one in the middle comes first, by its name.
    const called = ['Drone Birch', 'Drone Alder', 'Drone Cedar']
    const made = LEAST_TO_MOST[figure].map((heard, i): [string, Making] => [called[i], { heard }])
    expect(among(`${word} drone`, ...made)[0]).toBe(end === 'least' ? called[0] : called[2])
  })

  it('hands back what is refused, but where a name refuses it too', () => {
    const unused = (text: string) => searchLibrary(library, { text }).unused
    expect(unused('a pad, not bright')).toEqual(['no bright'])
    expect(unused('a snare without dust')).toEqual(['no dust'])
    const loops = shelfOf(
      ['Drum Loop Alder.wav'],
      ['Drum Loop Birch No Kick.wav'],
      ['Drum Loop Cedar Without Kick.wav'],
    )
    expect(names('a drum loop with no kick', loops)[0]).toBe('Drum Loop Birch No Kick')
    expect(searchLibrary(loops, { text: 'kick' }).unused).toEqual(['kick'])
    expect(searchLibrary(loops, { text: 'without you' }).unused).toEqual(['without'])
    // This one is named for the line it sings.
    const sung = shelfOf(['Without You Dusty Vocal.wav'])
    expect(searchLibrary(sung, { text: 'no vocals' }).unused).toEqual(['no vocals'])
    expect(searchLibrary(sung, { text: 'not dusty' }).unused).toEqual(['no dusty'])
  })

  it('says why, and which words no sound meets', () => {
    const { hits, unused } = searchLibrary(library, { text: 'purple warm pad in D minor' })
    expect(unused).toEqual(['purple'])
    expect(hits[0].why.join(', ')).toMatch(/pad.*warm.*D minor/)
    expect(hits[1].why.join(', ')).toMatch(/F major/)
    expect(hits.every(({ score }) => score >= 0 && score <= 1)).toBe(true)
    expect(hits.map(({ score }) => score)).toEqual(
      hits.map(({ score }) => score).sort((a, b) => b - a),
    )
  })

  it('names a family that the library has none of, in the words it was asked for', () => {
    const lacking = (text: string) => {
      const { hits, unused } = searchLibrary(library, { text })
      expect(hits.length).toBeGreaterThan(0)
      return unused
    }
    expect(lacking('warm organ')).toEqual(['organ'])
    expect(lacking('warm harmonium')).toEqual(['harmonium'])
    expect(lacking('a woodwind in D minor')).toEqual(['woodwind'])
    expect(lacking('warm pad')).toEqual([])
  })

  it('finds what is called by the name of a family, after what is of it', () => {
    const found = among('bell', ['Pad Alder.wav'], ['Bell Pad Birch.wav'], ['Chime Riff Cedar.wav'])
    expect(found).toEqual(['Chime Riff Cedar', 'Bell Pad Birch', 'Pad Alder'])
    const { hits, unused } = searchLibrary(library, { text: 'piano' })
    expect(hits.slice(0, 3).map(({ entry }) => entry.name)).toEqual([
      'E-Piano Bright C4',
      'E-Piano Chord Dm',
      'E-Piano Warm C4',
    ])
    expect(hits[0].why).toEqual(['named piano'])
    expect(unused).toEqual([])
    // "Vox" is another spelling of it, and "chord" is most often a stab.
    const voices = shelfOf(['Pad Alder.wav'], ['Vox Pad Birch.wav'])
    expect(names('vocal', voices)[0]).toBe('Vox Pad Birch')
    expect(names('chord')[0]).toBe('E-Piano Chord Dm')
    expect(why('chord', 'E-Piano Chord Dm')).toEqual(['named chord'])
    expect(searchLibrary(library, { text: 'chord' }).unused).toEqual([])
  })

  it('is never empty when the library is not', () => {
    const { hits, unused } = searchLibrary(library, { text: 'xyzzy plugh' })
    expect(hits.length).toBeGreaterThan(0)
    expect(unused).toEqual(['xyzzy', 'plugh'])
    expect(names({})).not.toEqual([])
    expect(searchLibrary(shelf([]), { text: 'snare' }).hits).toEqual([])
  })

  it('gives as many as were asked for', () => {
    expect(names('snare')).toHaveLength(10)
    expect(names({ text: 'snare', limit: 4 })).toHaveLength(4)
    expect(names({ text: 'snare', limit: 1000 })).toHaveLength(library.sounds().length)
  })

  it('answers the same whatever order the sounds came in', () => {
    const random = seededRandom(5)
    // Two of one name, which nothing but their ids tells apart.
    const twins = ['A/Snare Twin.wav', 'B/Snare Twin.wav'].map((path, i) =>
      madeSound(path, { number: 900 + i }),
    )
    const all = [...madeShelf(), ...twins]
    const mixed = all
      .map((sound) => ({ sound, at: random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ sound }) => sound)
    const ids = (text: string, sounds: LibrarySound[]) =>
      searchLibrary(shelf(sounds), { text, limit: 100 }).hits.map(({ entry }) => entry.id)
    for (const text of ['dusty snare', 'warm pad in D minor', 'loop', '']) {
      expect(ids(text, mixed)).toEqual(ids(text, all))
      expect(ids(text, [...all].reverse())).toEqual(ids(text, all))
    }
  })
})

// In each of these the one that has to come first is the later in the alphabet,
// which is what decides where nothing else does.
describe('what decides between two', () => {
  it('is the name at last', () => {
    expect(among('', ['Kick Cedar.wav'], ['Kick Alder.wav'], ['Kick Birch.wav'])).toEqual([
      'Kick Alder',
      'Kick Birch',
      'Kick Cedar',
    ])
  })

  it('is the name at last after one more came in, and after one was called otherwise', () => {
    const kicks = ['Cedar', 'Alder', 'Birch'].map((name, number) =>
      madeFile(`Kick ${name}.wav`, { number }),
    )
    const changing = new SoundLibrary()
    const found = () => changing.search({}).hits.map(({ entry }) => entry.name)
    for (const kick of kicks.slice(0, 2)) changing.put(kick)
    expect(found()).toEqual(['Kick Alder', 'Kick Cedar'])
    changing.put(kicks[2])
    expect(found()).toEqual(['Kick Alder', 'Kick Birch', 'Kick Cedar'])
    changing.correct(kicks[1].id, { by: 'person', name: 'Kick Zinnia' })
    expect(found()).toEqual(['Kick Birch', 'Kick Cedar', 'Kick Zinnia'])
  })

  it('is the family, then another that was named, then the group', () => {
    const found = among(
      'a kick or a snare',
      ['Bell Alder.wav'],
      ['Clap Alder.wav'],
      ['Kik Birch.wav'],
      ['Snare Cedar.wav'],
    )
    expect(found).toEqual(['Snare Cedar', 'Kik Birch', 'Clap Alder', 'Bell Alder'])
    // The word before it says what it is like, and no bell is the pad that was asked for.
    expect(
      among('bell-like pad', ['Church Bell Alder.wav'], ['Pad Birch.wav'], ['Bell Pad Cedar.wav']),
    ).toEqual(['Bell Pad Cedar', 'Pad Birch', 'Church Bell Alder'])
    expect(among('some drums', ['Bell Alder.wav'], ['Tom Birch.wav'])[0]).toBe('Tom Birch')
    expect(searchLibrary(shelfOf(['Bell.wav']), { text: 'some drums' }).unused).toEqual(['drums'])
  })

  it('is being called so before measuring so', () => {
    const airy = (air: number): Making => ({ heard: { shares: [0, 0, 1 - air, air] } })
    const found = among(
      'dusty hat',
      ['Hat Alder.wav', airy(0.5)],
      ['Hat Birch.wav', airy(0.1)],
      ['Hat Cedar Dusty.wav', airy(0.9)],
    )
    expect(found).toEqual(['Hat Cedar Dusty', 'Hat Birch', 'Hat Alder'])
    // "Huge" speaks of two figures, and Alder has the most of both.
    const size = (low: number, tailSec: number): Making => ({
      heard: { shares: [low, 1 - low, 0, 0], tailSec },
    })
    const huge = among(
      'huge kick',
      ['Kick Alder.wav', size(0.9, 2)],
      ['Kick Birch.wav', size(0.7, 1)],
      ['Kick Cedar Huge.wav', size(0.5, 0.1)],
    )
    expect(huge).toEqual(['Kick Cedar Huge', 'Kick Alder', 'Kick Birch'])
  })

  it('is a word in a folder or in the name', () => {
    expect(among('quarry snare', ['Snare 1.wav'], ['Quarry/Snare 2.wav'])[0]).toBe('Snare 2')
    expect(among('snare 12', ['Snare 11.wav'], ['Snare 12.wav'])[0]).toBe('Snare 12')
    expect(among('riser 4 bars', ['Riser 4.wav'], ['Riser Alder 4 Bars.wav'])[0]).toMatch(/Bars/)
  })

  it('is the word itself before one that begins with it', () => {
    const found = among('bird', ['Alder Forest.wav'], ['Birdsong.wav'], ['Wild Bird.wav'])
    expect(found).toEqual(['Wild Bird', 'Birdsong', 'Alder Forest'])
    expect(searchLibrary(shelfOf(['Artificial.wav']), { text: 'art' }).unused).toEqual(['art'])
  })

  it('is how sure a fact is, and a guess is better than nothing', () => {
    const heard = { key: { value: { root: 2, mode: 'minor' }, sure: 0.3 } } as const
    const found = among('pad in D minor', ['Pad Alder.wav', { heard }], ['Pad Birch Dm.wav'])
    expect(found).toEqual(['Pad Birch Dm', 'Pad Alder'])
    const guess: Making = { heard: { family: { value: 'snare', sure: 0.1 } } }
    expect(among('snare', ['Clap Alder.wav'], ['Zinc 07.wav', guess])[0]).toBe('Zinc 07')
  })

  it('is the note, in its octave when one is asked for, or the key on it', () => {
    expect(among('bass in D', ['Bass Alder G1.wav'], ['Bass Birch D1.wav'])[0]).toMatch(/D1/)
    expect(among('bass D1', ['Bass Alder D2.wav'], ['Bass Birch D1.wav'])[0]).toMatch(/D1/)
    expect(among('pad in D', ['Pad Alder Am.wav'], ['Pad Birch Dm.wav'])[0]).toMatch(/Dm/)
  })

  it('is no character that all of a kind share, or that a silent sound has not', () => {
    const alike = shelfOf(['Pad 1.wav'], ['Pad 2.wav'], ['Pad 3.wav'])
    expect(searchLibrary(alike, { text: 'bright pad' }).unused).toEqual(['bright'])
    const found = among(
      'dark snare',
      ['Snare Alder.wav', { heard: { silent: true, brightnessHz: null } }],
      ['Snare Birch.wav', { heard: { brightnessHz: 1000 } }],
      ['Snare Cedar.wav', { heard: { brightnessHz: 3000 } }],
    )
    expect(found[0]).toBe('Snare Birch')
  })
})

describe('why a sound was found', () => {
  it('says how each wish is met', () => {
    expect(why('warm pad in D minor', 'Warm Pad Dm')).toEqual(['pad', 'named warm', 'in D minor'])
    expect(why('warm pad in D minor', 'Warm Pad F major')?.[2]).toBe(
      'in F major, which has the notes of D minor',
    )
    // A pad that is played once stays in D minor, and a loop can leave it.
    expect(why('dark pad in A minor', 'Warm Pad Dm')).toEqual([
      'pad',
      'dark: darker than most of its kind',
    ])
    expect(why('bass loop in A minor', 'Bass Loop Dm 90bpm')).toEqual([
      'bass',
      'a loop',
      'in D minor, which is next to A minor',
    ])
    expect(why('bright pad', 'Pad Bright Bbm')).toEqual(['pad', 'named bright'])
    expect(why('bright pad', 'Glass Pad Dm')?.[1]).toBe('bright: brighter than most of its kind')
    expect(why('tape kick', 'Dusty Kick 01')).toEqual(['kick', 'tagged tape'])
    expect(why('snare loop 90', 'Snare Loop 90bpm')).toEqual(['snare', 'a loop', '90 BPM'])
    expect(why('one-shot bass D1', 'Sub Bass Long D1')).toEqual(['bass', 'a one-shot', 'at D1'])
    expect(why('pad in D', 'Warm Pad Dm')).toEqual(['pad', 'in D minor'])
    // What is not met is not said, and neither is that a kick is a drum as a snare is.
    expect(why('warm pad in D minor', 'Dusty Kick 01')).toEqual([])
    expect(why('snare', 'Dusty Kick 01')).toEqual([])
  })

  it('says it in round figures', () => {
    const loop: Making = { seconds: (8 * 60) / 92.53, facts: { tempo: 92.53 } }
    const from = shelfOf(['Birdsong.wav'], ['Beat Loop.wav', loop])
    expect(why('bird', 'Birdsong', from)?.[1]).toBe('named much like bird')
    expect(why('beat 92 bpm', 'Beat Loop', from)).toEqual(['beat', '92.5 BPM'])
    for (const { score } of searchLibrary(library, { text: 'warm pad in D minor' }).hits) {
      expect(String(score).length).toBeLessThanOrEqual('0.123'.length)
    }
  })
})

describe('what is asked for as a field', () => {
  it('always holds, whatever the words say', () => {
    const limit = 100
    const all = library.sounds()
    const count = (test: (sound: LibrarySound) => boolean) => all.filter(test).length
    const text = 'warm pad'

    const snares = families({ text, family: 'snare', limit })
    expect(snares).toEqual(Array.from({ length: snares.length }, () => 'snare'))
    expect(snares).toHaveLength(count(({ family }) => family.value === 'snare'))

    expect(names({ text, loop: true, limit })).toHaveLength(count(({ loop }) => loop.value))
    expect(names({ text, seconds: [0, 0.2], limit })).toHaveLength(
      count(({ heard }) => heard.seconds <= 0.2),
    )
    const { hits } = searchLibrary(library, { text, brightness: [3000, 6000], limit })
    expect(hits.length).toBeGreaterThan(3)
    for (const { entry } of hits) {
      const hz = entry.type === 'sound' ? (entry.heard.brightnessHz ?? 0) : 0
      expect(hz).toBeGreaterThanOrEqual(3000)
      expect(hz).toBeLessThanOrEqual(6000)
    }
    expect(names({ family: 'organ', text: 'snare' })).toEqual([])
  })

  it('takes a tempo near the one given, then its half and double, and a range as it is', () => {
    const found = names({ tempo: 90, limit: 100 })
    expect(found.slice(0, 4).every((name) => name.includes('90bpm'))).toBe(true)
    expect(found).toContain('Drum Loop Dusty 88bpm')
    expect(found).toContain('Snare Loop 180bpm')
    expect(found).not.toContain('Drum Loop 120bpm')
    expect(found).not.toContain('Dusty Snare 01')
    expect(found.indexOf('Drum Loop Dusty 88bpm')).toBeLessThan(found.indexOf('Snare Loop 180bpm'))
    const about120 = [
      'Bass Loop Fm 126bpm',
      'Drum Loop 120bpm',
      'Keys Loop 120bpm Gm',
      'Kick Loop 120bpm',
    ]
    expect(names({ tempo: [100, 130], limit: 100 }).sort()).toEqual(about120)
    expect(names({ tempo: 120, limit: 100 }).sort()).toEqual(about120)
    expect(names({ tempo: 180, limit: 100 })).toContain('Snare Loop 90bpm')
  })

  it('takes a key, then its relative, then the keys next to it', () => {
    const { hits } = searchLibrary(library, { key: { root: 2, mode: 'minor' }, limit: 100 })
    const keys = hits.map(({ entry }) =>
      entry.type === 'sound' && entry.key ? `${entry.key.value.root} ${entry.key.value.mode}` : '',
    )
    // D minor, F major, and then A minor and G minor: one more and one less sharp.
    expect([...new Set(keys)]).toEqual(['2 minor', '5 major', expect.anything(), expect.anything()])
    expect(new Set(keys)).toEqual(new Set(['2 minor', '5 major', '9 minor', '7 minor']))
  })
})

describe('like this one', () => {
  it('finds the nearest by measuring, the same family first and then the same group', () => {
    const { hits } = searchLibrary(library, { like: library.named('Kick Deep').id, limit: 100 })
    const found = hits.map(({ entry }) => entry)
    expect(found[0].name).toBe('Kick Deeper')
    expect(found.some(({ name }) => name === 'Kick Deep')).toBe(false)
    const kicks = library.sounds().filter(({ family }) => family.value === 'kick').length - 1
    expect(found.slice(0, kicks).every(({ family }) => family.value === 'kick')).toBe(true)
    expect(found.every(({ family }) => SOUND_FAMILIES[family.value] === 'drums')).toBe(true)
    // The click is the least like a deep kick of those hit once.
    const once = found.filter((one) => one.type === 'sound' && !one.loop.value).slice(0, kicks - 1)
    expect(once.at(-1)?.name).toBe('Kick Click')
  })

  // The figure is all that sets the first of the two apart from the model.
  it.each([
    ['brightnessHz', 3000],
    ['shares', [0.6, 0.2, 0.15, 0.05]],
    ['tonal', 0.9],
    ['attackSec', 0.4],
    ['tailSec', 3],
    ['seconds', 4],
  ] as const)('goes by %s', (figure, value) => {
    const apart: Making = { heard: { [figure]: value } }
    const found = among({ like: madeId(0) }, ['07.wav'], ['Alder.wav', apart], ['Birch.wav'])
    expect(found).toEqual(['Birch', 'Alder'])
  })

  it('holds how bright a note is against the note', () => {
    // An octave up, the same instrument is about twice as bright.
    const at = (value: number, brightnessHz: number): Making => ({
      heard: { pitch: { value, sure: 0.9 }, brightnessHz },
    })
    const found = among(
      { like: madeId(0) },
      ['07.wav', at(48, 500)],
      ['Alder.wav', at(48, 1000)],
      ['Birch.wav', at(60, 1000)],
    )
    expect(found).toEqual(['Birch', 'Alder'])
  })

  it('goes by whether it goes round, and by the family before all that', () => {
    const round: Making = { corrections: [{ by: 'person', loop: true }] }
    const like = madeId(0)
    expect(among({ like }, ['07.wav'], ['Alder.wav', round], ['Birch.wav'])[0]).toBe('Birch')
    const unlike: Making = { heard: { brightnessHz: 6000, tailSec: 4 } }
    expect(among({ like }, ['Kick.wav'], ['Tom Alder.wav'], ['Kick Birch.wav', unlike])).toEqual([
      'Kick Birch',
      'Tom Alder',
    ])
  })

  it('looks in every group for what is like a sound that nobody knows', () => {
    const found = among({ like: madeId(0) }, ['07.wav'], ['Kick.wav'], ['Pad.wav'])
    expect(found.sort()).toEqual(['Kick', 'Pad'])
  })

  it('can be wished further', () => {
    const like = library.named('Pad Plain Em').id
    const [brighter, darker] = ['bright', 'dark'].map((text) => {
      const [hit] = searchLibrary(library, { like, text }).hits
      return hit.entry.type === 'sound' ? (hit.entry.heard.brightnessHz ?? 0) : 0
    })
    expect(brighter).toBeGreaterThan(darker)
    // A dusty one, and still a kick before whatever else is dusty.
    const found = families({ like: library.named('Kick Deep').id, text: 'dusty', limit: 100 })
    expect(found.lastIndexOf('kick')).toBeLessThan(found.indexOf('snare'))
  })

  it('says so when there is nothing under that id', () => {
    const { hits, unused } = searchLibrary(library, { like: 'lib:nothinghere', text: 'snare' })
    expect(unused).toEqual(['lib:nothinghere'])
    expect(hits[0].entry.family.value).toBe('snare')
  })
})

describe('instruments and sounds that are away', () => {
  const notes = ['C2', 'G2', 'C3', 'G3', 'C4', 'G4']
  const cello = notes.map((note, i) =>
    madeSound(`Cello/Small Cello ${note}.wav`, { number: 500 + i, seconds: 3 }),
  )

  it('gives an instrument before the sounds it is made of, and those as well', () => {
    const { hits } = searchLibrary(shelf([...madeShelf(), ...cello]), { text: 'cello', limit: 100 })
    const found = hits.map(({ entry }) => entry)
    expect(found[0]).toMatchObject({ type: 'instrument', name: 'Small Cello' })
    expect(found.slice(1, 7).map(({ type }) => type)).toEqual(Array(6).fill('sound'))
    expect(found.slice(1, 7).every(({ name }) => name.startsWith('Small Cello'))).toBe(true)
    // One note of it is asked for, and the instrument still comes first.
    const note = searchLibrary(shelf([...madeShelf(), ...cello]), { text: 'cello C3' }).hits
    expect(note.slice(0, 2).map(({ entry }) => entry.name)).toEqual([
      'Small Cello',
      'Small Cello C3',
    ])
  })

  /** Three notes of a cello, with what each is like. */
  const notesOf = (name: string, making: (i: number) => Making): [string, Making][] =>
    ['C3', 'G3', 'C4'].map((note, i) => [`Cellos/${name} ${note}.wav`, making(i)])

  it('leaves room behind an instrument for others before its recordings', () => {
    const found = among('cello', ...notesOf('Cello Alder', () => ({})), ['Cello Zinc Phrase.wav'])
    expect(found.slice(0, 2)).toEqual(['Cello Alder', 'Cello Zinc Phrase'])
    expect(found).toHaveLength(5)
  })

  it('measures an instrument by its recording in the middle, and keeps it before all of them', () => {
    const bright = (hz: number) => (): Making => ({ heard: { brightnessHz: hz } })
    const dark = among(
      'dark cello',
      ...notesOf('Cello Alder', bright(3000)),
      ...notesOf('Cello Birch', bright(800)),
    )
    expect(dark[0]).toBe('Cello Birch')
    const inTurn = (...hz: number[]) => hz.map((brightnessHz) => ({ heard: { brightnessHz } }))
    const middle = among(
      'bright cello',
      ...notesOf('Cello Alder', (i) => inTurn(3000, 800, 3000)[i]),
      ...notesOf('Cello Birch', (i) => inTurn(800, 3000, 800)[i]),
    )
    expect(middle[0]).toBe('Cello Birch')
    // One note is brighter than the rest, and comes before the instrument in the alphabet.
    const notes = ['C3', 'G3', 'C4'].map((note, i): [string, Making] => [
      `Cellos/${note} Cello.wav`,
      { heard: { brightnessHz: i === 2 ? 9000 : 900 } },
    ])
    expect(among('bright cello', ...notes)[0]).toBe('Cello')
  })

  it('takes an instrument for something to play once, over the notes it has', () => {
    const loop: [string, Making] = ['Cello Zinc Loop 90bpm.wav', { seconds: (8 * 60) / 90 }]
    const from = shelfOf(...notesOf('Cello Birch', () => ({})), loop, ['Cello Alder Phrase.wav'])
    expect(names('cello loop', from)[0]).toBe('Cello Zinc Loop 90bpm')
    expect(names('one-shot cello', from)[0]).toBe('Cello Birch')
    expect(why('cello G3', 'Cello Birch', from)).toEqual(['strings', 'named cello', 'plays G3'])
    expect(why('cello C8', 'Cello Birch', from)).toEqual(['strings', 'named cello'])
    expect(why('cello', 'Cello Birch C3', from)?.at(-1)).toBe(
      'a recording of the instrument Cello Birch',
    )
  })

  it('gives no instrument where a length, a tempo, a key or a brightness is asked for', () => {
    const from = shelfOf(...notesOf('Cello', () => ({})))
    const types = (query: SoundQuery) =>
      new Set(searchLibrary(from, query).hits.map(({ entry }) => entry.type))
    expect(types({})).toEqual(new Set(['instrument', 'sound']))
    expect(types({ seconds: [0, 10] })).toEqual(new Set(['sound']))
    expect(types({ brightness: [0, 20000] })).toEqual(new Set(['sound']))
    expect(types({ tempo: 90 })).toEqual(new Set())
    expect(types({ key: { root: 0, mode: 'major' } })).toEqual(new Set())
  })

  it('puts sounds that are away last, and says so', () => {
    const sounds = madeShelf().map((sound): LibrarySound =>
      sound.name.startsWith('Dusty Snare')
        ? { ...sound, places: sound.places.map((place) => ({ ...place, away: true })) }
        : sound,
    )
    const { hits } = searchLibrary(shelf(sounds), { text: 'dusty snare', limit: 100 })
    expect(hits.slice(-3).every(({ entry }) => entry.name.startsWith('Dusty Snare'))).toBe(true)
    expect(hits.slice(-3).every(({ why }) => why.join(' ').includes('away'))).toBe(true)
    expect(hits.slice(0, -3).some(({ why }) => why.join(' ').includes('away'))).toBe(false)
  })

  it('takes a sound for away when all its places are, and an instrument when all its sounds are', () => {
    const away = (sound: LibrarySound): LibrarySound => ({
      ...sound,
      places: sound.places.map((place) => ({ ...place, away: true })),
    })
    const [here] = madeShelf()
    const copied = { ...here, places: [...here.places, ...away(here).places] }
    expect(why('', copied.name, shelf([copied]))).toEqual([])
    const gone = shelf(cello.map(away))
    expect(why('', 'Small Cello', gone)?.join()).toMatch(/away/)
  })
})
