// Files as a stranger's folder holds them: empty, named for what they are not,
// cut short, or with bytes changed. Each is refused in words or read, and
// nothing else happens.

import { describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { SoundFileError, decodeSound, packedSound, readSoundHeader, sniffSound } from '../decode'
import { type DecodedSound } from '../types'
import { fromBase64 } from './fixtures/base64'
import { big, joinBytes, little } from './fixtures/byte-writer'
import { cafFile, loopHits, loopTags } from './fixtures/caf-writer'
import {
  AIFC_FLOAT_MONO,
  AIFF_16_STEREO,
  FLAC_16_MONO,
  FLAC_16_STEREO,
  FLAC_24_STEREO,
} from './fixtures/ffmpeg-files'
import { comments, flacFile } from './fixtures/flac-writer'

/** A WAV file with every chunk that is read, so that damage reaches each of them. */
function fullWav(): Uint8Array {
  const body = little().text('WAVE')
  body.chunk('fmt ', little().u16(1).u16(2).u32(44100).u32(176400).u16(4).u16(16).done())
  body.chunk('bext', little().text('A hall').zeros(596).done())
  const points = little().u32(2)
  for (const id of [1, 2])
    points
      .u32(id)
      .u32(9)
      .text('data')
      .u32(0)
      .u32(0)
      .u32(id * 9)
  body.chunk('cue ', points.done())
  body.chunk(
    'LIST',
    little().text('adtl').chunk('labl', little().u32(1).text('Here\0').done()).done(),
  )
  body.chunk('LIST', little().text('INFO').chunk('INAM', little().text('Name\0').done()).done())
  body.chunk(
    'smpl',
    little().zeros(12).u32(57).zeros(12).u32(1).u32(0).zeros(8).u32(5).u32(90).zeros(8).done(),
  )
  body.chunk('acid', little().u32(2).u16(57).zeros(6).u32(4).u16(4).u16(4).float(120, 4).done())
  body.chunk('inst', little().raw([57, 3, 0, 0, 127, 0, 127]).done())
  body.chunk(
    'data',
    little()
      .zeros(4 * 400)
      .done(),
  )
  const inside = body.done()
  return joinBytes(little().text('RIFF').u32(inside.length).done(), inside)
}

/** The same for AIFF. */
function fullAiff(): Uint8Array {
  const body = big().text('AIFF')
  body.chunk(
    'COMM',
    big().u16(1).u32(400).u16(16).raw([0x40, 0x0e, 0xac, 0x44, 0, 0, 0, 0, 0, 0]).done(),
  )
  body.chunk('MARK', big().u16(2).u16(1).u32(9).raw([1, 65]).u16(2).u32(90).raw([1, 66]).done())
  body.chunk('INST', big().raw([57, 3, 0, 127, 0, 127, 0, 0]).u16(1).u16(1).u16(2).zeros(6).done())
  body.chunk('basc', big().u32(1).u32(4).u16(57).u16(1).u16(4).u16(4).zeros(68).done())
  body.chunk('NAME', big().text('Name').done())
  body.chunk('cate', big().u32(1).text('Drums').zeros(211).u16(1).text('Dark').zeros(46).done())
  body.chunk('trns', big().zeros(72).u32(2).u16(1).zeros(22).u16(1).u16(0).u32(90).zeros(16).done())
  body.chunk(
    'SSND',
    big()
      .zeros(8 + 800)
      .done(),
  )
  const inside = body.done()
  return joinBytes(big().text('FORM').u32(inside.length).done(), inside)
}

/** What stands behind the samples of a loop. */
const LOOP = [
  loopTags(['category', 'Drums'], ['beat count', '4'], ['time signature', '4/4'], ['key type', '']),
  loopHits(0, 90, 400),
]

const FILES: readonly (readonly [name: string, file: Uint8Array])[] = [
  ['CAF', cafFile({ data: new Uint8Array(1600), after: LOOP })],
  ['WAV', fullWav()],
  ['AIFF', fullAiff()],
  ['AIFF of another program', fromBase64(AIFF_16_STEREO)],
  ['AIFC', fromBase64(AIFC_FLOAT_MONO)],
  ['FLAC, 16 bits', fromBase64(FLAC_16_STEREO)],
  ['FLAC, 24 bits', fromBase64(FLAC_24_STEREO)],
  ['FLAC with comments', fromBase64(FLAC_16_MONO)],
]

/** Reads a file in each way, and says whether it was read. Any error but a refusal in words fails. */
function readOrRefused(bytes: Uint8Array, fileSize = bytes.length): boolean {
  let read = 0
  for (const call of [
    () => void sniffSound(bytes),
    () => void readSoundHeader(bytes, fileSize),
    () => {
      const sound = decodeSound(bytes)
      for (const channel of sound.audio) {
        expect(channel.length).toBe(sound.frames)
        expect(channel.every((sample) => Number.isFinite(sample))).toBe(true)
      }
      expect(() => JSON.stringify(sound.facts)).not.toThrow()
    },
  ]) {
    try {
      call()
      read += 1
    } catch (error) {
      if (!(error instanceof SoundFileError)) throw error
      expect(error.message).toMatch(/^(This|The first) .*\.$/)
    }
  }
  return read === 3
}

describe('files that are no sound', () => {
  it('refuses an empty file', () => {
    expect(sniffSound(new Uint8Array(0))).toBeUndefined()
    for (const read of [readSoundHeader, decodeSound]) {
      expect(() => read(new Uint8Array(0))).toThrow(expect.objectContaining({ reason: 'empty' }))
    }
  })

  it.each([
    ['a text', 'Dear reader, this was never a sound.'],
    ['a web page', '<!doctype html><title>Not found</title>'],
    ['a text that begins like a sound', 'RIFF raff and other words of the street'],
    ['a text about coffee', 'caffeine, and what it does to the hand that plays'],
    ['one letter', 'R'],
    ['a film in the wrapping of a WAV file', 'RIFF\x10\0\0\0AVI LIST\0\0\0\0'],
    ['a picture in the wrapping of an AIFF file', 'FORM\0\0\0\x10ILBMBMHD\0\0\0\0'],
  ])('refuses %s', (_what, text) => {
    const bytes = new TextEncoder().encode(text)
    expect(sniffSound(bytes)).toBeUndefined()
    for (const read of [readSoundHeader, decodeSound]) {
      expect(() => read(bytes)).toThrow(expect.objectContaining({ reason: 'not-sound' }))
    }
  })

  it.each(['fLaC', 'RIFF\0\0\0\0WAVE', 'FORM\0\0\0\0AIFF', 'caff\0\x01\0\0'])(
    'refuses a file that ends after its first words: %j',
    (text) => {
      for (const read of [readSoundHeader, decodeSound]) {
        expect(() => read(new TextEncoder().encode(text))).toThrow(
          expect.objectContaining({ reason: 'broken' }),
        )
      }
    },
  )

  it.each([
    ['an AIFF file', fullAiff().fill(255, 28, 38)],
    ['a CAF file', cafFile({ data: new Uint8Array(1600), rate: NaN })],
    ['a CAF file with 300 digits', cafFile({ data: new Uint8Array(1600), rate: 1e300 })],
  ])('says of a rate that nobody could read out that it is none: %s', (_what, file) => {
    expect(() => readSoundHeader(file)).toThrow(
      / says it runs at no sensible number of frames a second, and from 1,000 to 1,048,575 are read\.$/,
    )
  })

  it('reads the rates that it says are read, and no others', () => {
    const at = (rate: number) => cafFile({ data: new Uint8Array(1600), rate })
    for (const rate of [1000, 1_048_575]) {
      expect(readSoundHeader(at(rate)).sampleRate).toBe(rate)
    }
    for (const rate of [999, 1_048_576]) {
      expect(() => readSoundHeader(at(rate))).toThrow(/ and from 1,000 to 1,048,575 are read\.$/)
    }
  })

  it('refuses noise of any length', () => {
    const random = seededRandom(1, 'noise')
    for (let length = 1; length < 300; length += 1) {
      const bytes = Uint8Array.from({ length }, () => 256 * random())
      expect(readOrRefused(bytes)).toBe(false)
    }
  })
})

describe.each(FILES)('%s, damaged', (name, file) => {
  it('is read as it is', () => {
    expect(readOrRefused(file)).toBe(true)
  })

  it('is refused or read at every length it could be cut to', () => {
    for (let length = 0; length < file.length; length += length < 400 ? 1 : 97) {
      const start = file.subarray(0, length)
      readOrRefused(start)
      readOrRefused(start, file.length)
    }
  })

  it('is refused or read with a few bytes changed, 600 times', () => {
    const random = seededRandom(2, name)
    const bytes = new Uint8Array(file.length)
    let refused = 0
    for (let i = 0; i < 600; i += 1) {
      bytes.set(file)
      // Half of the time all of it is in the head, where a byte means the most.
      const reach = i % 2 === 0 ? Math.min(700, file.length) : file.length
      for (let left = 1 + Math.floor(6 * random()); left > 0; left -= 1) {
        // Zeros and ones throughout are what lengths are made of, and counts that claim too much.
        const value = [0, 255, 127, 128][Math.floor(8 * random())] ?? 256 * random()
        bytes[Math.floor(reach * random())] = value
      }
      const kept = i % 5 === 0 ? bytes.subarray(0, file.length * random()) : bytes
      if (!readOrRefused(kept)) refused += 1
    }
    expect(refused).toBeGreaterThan(50)
  })
})

describe('a packed file, damaged', () => {
  const parts = { kind: 'aac ', packetBytes: 0, packetFrames: 1024, bits: 0 }
  const file = cafFile({
    ...{ ...parts, data: new Uint8Array(90), after: LOOP },
    table: [4032, 2112, 0],
  })
  /** What it says of itself, held to what can be said. */
  const said = (bytes: Uint8Array): boolean => {
    const packed = packedSound(bytes)
    if (!packed) return false
    const { frames, before, behind, channels, facts } = packed
    for (const count of [frames, before, behind]) expect(count).toBeGreaterThanOrEqual(0)
    expect(channels).toBeLessThanOrEqual(32)
    for (const { frame } of facts.markers ?? []) expect(frame).toBeLessThanOrEqual(frames)
    expect(JSON.stringify(facts).length).toBeLessThan(5000)
    return true
  }

  it('says something or nothing at every length it could be cut to', () => {
    expect(said(file)).toBe(true)
    for (let length = 0; length < file.length; length += 1) said(file.subarray(0, length))
  })

  it('says something or nothing with a few bytes changed, 600 times', () => {
    const random = seededRandom(4, 'packed')
    let nothing = 0
    for (let i = 0; i < 600; i += 1) {
      const bytes = file.slice()
      for (let left = 1 + Math.floor(6 * random()); left > 0; left -= 1) {
        const value = [0, 255, 127, 128][Math.floor(8 * random())] ?? 256 * random()
        bytes[Math.floor(file.length * random())] = value
      }
      if (!said(bytes)) nothing += 1
    }
    expect(nothing).toBeGreaterThan(50)
  })

  it('takes no room for tags and hits that it only says it has', () => {
    const bytes = file.slice()
    const text = String.fromCharCode(...bytes)
    // The count of its tags, and that of its hits, which is at the end of their head.
    bytes.fill(255, text.indexOf('category') - 4, text.indexOf('category'))
    bytes.fill(255, bytes.length - 40, bytes.length - 36)
    expect(packedSound(bytes)?.facts).toMatchObject({ beats: 4, kinds: ['Drums'] })
    expect(packedSound(bytes)?.facts.markers).toHaveLength(3)
  })
})

describe('files made to take long or to take room', () => {
  it('passes over a million empty chunks', () => {
    const chunk = little().text('JUNK').u32(0).done()
    const file = new Uint8Array(12 + 8 * 1_000_000)
    file.set(little().text('RIFF').u32(0).text('WAVE').done())
    for (let at = 12; at < file.length; at += 8) file.set(chunk, at)
    expect(() => decodeSound(file)).toThrow(SoundFileError)
  })

  it('keeps nothing of a million lists of kinds that it does not read', () => {
    const file = new Uint8Array(12_000_000)
    const view = new DataView(file.buffer)
    const head = little()
      .text('WAVE')
      .chunk('fmt ', little().u16(1).u16(1).u32(44100).u32(88200).u16(2).u16(16).done())
      .chunk('data', new Uint8Array(8))
      .done()
    file.set(joinBytes(little().text('RIFF').u32(0).done(), head))
    for (let at = 8 + head.length, kind = 0; at + 12 <= file.length; at += 12, kind += 1) {
      file.set([0x4c, 0x49, 0x53, 0x54, 4], at)
      view.setUint32(at + 8, kind)
    }
    const before = process.memoryUsage().heapUsed
    expect(readSoundHeader(file).frames).toBe(4)
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(60e6)
  })

  /** The most samples that room was made for at once while `call` ran. */
  function mostRoom(call: () => void): number {
    let most = 0
    vi.stubGlobal(
      'Float32Array',
      class extends Float32Array {
        constructor(length: number) {
          super(length)
          most = Math.max(most, length)
        }
      },
    )
    try {
      call()
    } finally {
      vi.unstubAllGlobals()
    }
    return most
  }

  /** A stream with no frame in it, only bytes that are none. */
  const claim = (total: number, bytes: number): Uint8Array =>
    joinBytes(flacFile({ bits: 4, blocks: [], channels: 1, total }), new Uint8Array(bytes))

  it('makes no more room for a stream of no stated length than was asked for', () => {
    const read = (): DecodedSound => decodeSound(claim(0, 10_000_000), { maxSeconds: 1 })
    expect(mostRoom(() => expect(read).toThrow(SoundFileError))).toBeLessThanOrEqual(44100)
  })

  it('makes no room for what a stream only says it holds', () => {
    // A block of silence takes ten bytes, so by its size alone a file of these could hold as much.
    const read = (): DecodedSound => decodeSound(claim(2 ** 25, 10_000))
    const refusal = expect.objectContaining({ reason: 'broken' })
    expect(mostRoom(() => expect(read).toThrow(refusal))).toBeLessThan(2 ** 18)
    expect(() => decodeSound(claim(2 ** 30, 200_000))).toThrow(
      expect.objectContaining({ reason: 'too-long' }),
    )
  })

  it('stops a small file that unpacks to days of silence', () => {
    const silence = {
      channels: [Array<number>(65535).fill(0)],
      codings: [{ kind: 'constant' }],
    } as const
    const head = flacFile({ bits: 16, blocks: [], channels: 1, total: 0 })
    const one = flacFile({ bits: 16, blocks: [silence], total: 0 })
    expect(decodeSound(one).frames).toBe(65535)
    const frame = one.subarray(head.length)
    const file = joinBytes(head, ...Array<Uint8Array>(4000).fill(frame))
    expect(file.length).toBeLessThan(60_000)
    expect(() => decodeSound(file, { maxSeconds: 60 })).toThrow(
      expect.objectContaining({ reason: 'too-long' }),
    )
  })

  it('keeps the first thousand markers of a file with more', () => {
    const points = little().u32(5000)
    for (let id = 1; id <= 5000; id += 1) {
      points.u32(id).u32(0).text('data').u32(0).u32(0).u32(id)
    }
    const body = little()
      .text('WAVE')
      .chunk('fmt ', little().u16(1).u16(1).u32(8000).u32(8000).u16(1).u16(8).done())
      .chunk('data', new Uint8Array(6000))
      .chunk('cue ', points.done())
      .done()
    const { markers = [] } = readSoundHeader(
      joinBytes(little().text('RIFF').u32(body.length).done(), body),
    ).facts
    expect(markers).toHaveLength(1000)
    expect(markers[999]).toEqual({ frame: 1000 })
  })

  it('reads a file with more comments than it keeps', () => {
    const silence = { channels: [[0, 0, 0, 0]], codings: [{ kind: 'constant' }] } as const
    const more = [comments(...Array.from({ length: 5000 }, (_, i) => `COMMENT=number ${i}`))]
    expect(decodeSound(flacFile({ bits: 16, blocks: [silence], more })).facts.texts).toHaveLength(
      20,
    )
  })
})
