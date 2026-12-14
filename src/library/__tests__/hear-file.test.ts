// A file taken from its bytes to what is kept of it, as a thread does it.

import { describe, expect, it } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline } from '../../headless/jobs'
import { openSamples, stretchOf } from '../decode'
import { soundId } from '../entry'
import { type HeardFile, type RefusedFile } from '../hear-file'
import { type SoundStretch } from '../types'
import { joinBytes } from './fixtures/byte-writer'
import { comments, flacFile } from './fixtures/flac-writer'
import { hertz, RATE, tone } from './fixtures/made-audio'

const hear = (bytes: Uint8Array, maxSeconds = 600): Promise<HeardFile | RefusedFile> =>
  inline.run('hear', { bytes, maxSeconds })

const wav = (channel: Float32Array): Uint8Array =>
  new Uint8Array(encodeWav({ channels: [channel], sampleRate: RATE }, { bitDepth: 32 }))

describe('a file that is heard', () => {
  it('is known by its samples, and comes back without them', async () => {
    const sound = tone(1, hertz(57))
    const found = await hear(wav(sound))
    if ('unread' in found) throw new Error(found.said)
    expect(found.id).toBe(soundId([sound], RATE))
    expect(found.header).toMatchObject({ format: 'wav', sampleRate: RATE, frames: RATE })
    expect(found.heard.pitch?.value).toBeCloseTo(57, 1)
    expect(JSON.stringify(found).length).toBeLessThan(5000)
  })

  it('is answered in a sentence when it is none', async () => {
    const text = new TextEncoder().encode('<!doctype html><title>Not here</title>')
    expect(await hear(text)).toEqual({
      unread: 'not-sound',
      said: 'This file is not a WAV, AIFF or FLAC file, whatever its name says.',
    })
  })

  it('is refused when it is longer than is asked for', async () => {
    expect(await hear(wav(tone(2, hertz(57))), 1)).toMatchObject({ unread: 'too-long' })
  })

  it('is refused by what it says of itself when it would take gigabytes in memory', async () => {
    // Nine and a half minutes of silence in eight channels are a small file, and 875 MB once read.
    const silence = Array.from({ length: 8 }, () => new Array<number>(4096).fill(0))
    const start = flacFile({
      bits: 16,
      rate: 48_000,
      total: 570 * 48_000,
      blocks: [{ channels: silence, codings: [{ kind: 'constant' }] }],
    })
    const blocks = new Uint8Array(200_000)
    expect(await hear(joinBytes(start, blocks))).toMatchObject({ unread: 'too-long' })
  })
})

describe('a stretch of a file', () => {
  const [low, high] = [tone(0.5, hertz(45)), tone(0.5, hertz(69))]
  const both = new Float32Array([...low, ...high])
  const stretch: SoundStretch = { from: low.length, to: both.length }
  /** The same from the bytes of it alone, found by what the start of the file says. */
  const alone = (bytes: Uint8Array, part: SoundStretch) => {
    const opened = openSamples(bytes.subarray(0, 4096), bytes.length)
    if (!opened) throw new Error('its samples do not lie open')
    const { at, bytes: count, file } = stretchOf(opened, part)
    return { bytes: bytes.slice(at, at + count), maxSeconds: 600, samples: file }
  }

  it('is the sound that a file of those samples alone would be, however it was read', async () => {
    for (const bitDepth of [16, 24, 32] as const) {
      const files = [both, high].map(
        (sound) =>
          new Uint8Array(encodeWav({ channels: [sound, sound], sampleRate: RATE }, { bitDepth })),
      )
      const own = await hear(files[1])
      for (const job of [{ bytes: files[0], maxSeconds: 600, stretch }, alone(files[0], stretch)]) {
        expect(await inline.run('hear', job)).toEqual(own)
        expect(await inline.run('open', job)).toEqual(
          await inline.run('open', { bytes: files[1], maxSeconds: 600 }),
        )
      }
    }
  })

  it('says nothing of what its file says of all that is in it', async () => {
    const tempo = flacFile({
      ...{ bits: 16, rate: RATE, total: 4096, more: [comments('BPM=120')] },
      blocks: [{ channels: [new Array<number>(4096).fill(0)], codings: [{ kind: 'constant' }] }],
    })
    const found = await hear(tempo)
    expect(found).toMatchObject({ header: { facts: { tempo: 120 } } })
    const part = { bytes: tempo, maxSeconds: 600, stretch: { from: 0, to: 1000 } }
    expect(await inline.run('hear', part)).toMatchObject({ header: { frames: 1000, facts: {} } })
    // One whose samples are packed has no bytes that are those of a stretch alone.
    expect(openSamples(tempo, tempo.length)).toBeUndefined()
  })

  it('ends where its file does, and is refused where there is nothing of it', async () => {
    const bytes = wav(both)
    const past = { from: low.length, to: 10 * both.length }
    const own = await hear(wav(high))
    for (const job of [{ bytes, maxSeconds: 600, stretch: past }, alone(bytes, past)]) {
      expect(await inline.run('hear', job)).toEqual(own)
    }
    for (const none of [
      { from: both.length, to: both.length + 9 },
      { from: 9, to: 9 },
      { from: -1, to: 9 },
    ]) {
      expect(await inline.run('hear', { bytes, maxSeconds: 600, stretch: none })).toMatchObject({
        unread: 'broken',
      })
      expect(() => alone(bytes, none)).toThrow('are asked for, and this file has')
    }
  })
})

describe('a file that is opened', () => {
  it('gives its samples, with the id they have', async () => {
    const sound = tone(1, hertz(57))
    const opened = await inline.run('open', { bytes: wav(sound), maxSeconds: 600 })
    if ('unread' in opened) throw new Error(opened.said)
    expect(opened.id).toBe(soundId([sound], RATE))
    expect(opened.audio).toEqual({ channels: [sound], sampleRate: RATE })
  })

  it('is refused as one that is heard is', async () => {
    const job = { bytes: wav(tone(2, hertz(57))), maxSeconds: 1 }
    expect(await inline.run('open', job)).toMatchObject({ unread: 'too-long' })
  })
})
