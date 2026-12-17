// Recordings that were measured, as the instrument that is made of them.

import { describe, expect, it } from 'vitest'

import { assembled } from '../assembled'
import { heard, note } from './made-strokes'

describe('an instrument out of what was measured', () => {
  it('plays each note as far as halfway to the next, and is put right', () => {
    const keys = [
      { key: 45, takes: [note(45, -20)] },
      { key: 40, takes: [note(40, -18, 5)] },
    ]
    expect(assembled(keys)).toEqual({
      keys: [
        {
          ...{ key: 40, low: 28, high: 42 },
          takes: [{ sound: 'lib:40 at -18', name: '40 at -18', cents: -5, gainDb: -1 }],
        },
        {
          ...{ key: 45, low: 43, high: 57 },
          takes: [{ sound: 'lib:45 at -20', name: '45 at -20', gainDb: 1 }],
        },
      ],
      stops: {},
      right: [
        '1 of its 2 recordings is tuned, by -5 cents.',
        '2 of its 2 recordings are brought to the level of the others, by -1 to 1 dB.',
      ],
      weak: [],
    })
  })

  it('has each drum on its own key, and says what whoever put it together has to say', () => {
    const keys = [
      { key: 38, drum: 'snare', takes: [heard('b', {}), heard('c', {})] },
      { key: 36, drum: 'kick', takes: [heard('a', {})] },
    ]
    const stops = { snare: ['kick'] }
    const made = assembled(keys, { stops, right: ['One.'], weak: ['Two.'] })
    expect(made.keys.map(({ drum, key, low, high }) => [drum, key, low, high])).toEqual([
      ['kick', 36, 36, 36],
      ['snare', 38, 38, 38],
    ])
    expect(made).toMatchObject({ stops, right: ['One.'] })
    expect(made.weak).toEqual(['Two.', expect.stringMatching(/^kick has one recording,/)])
  })

  it('keeps the keys that each note is played on where they are given', () => {
    const keys = [
      { ...{ key: 40, low: 40, high: 41 }, takes: [note(40)] },
      { ...{ key: 45, low: 42, high: 45 }, takes: [note(45)] },
    ]
    expect(assembled(keys).keys).toMatchObject([
      { low: 40, high: 41 },
      { low: 42, high: 45 },
    ])
  })
})
