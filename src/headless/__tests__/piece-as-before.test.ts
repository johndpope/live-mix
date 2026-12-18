// Two short pieces that ask for nothing but notes, sounds and a mix, held to some
// of the samples they came with before a piece could be performed by a hand, and
// before what a person said of it was kept. All of that is asked for in a
// document. A piece that asks for none of it sounds as it did.
//
// Where one of these is meant to sound otherwise, say so in the changeset, and
// write its samples anew. The last time was for how the last step of a mix holds
// peaks down, which both of them need, by 3.5 and by 2.9 dB. With the step that
// was there before they still had the samples before.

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
      [0.3, 0.055735, 0.068617],
      [1, -0.108611, -0.167684],
      [1.7, -0.077226, -0.062389],
      [2.4, -0.027348, 0.015486],
      [3.1, 0.00992, -0.013461],
      [3.8, -0.054089, -0.076726],
      [4.5, 0.144832, 0.151733],
      [5.2, 0.002538, 0.021194],
      [5.9, -0.149233, -0.141174],
      [6.6, -0.099861, -0.116186],
      [7.3, 0.17612, 0.203078],
      [8, 0.063024, 0.057585],
      [8.7, -0.271794, -0.275023],
      [9.4, -0.002802, -0.005651],
      [10.1, 0.000598, 0.000735],
      [10.8, -0.000257, 0.00122],
      [11.5, -0.000421, -0.000008],
      [12.2, -0.001337, 0.00011],
      [12.9, 0.000913, 0.000771],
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
      [0.3, 0.048329, -0.003404],
      [1, -0.089012, -0.119002],
      [1.7, -0.050678, 0.046774],
      [2.4, 0.088157, 0.081825],
      [3.1, -0.08423, -0.022472],
      [3.8, -0.037175, 0.021127],
      [4.5, 0.137485, 0.151475],
      [5.2, -0.162706, -0.156523],
      [5.9, -0.037543, -0.065706],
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
