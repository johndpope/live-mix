// Two short pieces that ask for nothing but notes, sounds and a mix, held to some
// of the samples they came with before a piece could be performed by a hand, and
// before what a person said of it was kept. All of that is asked for in a
// document. A piece that asks for none of it sounds as it did.
//
// Where one of these is meant to sound otherwise, say so in the changeset, and
// write its samples anew.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { renderPiece } from '../piece/render'
import { pieceOf } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

interface AsBefore {
  readonly name: string
  readonly document: JsonObject
  readonly seconds: number
  /** A second of it, and what its left and its right side are there. */
  readonly samples: readonly (readonly [sec: number, left: number, right: number])[]
}

const PIECES: readonly AsBefore[] = [
  {
    name: 'a band with a group, two spaces and a level that moves',
    document: {
      tempo: 104,
      key: 'D minor',
      seed: 5,
      parts: {
        keys: { sound: 'felt-piano', group: 'band', pan: -0.2, send: { room: -10, echo: -16 } },
        chords: { sound: 'tine-piano', group: 'band', effects: [{ device: 'saturator' }] },
        bass: { sound: 'string-bass' },
        drums: { sound: 'club-kit' },
      },
      groups: { band: { effects: [{ device: 'compressor' }] } },
      spaces: { room: 'hall-reverb', echo: { device: 'delay', params: { timeSec: 0.3 } } },
      sections: {
        A: {
          bars: 2,
          chords: 'Dm9 | Gm7',
          play: {
            keys: 'D5:1 F5:0.5 A5:0.5 G5:2@60 | F5:1.5 E5:0.5 D5:2',
            chords: { follow: 'chords', range: ['C3', 'A4'] },
            bass: { follow: 'bass', line: 'walk' },
            drums: { steps: { kick: 'x...x...x...x...', snare: '....X.......X...' } },
          },
          moves: { 'keys.level': [-8, 0] },
        },
        B: { like: 'A', chords: 'Bbmaj7 | A7', play: { drums: 'off' } },
      },
      form: 'A B',
      mix: { loudness: -14, effects: [{ device: 'tape' }] },
    },
    seconds: 13.2,
    samples: [
      [0.3, 0.059793, 0.073613],
      [1, -0.108909, -0.168145],
      [1.7, -0.078337, -0.063286],
      [2.4, -0.026654, 0.015093],
      [3.1, 0.009541, -0.012947],
      [3.8, -0.054514, -0.077329],
      [4.5, 0.142581, 0.149374],
      [5.2, 0.002611, 0.021811],
      [5.9, -0.157982, -0.14945],
      [6.6, -0.107606, -0.125197],
      [7.3, 0.191902, 0.221275],
      [8, 0.069152, 0.063184],
      [8.7, -0.299527, -0.303084],
      [9.4, -0.003097, -0.006245],
      [10.1, 0.000662, 0.000814],
      [10.8, -0.000285, 0.001352],
      [11.5, -0.000467, -0.000008],
      [12.2, -0.001483, 0.000122],
      [12.9, 0.001013, 0.000855],
    ],
  },
  {
    name: 'a round in five that swings, with a roll and a part that is late',
    document: {
      tempo: 96,
      meter: '5/4',
      key: 'E major',
      seed: 11,
      loop: true,
      feel: { swing: 0.6, loose: 0.4, touch: 0.3 },
      parts: {
        pad: { sound: 'aurora', send: { deep: -10 } },
        low: { sound: 'deep-roots', level: -2, feel: { late: 0.4 } },
        plucked: { sound: 'guitar', feel: { roll: 0.6 }, pan: 0.3 },
      },
      spaces: { deep: 'bloom-reverb' },
      sections: {
        A: {
          bars: 2,
          chords: 'Emaj9 | C#m7',
          play: {
            pad: { follow: 'chords' },
            low: { hold: 'E2' },
            plucked: '[E3 B3 G#4]:1 B4:0.5 G#4:0.5 r:1 F#4:2 | [C#3 G#3 E4]:2 E4:0.5 D#4:0.5 C#4:2',
          },
        },
      },
      form: 'A',
      mix: { loudness: -16 },
    },
    seconds: 6.25,
    samples: [
      [0.3, 0.047751, -0.003363],
      [1, -0.088342, -0.118107],
      [1.7, -0.050438, 0.046553],
      [2.4, 0.087485, 0.081201],
      [3.1, -0.084354, -0.022505],
      [3.8, -0.035324, 0.020075],
      [4.5, 0.133139, 0.146686],
      [5.2, -0.159459, -0.153399],
      [5.9, -0.037071, -0.06488],
    ],
  },
]

describe('a piece that asks for nothing that came later', () => {
  it.each(PIECES)('sounds as it did: $name', async ({ document, seconds, samples }) => {
    const { audio } = await renderPiece(await pieceOf(document))
    const { channels, sampleRate } = audio
    expect(channels[0].length / sampleRate).toBe(seconds)
    const now = samples.map(([sec]) => [
      sec,
      ...channels.map((channel) => channel[Math.round(sec * sampleRate)]),
    ])
    const before = samples.map(([sec, ...sides]) => [
      sec,
      ...sides.map((side): unknown => expect.closeTo(side, 5)),
    ])
    expect(now).toEqual(before)
  })
})
