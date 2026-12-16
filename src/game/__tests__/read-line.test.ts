import { describe, expect, it } from 'vitest'

import { HeadlessBuffer } from '../../headless/context'
import { noise, RATE } from '../../headless/__tests__/context-support'
import { gainOf, wordsOf } from '../read-line'
import { tone } from './support'

const bufferOf = (...channels: Float32Array[]): AudioBuffer =>
  new HeadlessBuffer({ length: channels[0].length, sampleRate: RATE, channels }) as never

/** `seconds` of a quiet room with a tone in it from each of `spoken` to its end. */
function recording(seconds: number, ...spoken: [from: number, to: number, level: number][]) {
  const samples = noise(1, seconds * RATE).map((sample) => sample * 1e-4)
  for (const [from, to, level] of spoken) {
    const said = tone(300, to - from, level)
    for (const [i, sample] of said.entries()) samples[Math.round(from * RATE) + i] += sample
  }
  return bufferOf(samples)
}

describe('the words of a line', () => {
  it('begin 0.06 s before somebody speaks and end 0.15 s after it', () => {
    const { from, seconds } = wordsOf(recording(4, [1.02, 2.53, 0.2]))
    expect(from).toBeCloseTo(0.96, 4)
    expect(from + seconds).toBeCloseTo(2.68, 4)
  })

  it('are found on whichever side they are', () => {
    const line = recording(4, [1, 2, 0.2]).getChannelData(0)
    const { from, seconds } = wordsOf(bufferOf(new Float32Array(line.length), line))
    expect(from).toBeCloseTo(0.94, 4)
    expect(from + seconds).toBeCloseTo(2.15, 4)
  })

  it('hold the pauses between them, and at the end what is up to 35 dB softer', () => {
    const ends = ([db, end]: number[]) => {
      const { from, seconds } = wordsOf(
        recording(5, [1, 1.5, 0.5], [3, 3.5, 0.5 * 10 ** (db / 20)]),
      )
      expect(from + seconds).toBeCloseTo(end, 4)
    }
    ends([-33, 3.65])
    ends([-37, 1.65])
  })

  it('do not begin at a click', () => {
    const line = recording(4, [2, 3, 0.2])
    line.getChannelData(0)[RATE / 2] = 0.5
    expect(wordsOf(line).from).toBeGreaterThan(1.9)
  })

  it('never reach past the file', () => {
    expect(wordsOf(recording(1, [0, 1, 0.2]))).toEqual({ from: 0, seconds: 1 })
  })

  it('are the whole file where there are none', () => {
    expect(wordsOf(bufferOf(new Float32Array(RATE)))).toEqual({ from: 0, seconds: 1 })
  })
})

describe('the gain of a line', () => {
  // A sine of 1 kHz that peaks at full scale on both sides is 0 LUFS, and so is
  // the same sine in one channel that both sides play.
  it.each([-10, -19, -35])('brings one of %d LUFS to -19', (loudness) => {
    const level = 10 ** (loudness / 20)
    expect(gainOf(bufferOf(tone(1000, 2, level)))).toBeCloseTo(-19 - loudness, 1)
    const both = bufferOf(tone(1000, 2, level), tone(1000, 2, level))
    expect(gainOf(both)).toBeCloseTo(-19 - loudness, 1)
  })

  it('makes up for one that is heard on one side alone, which is 3 dB softer', () => {
    const right = bufferOf(new Float32Array(2 * RATE), tone(1000, 2, 0.1))
    expect(gainOf(right)).toBeCloseTo(1 + 3, 1)
  })

  it('goes by its words and not by the silence around them', () => {
    const [short, long] = [recording(2, [0.5, 1.5, 0.1]), recording(20, [0.5, 1.5, 0.1])]
    expect(gainOf(long)).toBeCloseTo(gainOf(short), 1)
  })

  it('is about right for one too short to be measured as loudness is', () => {
    expect(Math.abs(gainOf(bufferOf(tone(1000, 0.2, 0.1))) - 1)).toBeLessThan(1)
  })

  it('is none for silence, and has an end for what is nearly silent', () => {
    expect(gainOf(bufferOf(new Float32Array(RATE)))).toBe(0)
    expect(gainOf(bufferOf(tone(1000, 1, 1e-5)))).toBe(40)
  })
})
