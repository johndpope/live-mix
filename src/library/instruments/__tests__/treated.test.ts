// What is done to a stretch of a recording before it is a sound of its own: the
// right side turned over where it cancels the left one, and an end that was cut
// faded out. Both are held to sums that can be done by hand.

import { describe, expect, it } from 'vitest'

import { encodeWav } from '../../../core/render/encode'
import { hearFile, openFile } from '../../hear-file'
import { treated } from '../treated'

const RATE = 48_000

const wave = (hz: number, seconds = 0.5, gain = 0.5): Float32Array =>
  Float32Array.from(
    { length: seconds * RATE },
    (_, i) => gain * Math.sin((2 * Math.PI * hz * i) / RATE),
  )

const minus = (channel: Float32Array): Float32Array => channel.map((value) => -value)

const powerOf = (values: Float32Array, from = 4800): number => {
  let sum = 0
  for (let i = from; i < values.length; i += 1) sum += values[i] ** 2
  return sum / (values.length - from)
}

/** How much is lost when two channels are added, in dB. */
function lost([left, right]: readonly Float32Array[]): number {
  const both = left.map((value, i) => (value + right[i]) / 2)
  return 10 * Math.log10((powerOf(left) + powerOf(right)) / 2 / powerOf(both))
}

describe('a stretch whose right side is turned over', () => {
  it('has all of it back that the two sides took from each other', () => {
    const left = wave(700)
    const sides = [left, minus(left)]
    expect(lost(sides)).toBe(Infinity)
    const made = treated(sides, RATE, { turned: 0 })
    expect(made[0]).toEqual(left)
    expect(made[1]).toEqual(left)
  })

  it('keeps its lows as they are where only what lies above them is turned over', () => {
    const [low, high] = [wave(40), wave(4000)]
    const sides = [low.map((value, i) => value + high[i]), low.map((value, i) => value - high[i])]
    expect(lost(sides)).toBeCloseTo(3, 1)
    const made = treated(sides, RATE, { turned: 300 })
    // 40 Hz and 4 kHz are both 15 degrees off after that, which costs a tenth of a dB.
    expect(lost(made)).toBeLessThan(0.2)
    // Nothing gets louder or softer by it.
    expect(10 * Math.log10(powerOf(made[1]) / powerOf(sides[1]))).toBeCloseTo(0, 2)
  })

  it('leaves what has one channel, or more than two, but for its second one', () => {
    const left = wave(700)
    expect(treated([left], RATE, { turned: 0 })).toEqual([left])
  })
})

describe('a stretch that was cut while it sounded', () => {
  it('fades out over its last frames and is what it was before those', () => {
    const steady = new Float32Array(1000).fill(0.5)
    const [made] = treated([steady], RATE, { fade: 100 })
    expect(made.subarray(0, 900)).toEqual(steady.subarray(0, 900))
    expect(made[999]).toBe(0)
    // Half of the way through a raised cosine it is at half.
    expect(made[949]).toBeCloseTo(0.25, 5)
    for (let i = 900; i < 1000; i += 1) expect(made[i]).toBeLessThan(made[i - 1])
    expect(steady[999]).toBe(0.5)
  })

  it('is another sound then, with the samples that it has', () => {
    const left = wave(700, 0.2)
    const audio = { channels: [left, minus(left)], sampleRate: RATE }
    const bytes = new Uint8Array(encodeWav(audio, { bitDepth: 32 }))
    const file = (stretch: object) => ({
      bytes,
      maxSeconds: 10,
      stretch: { from: 0, to: 4800, ...stretch },
    })
    const ids = [{}, { turned: 0 }, { fade: 480 }, { turned: 0, fade: 480 }].map((stretch) => {
      const [heard, opened] = [hearFile(file(stretch)), openFile(file(stretch))]
      if ('unread' in heard || 'unread' in opened) throw new Error('not read')
      expect(opened.id).toBe(heard.id)
      const cut = treated(
        audio.channels.map((channel) => channel.slice(0, 4800)),
        RATE,
        stretch,
      )
      expect(opened.audio.channels).toEqual(cut)
      return heard.id
    })
    expect(new Set(ids).size).toBe(4)
  })
})
