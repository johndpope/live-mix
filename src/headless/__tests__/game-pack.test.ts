// A sound as the file that a game ships: what kind of file it is, and where in
// it the sound lies once it is decoded. The encoder here hands back what it
// was given, so what a real one would pack can be looked at.

import { describe, expect, it } from 'vitest'

import { decodeWav, type PlanarAudio, readWavInfo } from '../../core/render/encode'
import { type Encode } from '../game/games'
import { packed, packingOf, WAV } from '../game/pack'
import { toneOf } from './game-support'

const RATE = 48_000

/** The bytes of a file as what reads them takes them. */
const bufferOf = ({ bytes }: { readonly bytes: Uint8Array }): ArrayBuffer => bytes.slice().buffer

/** An encoder that packs nothing, and says what it was asked for. */
function unpacked(): { readonly encode: Encode; readonly asked: unknown[] } {
  const asked: unknown[] = []
  return {
    asked,
    encode: (wav, { format, kbps }) => {
      asked.push([format, kbps])
      return Promise.resolve(wav)
    },
  }
}

/** A sound that is loud in its first and its last frame alone. */
function marked(frames: number, channels = 2): PlanarAudio {
  const one = new Float32Array(frames)
  one[0] = 0.9
  one[frames - 1] = -0.6
  return {
    channels: Array.from({ length: channels }, (_, n) => one.map((x) => x / (n + 1))),
    sampleRate: RATE,
  }
}

describe('a short effect', () => {
  it('is a WAV file of 16 bits that begins with it, in one channel where both are the same', async () => {
    const { encode } = unpacked()
    const packing = await packingOf('opus', encode)
    const [tone] = toneOf(0.2, 0.5).channels
    const both = { channels: [tone, tone.slice()], sampleRate: RATE }
    const file = await packed({ audio: both, round: false }, 'sound', packing)
    expect(file).toMatchObject({ ending: '.wav', start: 0, frames: 9600, channels: 1 })
    expect(readWavInfo(bufferOf(file))).toMatchObject({
      ...{ channelCount: 1, sampleRate: RATE, bitDepth: 16, format: 'pcm', frames: 9600 },
    })
    const [back] = decodeWav(bufferOf(file)).channels
    const off = back.reduce((most, x, i) => Math.max(most, Math.abs(x - tone[i])), 0)
    expect(off * 32_768).toBeLessThanOrEqual(1.5)

    const sides = { channels: [tone, tone.map((x) => x / 2)], sampleRate: RATE }
    expect(await packed({ audio: sides, round: false }, 'sound', packing)).toMatchObject({
      ...{ ending: '.wav', channels: 2 },
    })
  })

  it('loses nothing of what is softer than a step of 16 bits', async () => {
    const still = new Float32Array(RATE).fill(0.3 / 32_768)
    const audio = { channels: [still], sampleRate: RATE }
    const file = await packed({ audio, round: false }, 'sound', WAV)
    const [back] = decodeWav(bufferOf(file)).channels
    const mean = back.reduce((sum, x) => sum + x, 0) / back.length
    expect(mean * 32_768).toBeCloseTo(0.3, 1)
  })
})

describe('what is longer, and all that is no effect', () => {
  it('is packed, with the bank saying where in the file it lies', async () => {
    const { encode, asked } = unpacked()
    const packing = await packingOf('opus', encode)
    asked.length = 0
    const audio = marked(5.5 * RATE)
    const file = await packed({ audio, round: false }, 'sound', packing)
    expect(file).toMatchObject({ ending: '.webm', frames: 5.5 * RATE, sampleRate: RATE })
    expect(readWavInfo(bufferOf(file))).toMatchObject({ bitDepth: 32, sampleRate: RATE })
    const [left, right] = decodeWav(bufferOf(file)).channels
    const first = left.findIndex((x) => x > 0.5)
    expect(right[first]).toBeCloseTo(0.45)
    // Opus begins with 312 frames of its own. A browser leaves out whole milliseconds of a WebM
    // file, so it leaves out a little of what is around the sound as well, and has it earlier.
    const inMs = RATE / 1000
    expect(first - file.start).toBe(Math.ceil(312 / inMs) * inMs - 312)
    expect(first).toBeGreaterThan(0.05 * RATE)
    expect(left.length - (first + file.frames)).toBeGreaterThan(0.05 * RATE)

    for (const kind of ['line', 'sting', 'music', 'bed'] as const) {
      const short = { audio: marked(RATE, 1), round: false }
      expect((await packed(short, kind, packing)).ending).toBe('.webm')
    }
    const [two, ...ones] = asked
    expect(two).toEqual(['opus', 160])
    expect(ones).toEqual([1, 2, 3, 4].map(() => ['opus', 96]))

    // Of an MP3 file they leave out what they should.
    const other = await packed({ audio, round: false }, 'music', await packingOf('mp3', encode))
    const [samples] = decodeWav(bufferOf(other)).channels
    expect(samples.findIndex((x) => x > 0.5)).toBe(other.start)
  })

  it('has its own end before it and its own beginning after it where it goes round', async () => {
    const { encode } = unpacked()
    const packing = await packingOf('mp3', encode)
    // The second one is shorter than what is put around it.
    for (const frames of [RATE, 1234]) {
      const sound = Float32Array.from({ length: frames }, (_, i) => Math.fround(i / frames))
      const audio = { channels: [sound], sampleRate: RATE }
      const file = await packed({ audio, round: true }, 'bed', packing)
      expect(file).toMatchObject({ ending: '.mp3', frames })
      const [whole] = decodeWav(bufferOf(file)).channels
      expect(file.start).toBeGreaterThan(0.05 * RATE)
      expect(whole.length).toBeGreaterThan(file.start + frames + 0.05 * RATE)
      const around = whole.map((_, i) => sound[(i - file.start + 100 * frames) % frames])
      expect(whole).toEqual(around)
    }
  })
})

describe('what is held for a short time, and what is WAV', () => {
  it('has the same around it: a player at another rate works out the ends from what is beside them', async () => {
    const sound = Float32Array.from({ length: 1234 }, (_, i) => Math.fround(i / 2000))
    const audio = { channels: [sound], sampleRate: RATE }
    for (const kind of ['sound', 'bed'] as const) {
      const file = await packed({ audio, round: true }, kind, WAV)
      expect(file).toMatchObject({ ending: '.wav', frames: 1234 })
      const [whole] = decodeWav(bufferOf(file)).channels
      expect(file.start).toBeGreaterThan(0.05 * RATE)
      expect(whole.length).toBeGreaterThan(file.start + 1234 + 0.05 * RATE)
      const off = whole.reduce((most, x, i) => {
        const its = sound[(i - file.start + 100 * 1234) % 1234]
        return Math.max(most, Math.abs(x - its))
      }, 0)
      expect(off * 32_768).toBeLessThanOrEqual(1.5)
    }
  })
})

describe('where a sound cannot be packed', () => {
  it('all is WAV, and it is said why', async () => {
    const none = await packingOf('opus', undefined)
    expect(none.format).toBe('wav')
    expect(none.why).toContain('packs')
    const broken = await packingOf('mp3', () =>
      Promise.reject(new Error('ffmpeg says: Unknown encoder.')),
    )
    expect(broken.format).toBe('wav')
    expect(broken.why).toContain('ffmpeg says: Unknown encoder.')
    const file = await packed({ audio: marked(6 * RATE), round: false }, 'music', broken)
    expect(file).toMatchObject({ ending: '.wav', start: 0, frames: 6 * RATE })
    // Whoever asks for WAV is told of nothing that is missing.
    expect(await packingOf('wav', undefined)).toEqual(WAV)
  })

  it('is called off with the bake', async () => {
    const ended = AbortSignal.abort(new Error('It was ended.'))
    const failing: Encode = () => Promise.reject(new Error('ffmpeg was ended.'))
    await expect(packingOf('opus', failing, ended)).rejects.toThrow('It was ended.')
  })
})
