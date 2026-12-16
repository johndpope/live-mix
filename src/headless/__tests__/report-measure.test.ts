// A finished sound in figures: when it begins and ends, how loud its loudest
// moment is, and whether it was cut off, at its end or at its peaks.

import { describe, expect, it } from 'vitest'

import { measure } from '../../analysis'
import { type PlanarAudio } from '../../core/render/encode'
import { BANDS } from '../piece/bands'
import { measureSound } from '../report/measure'
import { take, tone } from './piece-support'

const twice = ({ channels: [channel], sampleRate }: PlanarAudio): PlanarAudio => ({
  channels: [channel, channel],
  sampleRate,
})

describe('a finished sound', () => {
  it('is measured as any sound is, in one channel and in two', () => {
    const audio = take(1, tone(440, 0.5))
    const one = measureSound({ audio })
    const two = measureSound({ audio: twice(audio) })
    expect(one.whole).toEqual(measure(audio.channels, audio.sampleRate))
    expect(one.power).toHaveLength(10)
    expect(one.bands).toHaveLength(10 * BANDS)
    // What is in both channels is heard twice as strong, all the way through.
    expect(two.power[5] / one.power[5]).toBeCloseTo(2, 4)
    expect((two.loudest ?? 0) - (one.loudest ?? 0)).toBeCloseTo(10 * Math.log10(2), 4)
  })

  it('has a loudest moment when it is too short to have a loudness', () => {
    const { whole, loudest } = measureSound({ audio: take(0.2, tone(997, 1)) })
    expect(whole.integratedLufs).toBeNull()
    // A full tone in one channel is -3 LUFS, by the meaning of the unit.
    expect(loudest).toBeCloseTo(-3, 1)
  })

  it('begins and ends where it is first and last heard', () => {
    const heard = tone(440, 0.5)
    const audio = take(1.5, (sec) => (sec >= 0.5 && sec < 1.25 ? heard(sec) : 0))
    const { silence } = measureSound({ audio })
    expect(silence[0]).toBeCloseTo(0.5, 3)
    expect(silence[1]).toBeCloseTo(0.25, 3)
  })

  it('is silent where it is far under its own peak, and is heard in either channel', () => {
    const [heard, under] = [tone(440, 0.5), tone(440, 0.0001)]
    const quiet = take(1, (sec) => (sec < 0.5 ? under(sec) : heard(sec)))
    expect(measureSound({ audio: quiet }).silence[0]).toBeCloseTo(0.5, 3)
    const [right] = take(1, heard).channels
    const audio = { ...quiet, channels: [quiet.channels[0], right] }
    expect(measureSound({ audio }).silence[0]).toBeCloseTo(0, 3)
  })

  it('is heard where it is 57 dB under its own peak, and not where it is 63', () => {
    const begins = (under: number): number => {
      const [soft, loud] = [tone(440, 0.5 * 10 ** (-under / 20)), tone(440, 0.5)]
      const audio = take(1, (sec) => (sec < 0.5 ? soft : loud)(sec))
      return measureSound({ audio }).silence[0]
    }
    expect(begins(57)).toBeCloseTo(0, 2)
    expect(begins(63)).toBeCloseTo(0.5, 3)
  })

  it('has its loudest moment over its join when it goes round', () => {
    const audio = take(1, (sec) => (sec < 0.025 || sec >= 0.975 ? tone(1000, 0.5)(sec) : 0))
    const [once, round] = [false, true].map((round) => measureSound({ audio, round }).loudest ?? 0)
    expect(round - once).toBeCloseTo(10 * Math.log10(2), 1)
  })

  it('is nothing but silence when there is nothing in it', () => {
    const { whole, loudest, endsUnder, cut, flats } = measureSound({ audio: take(1, () => 0) })
    expect(whole.silent).toBe(true)
    expect({ loudest, endsUnder, cut, flats }).toEqual({
      ...{ loudest: null, endsUnder: null },
      ...{ cut: false, flats: 0 },
    })
  })
})

describe('the end of a sound', () => {
  const ending = (at: (sec: number) => number, round = false) =>
    measureSound({ audio: take(1, at), round })
  const full = tone(440, 0.5)

  it('is cut where it stops while it is loud', () => {
    const { cut, endsUnder } = ending(full)
    expect(cut).toBe(true)
    expect(endsUnder).toBeCloseTo(0, 1)
  })

  it('is an end when it is let out, however fast', () => {
    expect(ending((sec) => full(sec) * Math.min(1, (1 - sec) / 0.01)).cut).toBe(false)
  })

  it('is an end when it has died away, and is cut when it had not yet', () => {
    const { cut, endsUnder } = ending((sec) => full(sec) * Math.exp(-6 * sec))
    expect(cut).toBe(false)
    expect(endsUnder).toBeGreaterThan(45)
    expect(ending((sec) => full(sec) * Math.exp(-2 * sec)).cut).toBe(true)
  })

  it('is an end when silence follows, and is a number even then', () => {
    const { cut, endsUnder } = ending((sec) => (sec < 0.5 ? full(sec) : 0))
    expect({ cut, endsUnder }).toEqual({ cut: false, endsUnder: 200 })
  })

  it('is found in a sound that is shorter than a moment', () => {
    const { cut, endsUnder } = measureSound({ audio: take(0.02, full) })
    expect({ cut, endsUnder }).toEqual({ cut: true, endsUnder: 0 })
  })

  it('is none in one that goes round', () => {
    const { cut, endsUnder } = ending(full, true)
    expect({ cut, endsUnder }).toEqual({ cut: false, endsUnder: null })
  })
})

describe('peaks', () => {
  it('are counted where they were cut off flat at full scale, in each channel', () => {
    const over = take(0.1, (sec) => Math.max(-1, Math.min(1, tone(100, 1.5)(sec))))
    // Ten waves of a tenth of a second, each flat at its top and at its bottom.
    expect(measureSound({ audio: over }).flats).toBe(20)
    expect(measureSound({ audio: twice(over) }).flats).toBe(40)
  })

  it('are none where a wave only reaches full scale, or is flat far under it', () => {
    expect(measureSound({ audio: take(0.1, tone(441, 1)) }).flats).toBe(0)
    // A slow wave is near its top for many samples, and a fast one has two at its top.
    expect(measureSound({ audio: take(0.1, tone(40, 1)) }).flats).toBe(0)
    const fast = take(0.1, (sec) => Math.sign(tone(12_000, 1)(sec + 1 / 96_000)))
    expect([...fast.channels[0].subarray(0, 4)]).toEqual([1, 1, -1, -1])
    expect(measureSound({ audio: fast }).flats).toBe(0)
    const square = take(0.1, (sec) => (tone(100, 1)(sec) > 0 ? 0.5 : -0.5))
    expect(measureSound({ audio: square }).flats).toBe(0)
  })
})
