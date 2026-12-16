// The figures of a whole sound, and how a report says a figure.

import { describe, expect, it } from 'vitest'

import { measureSound } from '../report/measure'
import { hertz, listedShort, percent, rounded, signed } from '../report/say'
import { wholeOf } from '../report/whole'
import { take, tone } from './piece-support'

/** Tones all through what is heard, whose power falls so many dB with each octave. */
function falling(perOctave: number) {
  const STEPS = 120
  const ratio = 1000 ** (1 / STEPS)
  const tones = Array.from({ length: STEPS }, (_, n) => {
    const hz = 20 * ratio ** (n + 0.5)
    // As many of them lie in each octave, so it is an octave's share that falls by 3 dB less.
    return tone(hz, 0.05 * 10 ** (-((perOctave - 3) * Math.log2(hz / 1000)) / 20))
  })
  return take(3, (sec) => tones.reduce((sum, at) => sum + at(sec), 0))
}

describe('the balance of a sound', () => {
  it('is nothing in each band for an even mix, in one channel and in two', () => {
    const audio = falling(4.5)
    const [channel] = audio.channels
    for (const channels of [[channel], [channel, channel]]) {
      for (const band of wholeOf(measureSound({ audio: { ...audio, channels } })).balance) {
        expect(Math.abs(band ?? Infinity)).toBeLessThan(0.6)
      }
    }
  })

  it('is over it at the top for one that falls less, and as loud as a whole', () => {
    const { balance } = wholeOf(measureSound({ audio: falling(3) }))
    const [low, high] = [balance[1] ?? 0, balance[5] ?? 0]
    // From the bass to the highs there are five and a half octaves or so, of 1.5 dB each.
    expect(high - low).toBeGreaterThan(6)
    expect(high - low).toBeLessThan(10)
    expect(low).toBeLessThan(0)
    expect(high).toBeGreaterThan(0)
  })
})

describe('the width of a sound', () => {
  it('is none where its sides are the same, and far over the middle where one is the other upside down', () => {
    const [left] = take(1, tone(440, 0.5)).channels
    const beside = (right: Float32Array): number | null =>
      wholeOf(measureSound({ audio: { sampleRate: 48_000, channels: [left, right] } })).width
    expect(beside(left)).toBeNull()
    expect(beside(left.map((x) => -x))).toBeGreaterThan(100)
    // Upside down and half as high, it leaves a quarter in the middle and three quarters on the sides.
    expect(beside(left.map((x) => -x / 2))).toBeCloseTo(9.5, 1)
    // What is on one side alone is as much of the middle as of the sides.
    expect(beside(new Float32Array(left.length))).toBe(0)
    expect(wholeOf(measureSound({ audio: take(1, () => 0) })).width).toBeNull()
  })
})

describe('how a report says a figure', () => {
  it('gives a share as near as it has to be', () => {
    expect([0, 0.004, 0.066, 0.1, 0.48].map(percent)).toEqual([
      ...['0%', 'under 1%', '6.6%', '10%', '48%'],
    ])
  })

  it('gives a level its sign, and never a nought with a minus', () => {
    expect([2, 0, -16.14].map(signed)).toEqual(['+2.0', '0.0', '-16.1'])
    expect(Object.is(rounded(-0.04), 0)).toBe(true)
  })

  it('gives a range in hertz, in thousands from a thousand on', () => {
    expect(hertz([223, 891])).toBe('between 220 and 890 Hz')
    expect(hertz([561, 1414])).toBe('between 560 and 1.4k Hz')
  })

  it('cuts a list where more than one is left out', () => {
    expect(listedShort(['A', 'B', 'C'], 2)).toBe('A, B and C')
    expect(listedShort(['A', 'B', 'C', 'D'], 2)).toBe('A, B and 2 more')
  })
})
