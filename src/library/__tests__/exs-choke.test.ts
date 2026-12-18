// The groups of an .exs file that silence each other: those of the hats of a kit
// have one number for that, and those of a crash and the hand that stops it
// another.

import { describe, expect, it } from 'vitest'

import { parseExs } from '../formats/exs'
import { readInstrumentFile } from '../instrument-file'
import { endingsIn } from './fixtures/endings'
import { type ExsGroup, exsFile, type ExsZone } from './fixtures/exs-writer'
import { writtenBytes } from './fixtures/written-bytes'
import { madeSound } from './made-sounds'

/** An open hat and a closed one in one file, each in a group of its own, as the bytes lie. */
const HATS = writtenBytes(`
  010100 02  78000000              | of kind 2, a group of 120 bytes behind its head
    01000000 00000000 "TBOS"
    "Closed" 00*58
    00 00 03 00 04                 | 86: three of its notes at once, 88: the number it shares
    00 7F                          | 89: for every velocity
    00*66 00 00*6 FFFFFFFF 00      | 157: not on release
    00 007F 007F 00 00             | 169: no controller, 172: for every key, 175: no articulation
    00*28
  010100 02  78000000
    02000000 00000000 "TBOS"
    "Open" 00*60
    00 00 03 00 04
    00 7F
    00*66 00 00*6 FFFFFFFF 00
    00 007F 007F 00 00
    00*28
  010100 01  6C000000              | of kind 1, a zone of 108 bytes
    03000000 00000000 "TBOS"
    "Closed" 00*58
    03 2A 00 00 00 00              | 84: to its end and at one pitch, at key 42
    2A 2A 00 00 7F 00              | 90: on key 42, 93: for every velocity
    00000000 88130000              | 96: the frames from 0 to 5,000
    00*12
    00 00 00*46
    00 00*7
    00000000 00000000 00*12        | 172: of the first group, 176: from the first sound
  010100 01  6C000000
    04000000 00000000 "TBOS"
    "Open" 00*60
    03 2E 00 00 00 00
    2E 2E 00 00 7F 00              | 90: on key 46
    88130000 10270000              | 96: the frames from 5,000 to 10,000
    00*12
    00 00 00*46
    00 00*7
    01000000 00000000 00*12        | 172: of the second group
  010100 03  50020000              | of kind 3, a sound of 592 bytes
    05000000 00000200 "TBOS"
    "hats.wav" 00*56
    00*4 10270000 44AC0000         | 88: 10,000 frames, 92: 44,100 of them a second
    10000000 00*64                 | 96: of 16 bits
    "/Users/somebody/Music/Hats" 00*230
    "hats.wav" 00*248
`)

/** What a file comes to in which each group plays on a key of its own, or where its zones say. */
const read = (
  groups: readonly ExsGroup[],
  zones: readonly ExsZone[] = groups.map((_, group) => ({ group, keys: [40 + group, 40 + group] })),
) =>
  parseExs(
    exsFile({
      ...{ groups, samples: [{ folder: '/Library/Sounds', file: 'kit.wav' }] },
      zones: zones.map((zone) => ({ name: groups[zone.group ?? 0].name, ...zone })),
    }),
    'Made up',
  )

describe('the groups of an .exs file that have one number', () => {
  it('end each other, and none of them itself', () => {
    const { map, unsupported, warnings } = parseExs(HATS, 'Hats')
    expect(endingsIn(map)).toEqual(['Closed ends Open', 'Open ends Closed'])
    // Nothing that is known of the file says how fast one goes.
    expect(map.zones.map(({ choke }) => choke?.fadeSec)).toEqual([undefined, undefined])
    expect({ unsupported, warnings }).toEqual({ unsupported: [], warnings: [] })
  })

  it('are apart from those of another number, and from those of none', () => {
    const { map, unsupported } = read([
      ...['Kick', 'Snare'].map((name) => ({ name, cuts: 0 })),
      ...['Closed', 'Foot', 'Open'].map((name) => ({ name, cuts: 4 })),
      ...['Crash', 'Hand'].map((name) => ({ name, cuts: 9 })),
    ])
    expect(endingsIn(map)).toEqual([
      ...['Closed ends Foot', 'Closed ends Open'],
      ...['Foot ends Closed', 'Foot ends Open'],
      ...['Open ends Closed', 'Open ends Foot'],
      ...['Crash ends Hand', 'Hand ends Crash'],
    ])
    expect(map.zones.slice(0, 2).some((zone) => 'choke' in zone)).toBe(false)
    expect(unsupported).toEqual([])
  })

  it('are one drum with all of their zones each, and with those that share a key with them', () => {
    const { map } = read(
      ['Closed', 'Open', 'Open soft'].map((name) => ({ name, cuts: 4 })),
      [
        { group: 0, keys: [42, 42] },
        { name: 'Closed edge', group: 0, keys: [43, 43] },
        { group: 1, keys: [46, 46], velocities: [81, 127] },
        { group: 2, keys: [46, 46], velocities: [0, 80] },
      ],
    )
    expect(endingsIn(map)).toEqual([
      ...['Closed ends Open', 'Closed ends Open soft'],
      ...['Closed edge ends Open', 'Closed edge ends Open soft'],
      ...['Open ends Closed', 'Open ends Closed edge'],
      ...['Open soft ends Closed', 'Open soft ends Closed edge'],
    ])
  })

  it('count only where they play as a key is struck, and one alone ends nothing', () => {
    const at = (group: number): ExsZone => ({ group, keys: [46, 46] })
    const { map, unsupported } = read(
      [
        { name: 'Open', cuts: 4, articulation: 1 },
        { name: 'Let go', cuts: 4, onRelease: true },
        { name: 'With the wheel', cuts: 4, controller: 1, range: [64, 127] },
        { name: 'Another way', cuts: 4, articulation: 2 },
        { name: 'Ride', cuts: 5 },
      ],
      [...[0, 1, 2, 3].map(at), { group: 4, keys: [51, 51] }],
    )
    expect(map.zones.map(({ name }) => name)).toEqual(['Open', 'Ride'])
    expect(map.zones.some((zone) => 'choke' in zone)).toBe(false)
    expect(unsupported).toEqual([])
  })

  it('are read in a moment where thousands of them have one', () => {
    const chokes = (keysOf: (group: number) => [first: number, last: number]) => {
      const groups = Array.from({ length: 6000 }, (_, i) => ({ name: `Tick ${i}`, cuts: 7 }))
      const { map } = read(
        groups,
        groups.map((_, group) => ({ group, keys: keysOf(group) })),
      )
      return map.zones.map(({ choke }) => choke)
    }
    // On a key each, they are as many drums as there are keys, and each is ended by all of the others.
    const drums = chokes((group) => [group % 128, group % 128])
    expect(drums).toHaveLength(6000)
    expect(new Set(drums.map((choke) => choke?.group)).size).toBe(128)
    expect(drums.every((choke) => choke?.by?.length === 127)).toBe(true)
    // Where each has keys that no other has, they are not told of thousands.
    const ranges = chokes((group) => [group % 60, (group % 60) + Math.floor(group / 60)])
    expect(ranges).toHaveLength(6000)
    expect(ranges.every((choke) => (choke?.by?.length ?? 0) <= 128)).toBe(true)
  })
})

describe('a kit whose drums all lie in one file', () => {
  it('has them stop each other, each with all of its microphones, and says which', async () => {
    const drums = ['Kick', 'CH', 'Pedal Hat', 'OH']
    const near = drums.map((name, i) => ({ name, group: i, keys: [36 + i, 36 + i] as const }))
    // One group has what is heard of every hat from afar.
    const far = near.slice(1).map((zone) => ({ ...zone, group: 4 }))
    const made = await readInstrumentFile(
      exsFile({
        samples: [{ folder: '/Library/Sounds', file: 'kit.wav', frames: 70_000 }],
        groups: [...drums, 'Far'].map((name, i) => ({ name, cuts: i > 0 ? 4 : 0, voices: 3 })),
        zones: [...near, ...far].map((zone, i) => ({
          ...{ ...zone, options: 3 },
          frames: [10_000 * i, 10_000 * (i + 1)],
        })),
      }),
      'exs',
      {
        include: () => Promise.resolve(undefined),
        sound: (named, { name = named.name, from = 0 } = { from: 0, to: 0 }) =>
          Promise.resolve(madeSound(`${name}.wav`, { number: from })),
      },
      'Attic Kit',
    )
    if (!('zones' in made)) throw new Error(JSON.stringify(made))
    expect(made.notes).toEqual([
      'As its file says, "closed hat", "pedal hat" and "open hat" stop each other.',
    ])
  })
})
