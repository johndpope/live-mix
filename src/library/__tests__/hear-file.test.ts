// A file taken from its bytes to what is kept of it, as a thread does it.

import { describe, expect, it } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline } from '../../headless/jobs'
import { soundId } from '../entry'
import { type HeardFile, type RefusedFile } from '../hear-file'
import { joinBytes } from './fixtures/byte-writer'
import { flacFile } from './fixtures/flac-writer'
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
