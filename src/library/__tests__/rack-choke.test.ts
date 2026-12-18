// The pads of a drum rack that silence each other: a rack puts some of them
// into one group, as the hats of a kit.

import { describe, expect, it } from 'vitest'

import { parseRack } from '../formats/rack'
import { endingsIn } from './fixtures/endings'
import { liveFile, part, rack, type RackChain, sampler, simple } from './fixtures/rack-writer'

const drums = (chains: readonly RackChain[]): string => rack({ kind: 'DrumGroupDevice', chains })

/** The pad of a key, which is sent on as the note its sample was recorded at. */
const pad = (key: number, name: string, choke?: number): RackChain => ({
  ...{ pad: [128 - key, 60], choke },
  devices: [simple(name)],
})

/** Whose strokes end whose, by the names of their samples: `Closed ends Open`. */
function endings(text: string): string[] {
  const { map, warnings } = parseRack(text)
  expect(warnings.filter((said) => !said.includes('in turn'))).toEqual([])
  return endingsIn(map)
}

describe('the pads of a drum rack that are in one group', () => {
  it('end each other, and none of them itself', () => {
    const text = liveFile(
      drums([pad(36, 'Kick'), pad(42, 'Closed', 1), pad(46, 'Open', 1), pad(49, 'Crash', 0)]),
    )
    expect(endings(text)).toEqual(['Closed ends Open', 'Open ends Closed'])
    // As the file has the group: a number of its own on the element, and nothing to move it by.
    expect(text).toContain('<ChokeGroup Value="1" />')
    const { zones } = parseRack(text).map
    expect(zones.map((zone) => 'choke' in zone)).toEqual([false, true, true, false])
    // Nothing says how fast one goes.
    expect(zones.map(({ choke }) => choke?.fadeSec)).toEqual([...new Array<undefined>(4)])
  })

  it('are apart from those of another group', () => {
    const text = liveFile(
      drums([
        ...[pad(42, 'Closed', 1), pad(46, 'Open', 1), pad(44, 'Pedal', 1)],
        ...[pad(71, 'Short', 16), pad(72, 'Long', 16)],
      ]),
    )
    expect(endings(text)).toEqual([
      ...['Closed ends Open', 'Closed ends Pedal'],
      ...['Open ends Closed', 'Open ends Pedal'],
      ...['Pedal ends Closed', 'Pedal ends Open'],
      ...['Short ends Long', 'Long ends Short'],
    ])
  })

  it('say nothing where a pad is in its group alone, or with one that plays nothing', () => {
    const empty = { pad: [84, 60] as const, choke: 2, devices: [] }
    const { zones } = parseRack(
      liveFile(drums([pad(42, 'Closed', 1), pad(46, 'Open', 2), empty, pad(36, 'Kick')])),
    ).map
    expect(zones).toHaveLength(3)
    expect(zones.some((zone) => 'choke' in zone)).toBe(false)
  })

  it('have all that sounds on a pad for one drum, whether in its device, in a rack or in another chain', () => {
    const inside = rack({
      chains: [
        { name: 'top', devices: [simple('Open top')] },
        { name: 'low', devices: [simple('Open low')] },
      ],
    })
    const text = liveFile(
      drums([
        pad(42, 'Closed', 1),
        { pad: [82, 60], choke: 1, devices: [inside] },
        pad(46, 'Open noise', 1),
      ]),
    )
    const open = ['Open top', 'Open low', 'Open noise']
    expect(endings(text)).toEqual([
      ...open.map((name) => `Closed ends ${name}`),
      ...open.map((name) => `${name} ends Closed`),
    ])
  })

  it('have the takes of a pad for one drum, which play in turn', () => {
    const takes = sampler({
      parts: [1, 2].map((take) => part(`Open ${take}`, { selector: [take, take] })),
    })
    const text = liveFile(
      drums([pad(42, 'Closed', 3), { pad: [82, 60], choke: 3, devices: [takes] }]),
    )
    expect(parseRack(text).map.zones.map(({ roundRobin }) => roundRobin?.position)).toEqual([
      ...[undefined, 1, 2],
    ])
    expect(endings(text)).toEqual([
      ...['Closed ends Open 1', 'Closed ends Open 2'],
      ...['Open 1 ends Closed', 'Open 2 ends Closed'],
    ])
  })

  it('are apart from those of another rack that has a group of the same number', () => {
    const one = drums([pad(42, 'Closed', 1), pad(46, 'Open', 1)])
    const other = drums([pad(50, 'Short', 1), pad(51, 'Long', 1)])
    const text = liveFile(rack({ chains: [{ devices: [one] }, { devices: [other] }] }))
    expect(endings(text)).toEqual([
      ...['Closed ends Open', 'Open ends Closed'],
      ...['Short ends Long', 'Long ends Short'],
    ])
  })

  it('are the pads of the outer rack where one lies in the pad of another', () => {
    // The inner one hears one note, so none of its own pads is there to end another.
    const inner = drums([
      { pad: [68, 60], choke: 5, devices: [simple('Open')] },
      { pad: [67, 60], choke: 5, devices: [simple('Never')] },
    ])
    const text = liveFile(
      drums([pad(42, 'Closed', 1), { pad: [82, 60], choke: 1, devices: [inner] }]),
    )
    expect(endings(text)).toEqual(['Closed ends Open', 'Open ends Closed'])
  })

  it('count only where they sound', () => {
    const silent = { ...pad(42, 'Closed', 1), speaker: false }
    expect(endings(liveFile(drums([silent, pad(46, 'Open', 1), pad(44, 'Pedal', 2)])))).toEqual([])
  })
})
