// The two kinds that play what is there already: notes on an instrument of
// the package, and a sound that was recorded. What is measured is what each
// handle says it does, and that the sound is still the one that was handed in.

import { beforeAll, describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { KINDS } from '../sound'
import { readAssetsFromSource } from './support'
import {
  apart,
  brightness,
  decibels,
  heard,
  type Heard,
  joins,
  lasting,
  layered,
  octaves,
  onsets,
  part,
  RATE,
  rendered,
  tone,
  turnsOf,
} from './sound-support'

beforeAll(readAssetsFromSource)

const bright = (sound: Heard): number => octaves(brightness(sound))
const pitch = (sound: Heard): number => octaves(tone(sound))
const ringing = (sound: Heard): number => octaves(lasting(sound))

describe('notes that are played', () => {
  const line = { kind: 'played', sound: 'mallets', notes: 'C4:0.3 C5:0.3 G5:0.6' }

  turnsOf(KINDS.played.handles, line, [
    {
      handle: 'sound',
      says: 'another instrument is another sound',
      from: {},
      to: { sound: 'organ' },
      measure: (sound) =>
        decibels(part(sound, 0.22, 0.28).mid) - decibels(part(sound, 0, 0.06).mid),
      more: [3, 200],
    },
    {
      handle: 'preset',
      says: 'another preset of it is another sound',
      from: {},
      to: { preset: 'Still vibes' },
      measure: ringing,
      more: [0.3, 9],
    },
    {
      handle: 'params',
      says: 'a control of it is turned',
      from: { params: { decay: 0.5 } },
      to: { params: { decay: 4 } },
      measure: ringing,
      more: [0.3, 9],
    },
    {
      handle: 'notes',
      says: 'a note higher is higher',
      from: { notes: 'C4:0.5' },
      to: { notes: 'C5:0.5' },
      measure: (sound) => pitch(part(sound, 0.02, 0.4)),
      more: [0.98, 1.02],
    },
  ])

  it('begin when the one before is over, a number after the colon being seconds', async () => {
    const at = onsets(await layered(line), 6)
    expect(at.length).toBe(3)
    expect(at[0]).toBeLessThan(0.02)
    expect(at[1]).toBeCloseTo(0.3, 1)
    expect(at[2]).toBeCloseTo(0.6, 1)
  })

  it('are as loud as they are struck hard', async () => {
    const sound = await layered({ ...line, notes: 'C5:0.5@30 C5:0.5@120' })
    const [soft, hard] = [part(sound, 0, 0.2), part(sound, 0.5, 0.7)]
    expect(decibels(hard.mid) - decibels(soft.mid)).toBeGreaterThan(10)
  })

  it('climb as they come again, and stay the same drum on a kit', async () => {
    /** Where the weight of each of four times lies, in octaves over the first. */
    const each = async (sound: string): Promise<number[]> => {
      const repeat = { times: 4, every: 0.5, climb: 2, vary: 0 }
      const all = await layered({ kind: 'played', sound, notes: 'D2:0.2', repeat })
      const at = [0, 1, 2, 3].map((n) => bright(part(all, 0.5 * n, 0.5 * n + 0.3)))
      return at.map((octave) => octave - at[0])
    }
    expect((await each('mallets'))[3]).toBeCloseTo(0.5, 1)
    for (const octave of await each('drum-kit')) expect(Math.abs(octave)).toBeLessThan(0.05)
  })

  it('cannot be played on an instrument that needs a sound of its own', async () => {
    await expect(layered({ ...line, sound: 'sampler' })).rejects.toThrow(/sampler/)
  })
})

describe('a sound that was recorded', () => {
  const seconds = 1.5
  /** A tone that steps up an octave after a second, so that where it is read from can be heard. */
  const tape = Float32Array.from({ length: seconds * RATE }, (_, i) =>
    Math.sin((2 * Math.PI * (i < RATE ? 500 : 1000) * i) / RATE),
  )
  const sounds = (reference: string) =>
    reference === 'tape' ? { channels: [tape], sampleRate: RATE } : undefined
  const played = (more: object) => layered({ kind: 'recorded', sound: 'tape', ...more }, { sounds })

  it('is what it was, brought to the level of the recipe', async () => {
    const sound = await played({})
    expect(sound.seconds).toBeGreaterThan(seconds - 0.05)
    expect(tone(part(sound, 0.1, 0.9))).toBeCloseTo(500, 0)
    expect(apart(sound.left, sound.right)).toBe(0)
  })

  it('keeps its two sides apart, and is another one in a variation', async () => {
    const sine = (hz: number) =>
      Float32Array.from({ length: RATE }, (_, i) => Math.sin((2 * Math.PI * hz * i) / RATE))
    const wide = { sounds: () => ({ channels: [sine(500), sine(900)], sampleRate: RATE }) }
    const at = async (variation: number): Promise<number[]> => {
      const recipe = { vary: 1, layers: { one: { kind: 'recorded', sound: 'wide' } } }
      const { left, right } = await rendered(recipe, { ...wide, variation })
      return [left, right].map((x) => pitch(heard(x, x, RATE)))
    }
    const [left, right] = await at(0)
    expect(left).toBeCloseTo(octaves(500), 2)
    expect(right).toBeCloseTo(octaves(900), 2)
    const others = await Promise.all([1, 2, 3, 4].map(at))
    expect(Math.max(...others.map(([one]) => Math.abs(one - left)))).toBeGreaterThan(0.02)
    for (const [one, two] of others) expect(two - one).toBeCloseTo(right - left, 2)
  })

  it('goes up and gets shorter by its pitch', async () => {
    const sound = await played({ pitch: 12 })
    expect(tone(part(sound, 0.05, 0.45))).toBeCloseTo(1000, -1)
    expect(sound.seconds).toBeCloseTo(seconds / 2, 1)
  })

  it('begins where it is told to', async () => {
    const sound = await played({ start: 1 })
    expect(tone(part(sound, 0.05, 0.4))).toBeCloseTo(1000, 0)
    expect(sound.seconds).toBeCloseTo(0.5, 1)
  })

  it('is brought from another rate', async () => {
    const half = Float32Array.from({ length: 12_000 }, (_, i) =>
      Math.sin((2 * Math.PI * 500 * i) / 12_000),
    )
    const sound = await rendered(
      { layers: { one: { kind: 'recorded', sound: 'half' } } },
      { sounds: () => ({ channels: [half, half], sampleRate: 12_000 }) },
    )
    expect(tone(part(sound, 0.1, 0.9))).toBeCloseTo(500, 0)
    expect(sound.seconds).toBeCloseTo(1, 1)
  })

  it('moves its pitch over as long as it is heard', async () => {
    const sound = await played({ pitch: [0, 12] })
    expect(tone(part(sound, 0, 0.1))).toBeLessThan(540)
    // A second of 500 Hz and then 1000, an octave up by the end of it.
    expect(tone(part(sound, sound.seconds - 0.1, sound.seconds))).toBeGreaterThan(1850)
    // As much is read as was recorded: 1.5 s at a speed that grows evenly in octaves.
    expect(sound.seconds).toBeCloseTo(1.5 * Math.LN2, 1)
  })

  it('goes round in a loop, and is heard once in a round that is longer than it', async () => {
    const hum = Float32Array.from({ length: 3 * RATE }, (_, i) =>
      Math.sin((2 * Math.PI * 300.3 * i) / RATE),
    )
    const of = (tape: Float32Array, seconds: number) =>
      rendered(
        { loop: true, seconds, layers: { one: { kind: 'recorded', sound: 'it' } } },
        { sounds: () => ({ channels: [tape], sampleRate: RATE }) },
      )
    const long = await of(hum, 2)
    expect(long.seconds).toBe(2)
    joins(long)
    const short = await of(hum.subarray(0, RATE), 2)
    expect(decibels(part(short, 1.1, 1.9).mid)).toBeLessThan(-100)
    expect(Math.abs(short.left[0])).toBeLessThan(0.01)
  })

  it('goes round where it is as long as the round, if its end meets its start', async () => {
    const seconds = 2
    const goingRound = (channels: Float32Array[]) =>
      rendered(
        { loop: true, seconds, layers: { one: { kind: 'recorded', sound: 'it' } } },
        { sounds: () => ({ channels, sampleRate: RATE }) },
      )
    const wind = { kind: 'blown', speed: 0.4 }
    const made = await rendered({ loop: true, seconds, layers: { wind } })
    const again = await goingRound([made.left, made.right])
    joins(again)
    const beside = decibels(part(again, seconds - 0.1, seconds - 0.04).mid)
    expect(Math.abs(decibels(part(again, seconds - 0.02, seconds).mid) - beside)).toBeLessThan(3)
    // The end of a hum that was cut anywhere is a step to its start, so both are let go of.
    const hum = Float32Array.from({ length: seconds * RATE }, (_, i) =>
      Math.sin((2 * Math.PI * 300.3 * i) / RATE),
    )
    const cut = await goingRound([hum])
    expect(decibels(part(cut, seconds - 0.002, seconds).mid)).toBeLessThan(-30)
    expect(Math.abs(cut.left[0])).toBeLessThan(0.01)
  })

  it('leaves no hole in any variation of a loop that it is a little longer than', async () => {
    const seconds = 2
    const draw = seededRandom(1, 'rain')
    const rain = Float32Array.from({ length: 2.05 * RATE }, () => 0.3 * (2 * draw() - 1))
    const its = { vary: 1, loop: true, seconds, layers: { one: { kind: 'recorded', sound: 'it' } } }
    const sounds = () => ({ channels: [rain], sampleRate: RATE })
    const first = await rendered(its, { sounds })
    // Three of these would be so much higher that the rain was over before its round.
    for (let variation = 1; variation <= 8; variation += 1) {
      const sound = await rendered(its, { variation, sounds })
      const end = decibels(part(sound, seconds - 0.02, seconds).mid)
      expect(Math.abs(end - decibels(sound.mid)), `variation ${variation}`).toBeLessThan(3)
      expect(sound.left, `variation ${variation}`).not.toEqual(first.left)
    }
  })

  it('is asked for by its reference, and says so where it is not there', async () => {
    await expect(
      layered({ kind: 'recorded', sound: 'lost' }, { sounds: () => undefined }),
    ).rejects.toThrow(/"lost"/)
    await expect(played({ start: 4 })).rejects.toThrow(/4 s into the sound "tape", which is 1.5 s/)
  })
})
