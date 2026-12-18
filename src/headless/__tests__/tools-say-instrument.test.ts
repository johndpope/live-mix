// How an instrument that is made here is told of: short, with what a next call
// needs in it, and in the words that calls are written in.

import { describe, expect, it } from 'vitest'

import { madeHeard } from '../../library/__tests__/made-sounds'
import { type OwnInstrument, spread, type Take } from '../../library/instruments/own'
import { type LibraryInstrument } from '../../library/types'
import { changeOf } from '../tools/own-named'
import { instrumentLines, lastsSaid, ownRangeSaid, sizeSaid } from '../tools/say-instrument'

const take = (name: string, more: Partial<Take> = {}): Take => ({
  sound: `lib:${name}`,
  name,
  ...more,
})

const NOTHING = { stops: {}, right: [], weak: [] }

/** A kit of these drums, from key 36 up. */
const kit = (drums: Readonly<Record<string, readonly Take[]>>, more = {}): OwnInstrument => ({
  keys: Object.entries(drums).map(([drum, takes], i) => ({
    ...{ key: 36 + i, low: 36 + i, high: 36 + i },
    ...{ drum, takes },
  })),
  ...NOTHING,
  ...more,
})

const notes = (keys: Readonly<Record<number, readonly Take[]>>): OwnInstrument => ({
  keys: spread(Object.entries(keys).map(([key, takes]) => ({ key: Number(key), takes }))),
  ...NOTHING,
})

const lines = (instrument: OwnInstrument) => instrumentLines(instrument, 'attic machine')

describe('what is told of a kit', () => {
  it('is a line for each drum, with what it plays, what is asked for and what it ends', () => {
    const machine = kit(
      {
        kick: [take('BD', { level: -2, tune: 1.5 })],
        snare: [take('SD one'), take('SD two')],
        'closed hat': [take('CH')],
        'open hat': [
          take('OH soft', { strength: [1, 80] }),
          take('OH hard', { strength: [81, 127] }),
        ],
      },
      { stops: { 'closed hat': ['open hat'] } },
    )
    expect(sizeSaid(machine)).toBe('a kit of 4 drums out of 6 recordings')
    expect(lines(machine)).toEqual([
      'kick: "BD" (level -2, tune 1.5)',
      'snare: "SD one" and "SD two" in turn',
      'closed hat: "CH". It stops the open hat',
      'open hat: "OH soft" for strokes of 1 to 80, "OH hard" for 81 to 127',
      'to play it: a part with {"sound":"attic machine"}, and in a section {"steps":{"kick":"x... x...","snare":".... x..."}}',
    ])
  })

  it('counts what would be too long to read', () => {
    const many = Array.from({ length: 7 }, (_, i) => take(`CH ${i + 1}`))
    const drums = Object.fromEntries(
      Array.from({ length: 30 }, (_, i) => [`pad ${i + 1}`, [take(`pad ${i + 1}`)]]),
    )
    const said = lines(kit({ 'closed hat': many, ...drums }))
    expect(said[0]).toBe('closed hat: "CH 1", "CH 2", "CH 3" and 4 more in turn')
    expect(said).toHaveLength(26)
    expect(said[24]).toBe('7 more drums: pad 24, pad 25, pad 26, pad 27, pad 28, pad 29, pad 30')
    expect(said.join('\n').length).toBeLessThan(1000)
  })

  it('says of what it was cut out, and what is right and weak in it', () => {
    const cut = kit(
      {
        kick: [take('jam at 1.2 s', { sound: 'lib:jam', from: 100, to: 200 })],
        snare: [take('jam at 3 s', { sound: 'lib:jam', from: 300, to: 400 })],
      },
      {
        ...{ right: ['A is put right.'], weak: ['B is weak.', 'C is as weak.'] },
        ...{ levels: 'Beside the kick: snare 2 dB.', note: 'The kick is heard as G1.' },
      },
    )
    expect(sizeSaid(cut)).toBe('a kit of 2 drums out of 2 strokes of one recording, "jam"')
    expect(lines(cut).slice(2, -1)).toEqual([
      'put right: A is put right.',
      'weak: B is weak.',
      'weak: C is as weak.',
      'levels: Beside the kick: snare 2 dB.',
      'note: The kick is heard as G1.',
    ])
  })

  it('takes a recording that two drums play for one', () => {
    const toms = kit({ 'tom 1': [take('tom')], 'tom 2': [take('tom', { tune: 5 })] })
    expect(sizeSaid(toms)).toBe('a kit of 2 drums out of one recording')
  })
})

describe('what is told of an instrument with notes', () => {
  it('is what lies on each key where there are few', () => {
    const guitar = notes({
      40: [take('low e')],
      45: [take('a soft', { strength: [1, 70] }), take('a hard', { strength: [71, 127] })],
      50: [take('d', { pan: -0.2 })],
    })
    expect(sizeSaid(guitar)).toBe('an instrument of 3 keys out of 4 recordings')
    expect(lines(guitar)).toEqual([
      'E2: "low e"',
      'A2: "a soft" for strokes of 1 to 70, "a hard" for 71 to 127',
      'D3: "d" (pan -0.2)',
      'it is played from E1 to D4',
      'to play it: a part with {"sound":"attic machine"}, and in a section {"notes":"E2:1 A2:1"}',
    ])
  })

  it('is one line of keys where they are strokes of one recording', () => {
    const at = (sec: number, more: Partial<Take> = {}): Take =>
      take(`evening at ${sec} s`, {
        sound: 'lib:evening',
        from: 100 * sec,
        to: 100 * sec + 50,
        ...more,
      })
    const cut = notes({
      40: [at(1), at(2), at(3), at(4)],
      43: [at(5)],
      45: [at(6, { strength: [1, 70] }), at(7, { strength: [71, 127] })],
      47: [
        at(8, { strength: [1, 70] }),
        at(9, { strength: [71, 127] }),
        at(10, { strength: [71, 127] }),
      ],
    })
    expect(sizeSaid(cut)).toBe(
      'an instrument of 4 keys out of 10 strokes of one recording, "evening"',
    )
    expect(lines(cut)[0]).toBe(
      'keys: E2 (4 in turn), G2, A2 (soft and hard), B2 (3 from soft to hard). It is played from E1 to B3',
    )
  })

  it('says nothing of strokes where those of a key are for all of them', () => {
    const all = [1, 127] as const
    const guitar = notes({
      40: [take('low e')],
      45: [take('a soft', { strength: all }), take('a hard', { strength: all })],
    })
    expect(lines(guitar)[1]).toBe('A2: "a soft" and "a hard" in turn')
  })

  it('is how many keys there are where they are many', () => {
    const large = notes(
      Object.fromEntries(
        Array.from({ length: 42 }, (_, i) => [
          40 + i,
          Array.from({ length: 1 + (i % 3) }, (__, n) => take(`${i} ${n}`)),
        ]),
      ),
    )
    expect(lines(large)[0]).toBe(
      'keys: 42 from E2 to A5, with 1 to 3 recordings each. It is played from E1 to A6',
    )
  })

  it('has another note of the only key to play it on', () => {
    expect(lines(notes({ 45: [take('a')] })).at(-1)).toContain('{"notes":"A2:1 E3:1"}')
  })
})

describe('the change that is shown for one', () => {
  it('counts from the level that is there, and says what comes of it', () => {
    const machine = kit({ kick: [take('BD')], snare: [take('SD', { level: 7.8 })] })
    expect(changeOf('attic machine', machine)).toBe(
      '{"from":"attic machine","change":{"drums":{"snare":{"level":5.8}}}}, which makes the snare 2 dB softer',
    )
    expect(changeOf('evening guitar@2', notes({ 45: [take('a')] }))).toBe(
      '{"from":"evening guitar@2","change":{"notes":{"A2":{"level":-2}}}}, which makes A2 2 dB softer',
    )
  })

  it('is not of a drum whose recordings have levels of their own, which would all be one then', () => {
    const snare = [take('SD 1', { level: 3 }), take('SD 2', { level: 1 })]
    const machine = kit({ kick: [take('BD', { level: 1 })], snare })
    expect(changeOf('attic machine', machine)).toContain('{"kick":{"level":-1}}')
  })
})

describe('how long a note of an instrument lasts', () => {
  const HEARD = madeHeard({ seconds: 60, sampleRate: 48_000 })
  /** What is said of parts of one long recording, each from one second to another. */
  const saidOf = (
    family: LibraryInstrument['family'],
    ...parts: readonly (readonly [from: number, to?: number])[]
  ): string[] => {
    const instrument: LibraryInstrument = {
      ...{ type: 'instrument', id: 'lib:guitarguitar', name: 'evening guitar', made: 'sfz' },
      family,
      zones: parts.map(([from, to], i) => ({
        ...{ sound: 'lib:evening', rootNote: 40 + i, lowNote: 40 + i, highNote: 40 + i },
        ...{ startFrame: 48_000 * from, ...(to !== undefined && { endFrame: 48_000 * to }) },
      })),
      ...{ lowNote: 40, highNote: 39 + parts.length, tags: [], notes: [], places: [] },
    }
    return lastsSaid(instrument, () => HEARD)
  }
  const GUITAR = { value: 'guitar', from: 'name', sure: 0.9 } as const

  it('is as long as the part of its recording that it plays, and not all of that', () => {
    expect(saidOf(GUITAR, [1, 1.42], [10, 13.3])).toEqual([
      'a note lasts as long as its recording: 0.42 s to 3.3 s. One that stops while it sounds rings on from there',
    ])
    // To the end of the recording, where nothing is said.
    expect(saidOf(GUITAR, [57.5])[0]).toMatch(/^a note lasts as long as its recording: 2\.5 s\. /)
  })

  it('is no longer than a recording that was hardly softer when it stopped, unless its name says that it was struck', () => {
    // Its sound alone could be that of much else.
    expect(saidOf({ ...GUITAR, from: 'sound' }, [1, 3])).toEqual([
      'a note lasts as long as its recording: 2 s. One that stops while it sounds rings on from there, where it is 6 dB softer by then',
    ])
  })

  it('is for good on the keys whose recordings go round, and is told of the others alone', () => {
    const flute: LibraryInstrument = {
      ...{ type: 'instrument', id: 'lib:fluteflute', name: 'evening flute', made: 'sfz' },
      family: { value: 'winds', from: 'name', sure: 0.9 },
      zones: [0, 1, 2, 2].map((up, i) => ({
        ...{ sound: 'lib:evening', rootNote: 60 + up, lowNote: 60 + up, highNote: 60 + up },
        startFrame: 48_000 * 10,
        // One of the two recordings of the last key has no place to go round in.
        ...(i < 3
          ? { loop: { startFrame: 500_000, endFrame: 600_000 } }
          : { endFrame: 48_000 * 12 }),
      })),
      ...{ lowNote: 60, highNote: 62, tags: [], notes: [], places: [] },
    }
    expect(lastsSaid(flute, () => HEARD)).toEqual([
      'C4 and C#4 go round in their recordings, so a note of them lasts for as long as it is held. One of the others lasts no longer than its recording: 2 s',
    ])
  })
})

describe('how far an instrument with notes goes from soft to hard', () => {
  /** What is said of keys, each with how loud its only recording is, or its soft one and its hard one. */
  const said = (...keys: readonly (readonly number[])[]): string[] => {
    const zones = keys.flatMap((levels, i) =>
      levels.map((db, n) => ({
        ...{ sound: `${db}`, rootNote: 48 + i, lowNote: 48 + i, highNote: 48 + i },
        ...(levels.length > 1 && (n === 0 ? { highVelocity: 70 } : { lowVelocity: 71 })),
      })),
    )
    return ownRangeSaid(zones, (sound) => madeHeard({ loudestDb: Number(sound) }))
  }

  it('is told by the keys that have a soft and a hard one: of the others nobody heard it', () => {
    const line = 'from pp to ff: 18 dB by its recordings. A part plays it so with "range":18'
    expect(said([-32, -14])).toEqual([line])
    expect(said([-20], [-32, -14], [-18], [-11])).toEqual([line])
    expect(said([-20], [-14], [-18])).toEqual([])
  })

  it('is told with how far it goes on each of them, where they are not alike', () => {
    expect(said([-30, -20], [-40, -20], [-47, -20], [-20], [-20], [-20])).toEqual([
      'from pp to ff: 20 dB by its recordings, 10 to 27 dB key by key. A part plays it so with "range":20',
    ])
    expect(said([-30, -20], [-36, -20])).toEqual([
      'from pp to ff: 16 dB by its recordings, 10 to 16 dB key by key. A part plays it so with "range":16',
    ])
    expect(said([-30, -20], [-32, -20], [-33, -20])).toEqual([
      'from pp to ff: 12 dB by its recordings. A part plays it so with "range":12',
    ])
  })
})
