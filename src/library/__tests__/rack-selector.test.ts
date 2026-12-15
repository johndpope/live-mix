// What the selector of a rack or of a sampler chooses between: what stands under
// it, and the takes of one sound, which are played in turn.

import { describe, expect, it } from 'vitest'

import { parseRack } from '../formats/rack'
import { liveFile, part, rack, type RackPart, sampler, simple } from './fixtures/rack-writer'

describe('the selector of a rack or a sampler', () => {
  it('has takes of one sound played in turn where nothing but their number tells them apart', () => {
    const takes = (note: string, root: number): RackPart[] =>
      [
        [0, 41],
        [42, 84],
        [85, 127],
      ].map(([low, high], i) =>
        part(`Reed held ${note} RR${i + 1}`, { root, keys: [root, root], selector: [low, high] }),
      )
    const { map, warnings } = parseRack(
      liveFile(sampler({ selector: 30, parts: [...takes('C3', 60), ...takes('D3', 62)] })),
    )
    expect(map.zones.map(({ name, roundRobin }) => [name, roundRobin])).toEqual([
      ['Reed held C3 RR1', { group: 1, position: 1, length: 3 }],
      ['Reed held C3 RR2', { group: 1, position: 2, length: 3 }],
      ['Reed held C3 RR3', { group: 1, position: 3, length: 3 }],
      ['Reed held D3 RR1', { group: 2, position: 1, length: 3 }],
      ['Reed held D3 RR2', { group: 2, position: 2, length: 3 }],
      ['Reed held D3 RR3', { group: 2, position: 3, length: 3 }],
    ])
    expect(warnings).toEqual([
      'Its selector chooses between takes of one sound. They are played in turn.',
    ])
  })

  it('has chains played in turn in the same way, the first of them without a number', () => {
    const chain = (low: number, ...names: string[]) => ({
      selector: [low, low + 31] as const,
      devices: names.map((name) => simple(name)),
    })
    const text = liveFile(
      rack({
        chains: [
          chain(32, 'Shaken _1', 'Air take 2'),
          chain(0, 'Shaken ', 'Air take 1'),
          chain(64, 'Shaken _2', 'Air take 3'),
        ],
      }),
    )
    expect(
      parseRack(text).map.zones.map(({ name, roundRobin }) => [name, roundRobin?.position]),
    ).toEqual([
      // In the order of the selector, and all that is in a chain at once.
      ...[
        ['Shaken _1', 2],
        ['Air take 2', 2],
      ],
      ...[
        ['Shaken ', 1],
        ['Air take 1', 1],
      ],
      ...[
        ['Shaken _2', 3],
        ['Air take 3', 3],
      ],
    ])
  })

  it.each<[string, readonly (readonly [name: string, more?: RackPart])[]]>([
    ['notes', [['Harp C3'], ['Harp C4']]],
    ['words', [['Harp soft'], ['Harp loud']]],
    ['numbers of machines', [['Kick 808'], ['Kick 909']]],
    ['two numbers', [['Harp 1 2'], ['Harp 2 3']]],
    ['their level too', [['Harp 1'], ['Harp 2', { volume: 2 }]]],
    ['their keys too', [['Harp 1'], ['Harp 2', { keys: [0, 60] }]]],
    ['their velocities too', [['Harp 1'], ['Harp 2', { velocities: [40, 127] }]]],
    ['their roots too', [['Harp 1'], ['Harp 2', { root: 61 }]]],
    ['nothing at all', [['Harp 1'], ['Harp 1']]],
  ])('chooses by where it stands between what %s tell apart', (_what, two) => {
    const parts = two.map(([name, more], i) =>
      part(name, { selector: i === 0 ? [0, 63] : [64, 127], ...more }),
    )
    const at = (selector: number) => {
      const { map, warnings } = parseRack(liveFile(sampler({ selector, parts })))
      expect(map.zones).toHaveLength(1)
      expect(map.zones[0].roundRobin).toBeUndefined()
      return [map.zones[0].name, ...warnings]
    }
    const [first, second] = two.map(([name]) => name)
    expect(at(10)).toEqual([
      first,
      `Its selector stays where it stands, so only what it lets through there is played. Left out: "${second}".`,
    ])
    expect(at(64)).toEqual([
      second,
      `Its selector stays where it stands, so only what it lets through there is played. Left out: "${first}".`,
    ])
  })

  it('has takes in turn whose number stands in the middle of their names', () => {
    const parts = ['Harp RR1 C3', 'Harp RR2 C3'].map((name, i) =>
      part(name, { selector: i === 0 ? [0, 63] : [64, 127] }),
    )
    const { map } = parseRack(liveFile(sampler({ parts })))
    expect(map.zones.map(({ roundRobin }) => roundRobin?.position)).toEqual([1, 2])
  })

  it('has chains in turn that share a sample, where another tells them apart', () => {
    const chains = [1, 2].map((take) => ({
      selector: [take * 10, take * 10 + 9] as const,
      devices: [simple(`Stick ${take}`), simple('Room')],
    }))
    const { map } = parseRack(liveFile(rack({ chains })))
    expect(map.zones.map(({ name, roundRobin }) => [name, roundRobin?.position])).toEqual([
      ['Stick 1', 1],
      ['Room', 1],
      ['Stick 2', 2],
      ['Room', 2],
    ])
  })

  it('chooses between chains by where it stands in their rack, and says which are left', () => {
    const chains = [
      { name: 'Bowed', selector: [0, 63] as const, devices: [simple('Bow')] },
      { name: 'Plucked', selector: [64, 100] as const, devices: [simple('Pluck')] },
      // With no name of its own it goes by what is in it.
      { selector: [101, 127] as const, devices: [simple('Knock'), simple('Scratch')] },
    ]
    const { map, warnings } = parseRack(liveFile(rack({ selector: 70, chains })))
    expect(map.zones.map(({ name }) => name)).toEqual(['Pluck'])
    expect(warnings).toEqual([
      'Its selector stays where it stands, so only what it lets through there is played. Left out: "Bowed", "Knock", "Scratch".',
    ])
  })

  it('leaves takes as they are in a chain that it chooses', () => {
    const takes = (...names: readonly [string, string]) =>
      sampler({
        parts: names.map((name, i) => part(name, { selector: i === 0 ? [0, 63] : [64, 127] })),
      })
    const chains = [
      { selector: [0, 63] as const, devices: [takes('Tom 1', 'Tom 2')] },
      { selector: [64, 127] as const, devices: [takes('Tom 3', 'Tom 4')] },
    ]
    const { map } = parseRack(liveFile(rack({ selector: 64, chains })))
    expect(map.zones.map(({ name, roundRobin }) => [name, roundRobin?.position])).toEqual([
      ['Tom 3', 1],
      ['Tom 4', 2],
    ])
  })

  it('leaves what is there wherever it stands, and takes where they overlap', () => {
    const { map } = parseRack(
      liveFile(
        sampler({
          selector: 70,
          parts: [
            part('Tine 1', { selector: [0, 80] }),
            // It is there with the first one between 60 and 80, so the two are no takes.
            part('Tine 2', { selector: [60, 127] }),
            part('Body', { selector: [0, 127] }),
          ],
        }),
      ),
    )
    expect(map.zones.map(({ name, roundRobin }) => [name, roundRobin])).toEqual([
      ['Tine 1', undefined],
      ['Tine 2', undefined],
      ['Body', undefined],
    ])
  })
})
