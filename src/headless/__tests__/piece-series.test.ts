import { describe, expect, it } from 'vitest'
import { LoudnessAnalyzer } from '../../core/analysis/loudness'
import { seededRandom } from '../../core/clips/chance'
import { peakOf } from '../../dsp/patch-render'
import {
  addTo,
  dbOf,
  gainOf,
  hear,
  liftOf,
  loudnessOf,
  pannedPeak,
  pannedPower,
} from '../piece/series'
import { contextOf, playing, rendered } from './context-support'

const RATE = 48000

/** Noise whose level goes by steps of `stepSec`, in dB under full. */
function steps(levels: readonly number[], stepSec: number, sampleRate = RATE): Float32Array {
  const random = seededRandom(7, 'noise')
  const step = Math.round(stepSec * sampleRate)
  return Float32Array.from(
    { length: step * levels.length },
    (_, i) => (2 * random() - 1) * gainOf(levels[Math.floor(i / step)]),
  )
}

/** What the engine's own meter says of it. */
function metered(left: Float32Array, right: Float32Array, sampleRate = RATE): number {
  const meter = new LoudnessAnalyzer(sampleRate)
  const block = 480
  for (let at = 0; at < left.length; at += block) {
    const end = Math.min(left.length, at + block)
    meter.process(left.subarray(at, end), right.subarray(at, end), end - at)
  }
  return meter.integrated
}

/** The power of a sound that is the same on both sides. */
const powerOf = (both: Float32Array): Float32Array =>
  hear({ channels: [both, both], sampleRate: RATE }).power

describe('loudness over time', () => {
  it.each([44100, 48000])('comes to what the meter says, at %i Hz', (sampleRate) => {
    const left = steps([-20, -14, -90, -90, -26, -50, -18], 1.5, sampleRate)
    const right = steps([-26, -20, -90, -90, -20, -50, -24], 1.5, sampleRate)
    const { power } = hear({ channels: [left, right], sampleRate })
    expect(power).toHaveLength(105)
    expect(Math.abs(loudnessOf(power) - metered(left, right, sampleRate))).toBeLessThan(0.05)
  })

  it('leaves out the time in which a part rests', () => {
    const busy = powerOf(steps([-20], 4))
    const sparse = powerOf(steps([-20, -120, -120, -120, -120], 4))
    expect(Math.abs(loudnessOf(busy) - loudnessOf(sparse))).toBeLessThan(0.5)
  })

  it('is told of a sound shorter than its window, and of none', () => {
    const short = powerOf(steps([-20], 0.15))
    expect(short).toHaveLength(2)
    // The second tenth of a second is half silence.
    expect(short[1] / short[0]).toBeCloseTo(0.5, 1)
    expect(loudnessOf(short)).toBeGreaterThan(-27)
    expect(loudnessOf(short)).toBeLessThan(-17)
    expect(loudnessOf(powerOf(new Float32Array(9600)))).toBe(-Infinity)
    expect(loudnessOf([])).toBe(-Infinity)
  })

  it.each([-1, -0.4, 0, 0.25, 1])(
    'knows how strong a sound is once it is panned to %f, and how high its peaks are',
    async (pan) => {
      const left = steps([-20], 1)
      // The other side has some of the same and some of its own.
      const right = left.map((x, i) => 0.5 * x + left[(i * 7) % left.length])
      const { power, common } = hear({ channels: [left, right], sampleRate: RATE })

      const context = contextOf(RATE)
      const source = playing(context, [left, right])
      const panner = context.createStereoPanner()
      panner.pan.value = pan
      source.connect(panner).connect(context.destination)
      source.start()
      const channels = await rendered(context)
      const panned = hear({ channels, sampleRate: RATE })
      panned.power.forEach((each, n) => {
        expect(pannedPower(power[n], common[n], pan) / each).toBeCloseTo(1, 4)
      })
      const peak = pannedPeak({ channels: [left, right], sampleRate: RATE }, pan)
      expect(peak / peakOf(channels)).toBeCloseTo(1, 4)
    },
  )

  it('adds up where each sound lies, and goes round where a piece does', () => {
    const straight = new Float64Array(5)
    addTo(straight, [1, 2, 3], 0.3, 2, false)
    expect([...straight]).toEqual([0, 0, 0, 4, 8])
    const round = new Float64Array(5)
    addTo(round, [1, 2, 3], 0.3, 2, true)
    expect([...round]).toEqual([12, 0, 0, 4, 8])
  })

  it('knows how far the loudest two seconds stand over the softer half of what is heard', () => {
    const row = (...stretches: readonly (readonly [tenths: number, power: number])[]): number[] =>
      stretches.flatMap(([tenths, power]) => new Array<number>(tenths).fill(power))
    // Four soft seconds and two that are ten times as strong: of the 41 stretches of two seconds 21 are soft.
    expect(liftOf(row([40, 1], [20, 10]))).toBeCloseTo(10, 9)
    expect(liftOf(row([20, 10], [40, 1]))).toBeCloseTo(10, 9)
    expect(liftOf(row([60, 0.3]))).toBeCloseTo(0, 9)
    // What is a thousandth of the loudest or less is not heard beside it, so a long hush is no soft half.
    expect(liftOf(row([40, 1], [20, 10], [100, 0.001]))).toBeLessThan(11)
    expect(liftOf(row([8, 0.2], [3, 0.4]))).toBeCloseTo(0, 9)
    expect(liftOf(row([30, 0]))).toBe(0)
    expect(liftOf([])).toBe(0)
  })

  it('knows gains from decibels and back', () => {
    expect(gainOf(-6)).toBeCloseTo(0.501, 3)
    expect(dbOf(gainOf(-6))).toBeCloseTo(-6, 9)
    expect(dbOf(0)).toBe(-Infinity)
  })
})
