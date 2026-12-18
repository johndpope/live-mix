// What every variation of a sound keeps: what happens at one moment still
// does, nothing that comes late is lost, and it is as loud as the first.

import { beforeAll, describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type RenderSoundOptions } from '../sound'
import { readAssetsFromSource } from './support'
import {
  brightness,
  decibels,
  heard,
  type Heard,
  loudest,
  onsets,
  RATE,
  rendered,
  strongest,
  truePeak,
} from './sound-support'

beforeAll(readAssetsFromSource)

/** When a channel is first heard, in seconds. */
function begins(x: Float32Array): number {
  let most = 0
  for (const sample of x) most = Math.max(most, Math.abs(sample))
  return x.findIndex((sample) => Math.abs(sample) > most / 10) / RATE
}

/** The first so many variations of a recipe, after the recipe itself. */
const varied = (recipe: object, count: number) =>
  Promise.all(Array.from({ length: count }, (_, n) => rendered(recipe, { variation: n + 1 })))

/** Holds the first so many variations to the loudness of the recipe itself, and to its peak. */
async function asLoud(recipe: object, count: number, options: RenderSoundOptions): Promise<void> {
  const first = loudest(await rendered(recipe, options))
  for (let variation = 1; variation <= count; variation += 1) {
    const sound = await rendered(recipe, { ...options, variation })
    expect(Math.abs(loudest(sound) - first), `variation ${variation}`).toBeLessThan(1)
    expect(truePeak(sound), `variation ${variation}`).toBeLessThan(-0.9)
  }
}

describe('a variation', () => {
  it('comes at another time, with what happens at one moment still at one', async () => {
    const pip = { kind: 'tone', pluck: 0.9, width: 0, at: 1 }
    const layers = { left: { ...pip, pan: -1 }, right: { ...pip, pan: 1 } }
    const at = (await varied({ vary: 1, layers }, 12)).map(({ left, right }) => {
      expect(Math.abs(begins(left) - begins(right))).toBeLessThan(0.001)
      return begins(left)
    })
    expect(Math.max(...at) - Math.min(...at)).toBeGreaterThan(0.05)
    for (const time of at) expect(Math.abs(time - 1)).toBeLessThan(0.16)
  })

  it.each([
    { whole: {}, again: { times: 5 } },
    { whole: { seconds: 3 }, again: {} },
    { whole: { seconds: 3, loop: true }, again: {} },
  ])('has what came with the fourth beat come with it still: $whole', async ({ whole, again }) => {
    const pip = { kind: 'tone', pluck: 0.9, seconds: 0.05, width: 0 }
    const layers = {
      beat: { ...pip, pan: -1, repeat: { ...again, every: 0.5, vary: 0 } },
      bell: { ...pip, pan: 1, at: 1.5 },
    }
    for (const { left, right } of await varied({ ...whole, vary: 1, layers }, 6)) {
      const [beats, bell] = [left, right].map((x) => onsets(heard(x, x, RATE)))
      expect(bell).toEqual([beats[3]])
    }
  })

  it('goes on until the sound ends, however much quicker it is', async () => {
    const pip = { kind: 'tone', pluck: 0.9, seconds: 0.05, repeat: { every: 0.2, vary: 0 } }
    for (const sound of await varied({ seconds: 3, vary: 1, layers: { pip } }, 6)) {
      expect(onsets(sound).pop()).toBeGreaterThan(3 - 0.21)
    }
  })

  it.each([
    { kind: 'tone', seconds: 0.5, pitch: 1000 },
    { kind: 'struck', material: 'metal', size: 0.1, pitch: 1000, ring: 1 },
    { kind: 'played', sound: 'mallets', notes: 'B5:0.5' },
  ])('is higher or lower as a whole, so that what was in tune still is: %o', async (other) => {
    const layers = {
      low: { kind: 'tone', seconds: 0.5, pitch: 400, width: 0, pan: -1 },
      high: { ...other, width: 0, pan: 1 },
    }
    /** The strongest tone over a frequency, in semitones over 400 Hz. */
    const note = (x: Float32Array, from: number): number =>
      12 * Math.log2(strongest(heard(x, x, RATE), from) / 400)
    const first = await rendered({ layers })
    const between = note(first.right, 700) - note(first.left, 100)
    const lows = (await varied({ vary: 1, layers }, 8)).map(({ left, right }) => {
      const low = note(left, 100)
      expect(Math.abs(note(right, 700) - low - between)).toBeLessThan(0.15)
      return low
    })
    // A tone goes up or down by half a semitone at most.
    expect(Math.max(...lows) - Math.min(...lows)).toBeGreaterThan(0.3)
    for (const semitones of lows) expect(Math.abs(semitones)).toBeLessThan(0.52)
  })

  it('has its layers at other levels, and what is in them a little otherwise', async () => {
    const call = { kind: 'voiced', seconds: 0.5, breath: 0, roughness: 0, wobble: 0, width: 0 }
    const layers = {
      hum: { kind: 'tone', seconds: 0.5, width: 0, pan: -1 },
      call: { ...call, pan: 1 },
    }
    const side = (x: Float32Array): Heard => heard(x, x, RATE)
    // How much louder one is than the other, and how bright the throat is over its own pitch.
    const all = async (vary: number): Promise<readonly [number[], number[]]> => {
      const sounds = await varied({ vary, layers }, 8)
      return [
        sounds.map(({ left, right }) => loudest(side(right)) - loudest(side(left))),
        sounds.map(({ right }) => Math.log2(brightness(side(right)) / strongest(side(right), 60))),
      ]
    }
    const from = (values: number[]): number => Math.max(...values) - Math.min(...values)
    const [[levels, throats], [evenLevels, oneThroat]] = [await all(1), await all(0)]
    expect(from(levels)).toBeGreaterThan(2)
    expect(from(evenLevels)).toBeLessThan(0.5)
    expect(from(throats)).toBeGreaterThan(0.15)
    expect(from(oneThroat)).toBeLessThan(0.05)
  })

  it('loses nothing that comes just before the end', async () => {
    const layers = { blip: { kind: 'tone', seconds: 0.05, at: 1.9 } }
    for (const sound of await varied({ seconds: 2, vary: 1, layers }, 24)) {
      expect(decibels(sound.mid)).toBeGreaterThan(-40)
    }
  })

  it.each([
    { last: { at: 57 }, of: 'one that comes once' },
    { last: { repeat: { times: 5, every: 14, vary: 0 } }, of: 'the last of several' },
  ])('loses nothing that comes just before a minute is over: $of', async ({ last }) => {
    const blip = { kind: 'tone', seconds: 0.05 }
    const layers = { first: blip, last: { ...blip, ...last } }
    const often = onsets(await rendered({ layers })).length
    // One of these four would be so much slower that the last came when nothing more is kept.
    for (let variation = 1; variation <= 4; variation += 1) {
      const sound = await rendered({ vary: 1, layers }, { variation })
      expect(onsets(sound), `variation ${variation}`).toHaveLength(often)
    }
  })

  it('is the same where the first is handed in as where it is made for it', async () => {
    const layers = { knock: { kind: 'struck' }, hum: { kind: 'tone', seconds: 0.4, level: -12 } }
    const recipe = { vary: 1, layers }
    const { left, right, rate } = await rendered(recipe)
    const first = { channels: [left, right], sampleRate: rate }
    const [made, known] = [
      await rendered(recipe, { variation: 3 }),
      await rendered(recipe, { variation: 3, first }),
    ]
    expect(known).toEqual(made)
    // It is brought to what was handed in, whatever that is.
    const quiet = { ...first, channels: first.channels.map((x) => x.map((sample) => sample / 4)) }
    const under = await rendered(recipe, { variation: 3, first: quiet })
    expect(loudest(made) - loudest(under)).toBeCloseTo(12, 0)
  })

  const recording = new Float32Array(RATE / 2)
  const draw = seededRandom(1, 'recording')
  for (let i = 0; i < recording.length; i += 1) {
    recording[i] = (2 * draw() - 1) * Math.exp((-12 * i) / recording.length)
  }

  it.each([
    { kind: 'struck', material: 'metal' },
    { kind: 'rubbed' },
    { kind: 'scattered', material: 'glass' },
    { kind: 'burst' },
    { kind: 'blown' },
    { kind: 'poured' },
    { kind: 'humming' },
    { kind: 'walking', seconds: 2 },
    { kind: 'voiced' },
    { kind: 'tone', wave: 'saw' },
    { kind: 'played', sound: 'mallets', notes: 'C4:0.3 G4:0.3' },
    { kind: 'recorded', sound: 'own' },
  ])('is as loud as the first: %o', async (layer) => {
    const sounds = () => ({ channels: [recording], sampleRate: RATE })
    await asLoud({ vary: 1, layers: { layer } }, 3, { sounds })
  })

  // A click is all peak, and at the rate of a file it is sharper than at half of that.
  it.each([
    { seed: 1, layer: { kind: 'struck', size: 0.1, hardness: 1 } },
    { seed: 1, layer: { kind: 'scattered', hardness: 1 } },
    { seed: 1, layer: { kind: 'scattered', density: 0.2, hardness: 1 } },
    { seed: 5, layer: { kind: 'poured', amount: 0.05, depth: 0 } },
    { seed: 43, layer: { kind: 'poured', amount: 0.05, depth: 0 } },
    { seed: 20, layer: { kind: 'scattered', material: 'embers' } },
  ])('is as loud as the first where it is all clicks: %o', async ({ seed, layer }) => {
    await asLoud({ seed, vary: 1, layers: { layer } }, 8, { sampleRate: 48_000 })
  })
})
