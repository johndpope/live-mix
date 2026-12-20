// What moves in a piece as it is heard: how loud and how bright a sound is
// while an LFO or a curve has it, beside the same sound that stands still, and
// that an edge is no click.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { renderPiece } from '../piece/render'
import { pieceOf, STRICT } from './piece-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RATE = 48_000
/** As loud at every frequency, so that an octave more of it is 3.01 dB more. */
const NOISE = { sound: 'coloured-noise', params: { colour: 0, attack: 0.01, drift: 0, width: 0 } }

/** One part that holds a note for four bars, which are eight seconds. Nothing holds its loudest moments down. */
const holding = (note: string, keys: JsonObject, mix: JsonObject = {}): JsonObject => ({
  ...{ feel: STRICT, mix: { loudness: -36, fadeIn: 0, fadeOut: 0, ...mix } },
  parts: { keys },
  sections: { A: { bars: 4, play: { keys: `${note}:16` } } },
  form: 'A',
})

async function heard(document: JsonObject): Promise<Float32Array> {
  const { audio } = await renderPiece(await pieceOf(document), { sliceMs: 0 })
  return audio.channels[0]
}

/** How loud `moved` is beside `still` about a second, in dB: the gain that is between the two. */
function gainAt(moved: Float32Array, still: Float32Array, sec: number, wide = 0.004): number {
  let [both, own] = [0, 0]
  for (let i = Math.round((sec - wide / 2) * RATE); i < (sec + wide / 2) * RATE; i += 1) {
    both += moved[i] * still[i]
    own += still[i] ** 2
  }
  return 20 * Math.log10(both / own)
}

const powerAt = (sound: Float32Array, sec: number, wide: number): number => {
  const part = sound.subarray((sec - wide / 2) * RATE, (sec + wide / 2) * RATE)
  return 10 * Math.log10(part.reduce((sum, value) => sum + value ** 2, 0) / part.length)
}

describe('an LFO as it is heard', () => {
  it('makes a part louder and softer by its wave, and as often as it says to the end', async () => {
    const still = await heard(holding('C3', { sound: 'organ' }))
    const level = { lfo: 'sine', every: 0.4, from: -12, to: 0 }
    const moved = await heard(holding('C3', { sound: 'organ', moves: { level } }))
    // Five rounds a second. After forty of them a rate that is off by a thousandth is a dB beside the wave.
    const seconds = Array.from({ length: 700 }, (_, n) => 0.5 + n / 100)
    const gains = seconds.map((sec) => gainAt(moved, still, sec))
    const wave = seconds.map((sec) => -6 - 6 * Math.cos(2 * Math.PI * 5 * sec))
    // The whole is brought to a loudness, so it is louder by one and the same.
    const off = gains.reduce((sum, gain, n) => sum + gain - wave[n], 0) / gains.length
    const farthest = gains.reduce(
      (most, gain, n) => Math.max(most, Math.abs(gain - off - wave[n])),
      0,
    )
    expect(farthest).toBeLessThan(0.3)
  })
})

describe('a filter that wobbles', () => {
  // Three octaves of what is as loud everywhere are 9 dB, eight times a second.
  const effects = ['auto-filter']
  const moves = {
    'auto-filter.cutoffHz': { lfo: 'sine', every: 0.25, from: 400, to: 3200 },
  }
  const ROUND = RATE / 8

  /**
   * How far the loudness of a sound goes to and fro in a round, in dB, and how
   * many seconds after the beat it turns, by all of its rounds together.
   */
  function turning(sound: Float32Array): { goes: number; late: number } {
    const COUNT = 16
    const power = new Float64Array(COUNT)
    for (let i = RATE / 2; i < 7.5 * RATE; i += 1) {
      power[Math.floor(((i % ROUND) / ROUND) * COUNT)] += sound[i] ** 2
    }
    const [across, along] = [Math.cos, Math.sin].map((of) =>
      power.reduce((sum, each, n) => {
        return sum + 10 * Math.log10(each) * of((2 * Math.PI * (n + 0.5)) / COUNT)
      }, 0),
    )
    return {
      goes: (4 * Math.hypot(across, along)) / COUNT,
      // It is softest on the beat.
      late: (Math.atan2(-along, -across) / (2 * Math.PI)) * (ROUND / RATE),
    }
  }

  const open = { device: 'filter', params: { frequency: 20_000 } }

  it.each([
    ['on a part', holding('C4', { ...NOISE, effects, moves })],
    [
      'behind a node of the browser',
      holding('C4', { ...NOISE, effects: [open, ...effects], moves }),
    ],
    ['on the whole', holding('C4', NOISE, { effects, moves })],
  ])('goes all the way eight times a second, on its beat, %s', async (_, document) => {
    const { goes, late } = turning(await heard(document))
    expect(goes).toBeGreaterThan(3.01 * 3 - 1.2)
    expect(goes).toBeLessThan(3.01 * 3 + 0.6)
    expect(Math.abs(late)).toBeLessThan(0.02)
  })
})

describe('a filter that opens', () => {
  const [FROM, TO, LONG] = [200, 6400, 8]
  /** How far it is at most from where it should be. `gone` is the share of its octaves that is behind it when so much of the time is over. */
  const farthest = async (cutoff: JsonObject, gone: (share: number) => number): Promise<number> => {
    const moves = { 'auto-filter.cutoffHz': cutoff }
    const sound = await heard(holding('C4', { ...NOISE, effects: ['auto-filter'], moves }))
    // Counted from its end, where most comes through and least of it is by chance.
    const end = LONG - 0.5
    const should = (sec: number): number =>
      3.01 * Math.log2(TO / FROM) * (gone(sec / LONG) - gone(end / LONG))
    return [0.5, 1.5, 2.5, 3.5, 4.5, 5.5, 6.5]
      .map((sec) => powerAt(sound, sec, 0.6) - powerAt(sound, end, 0.6) - should(sec))
      .reduce((most, off) => Math.max(most, Math.abs(off)), 0)
  }

  it('lets through as many octaves more in each second, or few at first and many at last', async () => {
    const values = [FROM, TO]
    expect(await farthest({ values }, (share) => share)).toBeLessThan(1)
    expect(await farthest({ values, curve: 'ease-in' }, (share) => share ** 2)).toBeLessThan(1)
  })
})

describe('an edge as it is heard', () => {
  /** The most there is of what is very high within a hundredth of a second of some seconds. */
  const sharpest = (sound: Float32Array, seconds: readonly number[]): number =>
    seconds.reduce((most, sec) => {
      for (let i = Math.round((sec - 0.01) * RATE); i < (sec + 0.01) * RATE; i += 1) {
        const bend = sound[i] - 3 * sound[i - 1] + 3 * sound[i - 2] - sound[i - 3]
        most = Math.max(most, Math.abs(bend))
      }
      return most
    }, 0)

  it('is no click, however far a level goes there', async () => {
    const still = await heard(holding('C3', { sound: 'organ' }))
    const level = { lfo: 'square', every: 2, from: -60, to: 0 }
    const gated = await heard(holding('C3', { sound: 'organ', moves: { level } }))
    const loud = gainAt(gated, still, 0.75)
    // The same with nothing between its two ends: on for half a second, and off for as long.
    const cut = still.map(
      (value, i) => value * 10 ** (loud / 20) * (i % RATE < RATE / 2 ? 0.001 : 1),
    )
    const edges = Array.from({ length: 14 }, (_, n) => (n + 1) / 2)
    const beside = 20 * Math.log10(sharpest(gated, edges) / sharpest(cut, edges))
    // One that goes straight in dB is 39 dB softer: most of its way comes in its last moment.
    expect(beside).toBeLessThan(-45)
  })
})

describe('a kit whose tuning jumps', () => {
  /** A kick on each beat of two bars, as it is performed: some come a hair before their beat. */
  const kicks = (tune: JsonValue): Promise<Float32Array> =>
    heard({
      mix: { loudness: -36 },
      parts: { drums: 'club-kit' },
      sections: {
        A: {
          bars: 2,
          play: { drums: { steps: { kick: 'xxxxxxxx' }, step: 1 } },
          moves: { 'drums.club-kit.tune': tune },
        },
      },
    })

  it('has every stroke in the new tuning where it jumps a tenth of a beat before', async () => {
    const jumps = [1, 2, 3, 4, 5, 6, 7].flatMap((beat) => [
      [beat - 0.1, beat % 2 === 0 ? 5 : 0],
      [beat - 0.1, beat % 2 === 0 ? 0 : 5],
    ])
    const [low, high, moved] = [await kicks(0), await kicks(5), await kicks([[0, 0], ...jumps])]
    for (const beat of [1, 2, 3, 4, 5, 6, 7]) {
      const [its, other] = beat % 2 === 0 ? [low, high] : [high, low]
      const off = (from: Float32Array): number => {
        const [a, b] = [moved, from].map((each) =>
          each.subarray((beat / 2) * RATE).subarray(1000, 9000),
        )
        return a.reduce((sum, value, n) => sum + (value - b[n]) ** 2, 0)
      }
      expect(off(its), `beat ${beat}`).toBeLessThan(off(other) / 100)
    }
  })
})

describe('chance as it is heard', () => {
  it('is the same to the last bit each time a piece is made', async () => {
    const wobble = { lfo: 'random', every: 0.5, from: 300, to: 3000 }
    const moves = { 'auto-filter.cutoffHz': wobble }
    const drift = { lfo: 'drift', every: 2, from: -1, to: 1 }
    const document: JsonObject = {
      ...{ seed: 7, feel: STRICT },
      parts: {
        keys: {
          sound: 'dusk',
          group: 'band',
          effects: ['auto-filter'],
          moves: { ...moves, pan: drift },
        },
      },
      groups: { band: { effects: ['auto-filter'], moves } },
      sections: { A: { bars: 1, play: { keys: 'C3:4' } } },
      form: 'A',
    }
    const [once, again] = [await heard(document), await heard(document)]
    expect(once.length).toBeGreaterThan(2 * RATE)
    expect(Buffer.from(again.buffer).equals(Buffer.from(once.buffer))).toBe(true)
  })
})
