import { describe, expect, test } from 'vitest'

import { kitDrums } from '../../piece/drums'
import { drumRecorded, drumsByKey, generalKey } from '../drum-map'

describe('the key of a drum in the usual map', () => {
  test.each([
    // What a recording is read as.
    ...[
      ['kick', 36],
      ['snare', 38],
      ['hat', 42],
      ['open hat', 46],
      ['tom', 47],
      ['cymbal', 49],
    ],
    // What kits call theirs.
    ...[
      ['closed hat', 42],
      ['pedal hat', 44],
      ['floor tom', 43],
      ['low tom', 45],
      ['high tom', 50],
      ['crash', 49],
      ['ride', 51],
      ['ride bell', 53],
      ['rim', 37],
      ['clap', 39],
      ['shaker', 70],
      ['low conga', 64],
      ['Closed Hat', 42],
    ],
    // A second one of a kind has the other key that the map has for it, and a third the first again.
    ...[
      ['kick 2', 35],
      ['snare 2', 40],
      ['crash 2', 57],
      ['kick 3', 36],
      ['clap 2', 39],
    ],
  ] as const)('%s is %i', (name, key) => {
    expect(generalKey(name)).toBe(key)
  })

  test('is none for what the map has no word for', () => {
    expect(generalKey('stutter')).toBeUndefined()
  })
})

describe('the drums of a kit', () => {
  test('are told by the keys that play them', () => {
    const drums = drumsByKey(kitDrums('club-kit') ?? {})
    expect(drums.get(60)).toEqual({ drum: 'kick', key: 36 })
    expect(drums.get(67)).toEqual({ drum: 'open hat', key: 46 })
  })

  test('have keys of their own where the map has no word for any of them', () => {
    const drums = drumsByKey(kitDrums('glitch-kit') ?? {})
    const keys = [...drums.values()].map(({ key }) => key)
    expect(new Set(keys).size).toBe(12)
    for (const key of keys) {
      expect(key).toBeGreaterThanOrEqual(35)
      expect(key).toBeLessThanOrEqual(81)
    }
  })
})

describe('the drum that a recording is of', () => {
  test.each([
    ['Kick 01', 'kick', 'kick', 36],
    ['Low thing', 'kick', 'kick', 36],
    ['Hat open 3', 'hats', 'open hat', 46],
    ['Hat 3', 'hats', 'closed hat', 42],
    ['Clap, two hands', 'snare', 'clap', 39],
    ['Crash long', 'percussion', 'crash', 49],
    // What nobody has a name for is some percussion: a woodblock in the map.
    ['Pebble on tin', 'percussion', 'percussion', 77],
  ] as const)('%s as %s is a %s', (name, role, drum, key) => {
    expect(drumRecorded({ name, role })).toEqual({ drum, key })
  })

  test('is none where it is a whole beat, or no drum', () => {
    expect(drumRecorded({ name: 'Kick and snare', role: 'drums' })).toBeUndefined()
    expect(drumRecorded({ name: 'Kick bass', role: 'bass' })).toBeUndefined()
  })
})
