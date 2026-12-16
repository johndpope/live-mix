// How a mix is brought to the loudness and the peak a piece asks for.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { finish, type Finished, truePeakOf } from '../piece/finish'
import { hear, loudnessOf } from '../piece/series'
import { click, hiss, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RATE = 48_000

/** `at` in both channels. */
const both = (seconds: number, at: (sec: number) => number): PlanarAudio => {
  const [channel] = take(seconds, at).channels
  return { sampleRate: RATE, channels: [channel, channel.slice()] }
}

const finished = (
  audio: PlanarAudio,
  loudness: number,
  peak: number,
  round = false,
): Promise<Finished> => finish(audio, { loudness, peak }, round, { sliceMs: 0 })

const loudness = (audio: PlanarAudio): number => loudnessOf(hear(audio).power)

/** Noise with a stroke in it every half second, fifteen times as high as the noise is. */
const struck = (): PlanarAudio => {
  const [air, stroke] = [hiss(0.05), click(0.75)]
  return both(4, (sec) => air() + stroke(sec % 0.5))
}

describe('a mix that is finished', () => {
  it('is turned up by one gain where its peaks allow it, and is left as it was itself', async () => {
    const air = both(3, hiss(0.01))
    const before = air.channels[0].slice()
    const { audio, gainDb, heldDb, ...said } = await finished(air, -20, -1)
    expect(heldDb).toBe(0)
    expect(gainDb).toBeGreaterThan(10)
    expect(loudness(audio)).toBeCloseTo(-20, 3)
    expect(said.loudness).toBeCloseTo(-20, 3)
    expect(said.peak).toBeCloseTo(20 * Math.log10(truePeakOf(audio, false)), 3)
    const gain = 10 ** (gainDb / 20)
    expect(audio.channels[0][777]).toBeCloseTo(before[777] * gain, 6)
    expect(air.channels[0]).toEqual(before)
  })

  it('has its peaks held down where they do not', async () => {
    const { audio, heldDb, ...said } = await finished(struck(), -18, -3)
    expect(heldDb).toBeGreaterThan(3)
    expect(Math.abs(loudness(audio) + 18)).toBeLessThan(0.5)
    expect(said.loudness).toBeCloseTo(loudness(audio), 3)
    expect(20 * Math.log10(truePeakOf(audio, false))).toBeLessThanOrEqual(-3 + 1e-6)
  })

  it('is no louder than it can be, and says how loud that is', async () => {
    const { audio, heldDb, ...said } = await finished(struck(), -6, -3)
    expect(heldDb).toBeCloseTo(12, 6)
    expect(said.loudness).toBeLessThan(-8)
    expect(said.loudness).toBeCloseTo(loudness(audio), 3)
  })

  it('is told as loud as it is where the limiter let a hair through between two samples', async () => {
    const { audio, heldDb, ...said } = await finished(both(2, hiss(0.5)), -12, -12)
    expect(heldDb).toBeGreaterThan(3)
    expect(said.loudness).toBeCloseTo(loudness(audio), 3)
    expect(said.peak).toBeCloseTo(-12, 6)
    expect(20 * Math.log10(truePeakOf(audio, false))).toBeCloseTo(-12, 4)
  })

  it('is as it was when nothing is heard in it', async () => {
    const silence = both(1, () => 0)
    expect(await finished(silence, -16, -1)).toEqual({
      ...{ audio: silence, gainDb: 0, heldDb: 0, overLoudness: null },
      ...{ loudness: -Infinity, peak: -Infinity },
    })
  })

  it('is told how far its peaks lay over its loudness before, however loud it is asked to be', async () => {
    const mix = struck()
    const over = 20 * Math.log10(truePeakOf(mix, false)) - loudness(mix)
    expect(over).toBeGreaterThan(12)
    const all: { readonly held: number; readonly after: number }[] = []
    for (const asked of [-40, -22, -19, -6]) {
      const { audio, heldDb, overLoudness } = await finished(mix, asked, -1)
      expect(overLoudness, `${asked} LUFS`).toBeCloseTo(over, 6)
      all.push({
        held: heldDb,
        after: 20 * Math.log10(truePeakOf(audio, false)) - loudness(audio),
      })
    }
    expect(new Set(all.map(({ held }) => held)).size).toBe(4)
    expect(all[0]).toEqual({ held: 0, after: expect.closeTo(over, 3) })
    // What a limiter had hold of is far denser than the mix it was given.
    expect(all[3].held).toBeCloseTo(12, 6)
    expect(all[3].after).toBeLessThan(over - 5)
  })

  it('comes round to its start as far down as a stroke at its end has brought it', async () => {
    // One stroke a twentieth of a second before the end of two seconds of a plain tone.
    const [plain, stroke] = [tone(200, 0.05), click(0.9)]
    const sound = both(2, (sec) => plain(sec) + (sec < 1.95 ? 0 : stroke(sec - 1.95)))
    const heights = async (round: boolean): Promise<number[]> => {
      const { channels } = (await finished(sound, -16, -6, round)).audio
      return [0, 1].map((sec) =>
        Math.max(...channels[0].subarray(sec * RATE + 10, sec * RATE + 0.02 * RATE)),
      )
    }
    const [start, middle] = await heights(true)
    expect(start).toBeLessThan(0.8 * middle)
    const [alone, then] = await heights(false)
    expect(alone).toBeCloseTo(then, 2)
  })
})

describe('the highest peak of a sound', () => {
  it('is between two samples where one that goes round comes back to its start', () => {
    const sound = new Float32Array(1000)
    sound.set([0.8, 0.3])
    sound.set([0.3, 0.8], 998)
    const audio = { sampleRate: RATE, channels: [sound] }
    expect(truePeakOf(audio, false)).toBeLessThan(0.83)
    expect(truePeakOf(audio, true)).toBeGreaterThan(0.86)
  })

  it('is not where one that goes round only seems to begin', () => {
    const level = { sampleRate: RATE, channels: [new Float32Array(1000).fill(0.8)] }
    expect(truePeakOf(level, true)).toBeCloseTo(0.8, 2)
    expect(truePeakOf(level, false)).toBeGreaterThan(0.85)
  })

  it('is found between its last two samples as it is between any others', () => {
    const peakAt = (at: number): number => {
      const sound = new Float32Array(1000)
      sound.set([0.8, 0.8], at)
      return truePeakOf({ sampleRate: RATE, channels: [sound] }, false)
    }
    expect(peakAt(998)).toBeCloseTo(peakAt(500), 6)
  })
})
