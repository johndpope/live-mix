// A file taken from its bytes to what is kept of it, as a thread does it.

import { describe, expect, it } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline } from '../../headless/jobs'
import { openSamples, packedSound, stretchOf } from '../decode'
import { soundId } from '../entry'
import { type HeardFile, type RefusedFile } from '../hear-file'
import { type SoundStretch } from '../types'
import { joinBytes } from './fixtures/byte-writer'
import { cafFile, loopHits, loopTags } from './fixtures/caf-writer'
import { comments, flacFile } from './fixtures/flac-writer'
import { hertz, laid, RATE, tick, tone } from './fixtures/made-audio'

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
      said: 'This file is not a WAV, AIFF, FLAC or CAF file, whatever its name says.',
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
    const packed = flacFile({
      ...{ bits: 16, rate: RATE, total: 4096, more: [comments('BPM=120')] },
      blocks: [{ channels: [new Array<number>(4096).fill(0)], codings: [{ kind: 'constant' }] }],
    })
    const open = cafFile({
      data: new Uint8Array(4 * 4096),
      before: [loopTags(['beat count', '4'])],
    })
    expect(await hear(packed)).toHaveProperty('header.facts.tempo', 120)
    expect(await hear(open)).toHaveProperty('header.facts.beats', 4)
    const part: SoundStretch = { from: 0, to: 1000 }
    for (const job of [
      { bytes: packed, maxSeconds: 600, stretch: part },
      { bytes: open, maxSeconds: 600, stretch: part },
      alone(open, part),
    ]) {
      const found = await inline.run('hear', job)
      expect(found).toHaveProperty('header.frames', 1000)
      expect(found).toHaveProperty('header.facts', {})
    }
    // One whose samples are packed has no bytes that are those of a stretch alone.
    expect(openSamples(packed, packed.length)).toBeUndefined()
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

describe('a packed file that was unpacked elsewhere', () => {
  // Four beats at 120 to the minute, hit on every one but the first, which comes late.
  const FRAMES = 88_200
  const hits = [9300, 22_050, 44_100, 66_150]
  const loop = laid(
    FRAMES / RATE,
    hits.map((frame, i) => [frame / RATE, tick(0.2, 0.5, i + 1)]),
  )
  const packed = packedSound(
    cafFile({
      ...{ kind: 'aac ', packetBytes: 0, packetFrames: 1024, bits: 0, data: new Uint8Array(9) },
      table: [FRAMES, 2112, 824],
      after: [loopTags(['beat count', '4'], ['category', 'Drums']), loopHits(...hits)],
    }),
  )
  if (!packed) throw new Error('it says nothing of itself')
  const unpacked = (before: number, behind: number) => ({
    bytes: wav(
      new Float32Array([...new Float32Array(before), ...loop, ...new Float32Array(behind)]),
    ),
    maxSeconds: 600,
    packed,
  })

  it('is what it says it is, whether or not its ends were cut off', async () => {
    for (const job of [unpacked(0, 0), unpacked(2112, 824)]) {
      const found = await inline.run('hear', job)
      if ('unread' in found) throw new Error(found.said)
      expect(found.id).toBe(soundId([loop], RATE))
      expect(found.header).toMatchObject({ format: 'caf', frames: FRAMES, facts: packed.facts })
      // Its first hit is where it is heard.
      const [first] = found.heard.onsetsSec
      expect(Math.abs(first * RATE - 9300)).toBeLessThan(0.01 * RATE)
      expect(found.header.facts.markers?.[0]).toEqual({ frame: 9300 })
      expect(await inline.run('open', job)).toEqual({
        id: found.id,
        audio: { channels: [loop], sampleRate: RATE },
      })
    }
  })

  it('has no place known in it when a decoder gave back some other number of frames', async () => {
    const found = await inline.run('hear', {
      ...unpacked(2112, 0),
      packed: { ...packed, facts: { ...packed.facts, loop: { startFrame: 5, endFrame: 900 } } },
    })
    expect(found).toMatchObject({ header: { format: 'caf', frames: FRAMES + 2112 } })
    expect(found).toHaveProperty('header.facts', {
      beats: 4,
      oneShot: false,
      kinds: ['Drums'],
      texts: ['Drums'],
    })
  })

  it('is cut at its own ends before a stretch is taken out of it', async () => {
    const stretch = { from: 9000, to: 20_000 }
    const own = await hear(wav(loop.slice(9000, 20_000)))
    for (const job of [unpacked(0, 0), unpacked(2112, 824)]) {
      const found = await inline.run('hear', { ...job, stretch })
      expect(found).toHaveProperty('id', 'id' in own && own.id)
      expect(found).toHaveProperty('header.facts', {})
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
