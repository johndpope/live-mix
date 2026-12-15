// AIFF and AIFC: files another program wrote, held to the samples they were
// made from, and files written here byte by byte for what that program never
// writes.

import { describe, expect, it } from 'vitest'

import { SoundFileError, decodeSound, readSoundHeader, sniffSound } from '../decode'
import { fromBase64 } from './fixtures/base64'
import {
  type ByteWriter,
  big,
  interleaved,
  joinBytes,
  little,
  sines,
  toWhole,
} from './fixtures/byte-writer'
import {
  AIFC_BIG_24_MONO,
  AIFC_FLOAT_MONO,
  AIFC_LITTLE_16_MONO,
  AIFF_16_STEREO,
} from './fixtures/ffmpeg-files'
import { sourceSound } from './fixtures/source-sound'
import { writtenBytes } from './fixtures/written-bytes'

/** A rate as the 80-bit float AIFF keeps it in: the power of two, then 64 bits with the one in front. */
function rateBytes(rate: number): Uint8Array {
  const power = Math.floor(Math.log2(rate))
  const mantissa = rate / 2 ** power
  const high = Math.floor(mantissa * 2 ** 31)
  const low = Math.round((mantissa * 2 ** 31 - high) * 2 ** 32)
  return big()
    .u16(16383 + power)
    .u32(high)
    .u32(low)
    .done()
}

interface AiffParts {
  channels: number
  frames: number
  bits: number
  data: Uint8Array
  rate?: number
  /** The kind of an AIFC file. A plain AIFF has none. */
  kind?: string
  /** Bytes between the head of the samples' chunk and the samples. */
  offset?: number
  before?: readonly (readonly [id: string, body: Uint8Array])[]
  after?: readonly (readonly [id: string, body: Uint8Array])[]
}

function aiff(parts: AiffParts): Uint8Array {
  const { channels, frames, bits, data, rate = 44100, kind, offset = 0 } = parts
  const common = big().u16(channels).u32(frames).u16(bits).raw(rateBytes(rate))
  if (kind !== undefined) common.text(kind).raw([0, 0])
  const body = big().text(kind === undefined ? 'AIFF' : 'AIFC')
  for (const [id, bytes] of parts.before ?? []) body.chunk(id, bytes)
  body.chunk('COMM', common.done())
  body.chunk('SSND', big().u32(offset).u32(0).zeros(offset).raw(data).done())
  for (const [id, bytes] of parts.after ?? []) body.chunk(id, bytes)
  const inside = body.done()
  return joinBytes(big().text('FORM').u32(inside.length).done(), inside)
}

const written = (
  writer: ByteWriter,
  sound: readonly ArrayLike<number>[],
  bits: number,
): Uint8Array =>
  interleaved(writer, sound, (to, sample) => to.whole(toWhole(sample, bits), bits / 8))

/** A sound on the steps of `bits`, as 32 bits of float hold it. */
const onSteps = (channel: Float64Array, bits: number): Float32Array =>
  Float32Array.from(channel, (sample) => toWhole(sample, bits) / 2 ** (bits - 1))

describe('AIFF and AIFC files another program wrote', () => {
  it.each([
    ['AIFF, 16 bits', AIFF_16_STEREO, 2, 16, 16],
    ['AIFC, 16 bits, the low byte first', AIFC_LITTLE_16_MONO, 1, 16, 16],
    ['AIFC, 24 bits, the high byte first', AIFC_BIG_24_MONO, 1, 24, 24],
    ['AIFC, floats', AIFC_FLOAT_MONO, 1, 16, 32],
  ])('%s', (_what, text, channels, sourceBits, bits) => {
    const file = fromBase64(text)
    const source = sourceSound(2000, channels, sourceBits)
    const decoded = decodeSound(file)
    expect(sniffSound(file)).toBe('aiff')
    expect(decoded).toMatchObject({
      format: 'aiff',
      sampleRate: 44100,
      channels,
      frames: 2000,
      bits,
    })
    decoded.audio.forEach((channel, c) =>
      expect(channel).toEqual(
        Float32Array.from(source[c], (sample) => sample / 2 ** (sourceBits - 1)),
      ),
    )
    expect(readSoundHeader(file.subarray(0, 80), file.length).frames).toBe(2000)
  })
})

describe('the samples of an AIFF file', () => {
  it.each([
    [8, undefined],
    [16, undefined],
    [24, undefined],
    [32, undefined],
    [8, 'NONE'],
    [16, 'NONE'],
    [16, 'twos'],
    [24, 'in24'],
    [32, 'in32'],
  ])('%i bits, the high byte first, kind %s', (bits, kind) => {
    const sound = sines(300, 2)
    const file = aiff({
      channels: 2,
      frames: 300,
      bits,
      kind,
      offset: 4,
      data: written(big(), sound, bits),
      before: [['odd ', Uint8Array.of(1, 2, 3)]],
      after: [['odd ', Uint8Array.of(1)]],
    })
    const decoded = decodeSound(file)
    expect(decoded.bits).toBe(bits)
    expect(decoded.audio).toEqual(sound.map((channel) => onSteps(channel, bits)))
  })

  it.each([8, 16, 24, 32])('%i bits, the low byte first', (bits) => {
    const sound = sines(100, 1)
    const data = written(little(), sound, bits)
    const decoded = decodeSound(aiff({ channels: 1, frames: 100, bits, kind: 'sowt', data }))
    expect(decoded.audio[0]).toEqual(onSteps(sound[0], bits))
  })

  it.each([
    ['fl32', 4],
    ['FL32', 4],
    ['fl64', 8],
    ['FL64', 8],
  ] as const)('floats of the kind %s', (kind, width) => {
    const sound = sines(100, 2)
    const data = interleaved(big(), sound, (to, sample) => to.float(sample, width))
    const decoded = decodeSound(aiff({ channels: 2, frames: 100, bits: 8 * width, kind, data }))
    expect(decoded.bits).toBe(8 * width)
    expect(decoded.audio).toEqual(sound.map((channel) => Float32Array.from(channel)))
  })

  it('reads twelve bits, which lie at the top of two bytes', () => {
    const data = big().whole(0x7ff0, 2).whole(-0x8000, 2).whole(0x10, 2).done()
    const decoded = decodeSound(aiff({ channels: 1, frames: 3, bits: 12, data }))
    expect(decoded.bits).toBe(12)
    expect([...decoded.audio[0]]).toEqual([1 - 2 ** -11, -1, 2 ** -11])
  })

  it.each([8000, 22050, 44100, 48000, 96000, 192000])('reads the rate %i', (rate) => {
    const file = aiff({ channels: 1, frames: 4, bits: 8, rate, data: new Uint8Array(4) })
    expect(readSoundHeader(file).sampleRate).toBe(rate)
  })

  it('rounds the odd rate of an old machine to a whole number', () => {
    const file = aiff({
      channels: 1,
      frames: 4,
      bits: 8,
      rate: 22254.54545454545,
      data: new Uint8Array(4),
    })
    expect(readSoundHeader(file).sampleRate).toBe(22255)
  })

  it('refuses packed samples and names their kind', () => {
    const file = aiff({ channels: 1, frames: 64, bits: 16, kind: 'ima4', data: new Uint8Array(34) })
    expect(() => decodeSound(file)).toThrow(SoundFileError)
    expect(() => decodeSound(file)).toThrow(/ima4/)
  })

  it('refuses a file that ends early, and one that claims what cannot be', () => {
    const file = aiff({ channels: 1, frames: 1000, bits: 16, data: new Uint8Array(2000) })
    expect(decodeSound(file.subarray(0, file.length - 10)).frames).toBe(995)
    expect(() => decodeSound(file.subarray(0, file.length - 12))).toThrow(/1,000 frames/)
    const claim = aiff({ channels: 1, frames: 2_000_000_000, bits: 16, data: new Uint8Array(40) })
    expect(() => readSoundHeader(claim)).toThrow(/2,000,000,000 frames/)
    const none = aiff({ channels: 1, frames: 0, bits: 16, data: new Uint8Array(40) })
    expect(() => readSoundHeader(none)).toThrow(/nothing to hear/)
  })

  it('says of one written as a stream that it was never finished, and what to do', () => {
    // Its lengths were to be filled in at the end: the samples' chunk has none, and then come samples.
    const stream = big()
      .text('FORM')
      .u32(0)
      .text('AIFF')
      .chunk('COMM', big().u16(1).u32(0).u16(16).raw(rateBytes(44100)).done())
      .text('SSND')
      .u32(0)
      .zeros(8 + 2000)
      .done()
    expect(() => decodeSound(stream)).toThrow(/never finished.*export it again/)
  })
})

describe('what an AIFF file says of itself', () => {
  const facts = (chunks: NonNullable<AiffParts['after']>) =>
    readSoundHeader(
      aiff({ channels: 1, frames: 1000, bits: 8, data: new Uint8Array(1000), before: chunks }),
    ).facts

  /** A name behind its length, padded so that both together are even. */
  const named = (writer: ByteWriter, name: string): ByteWriter => {
    writer.whole(name.length, 1).text(name)
    return name.length % 2 === 0 ? writer.zeros(1) : writer
  }

  const marks = (marks: readonly [id: number, frame: number, name: string][]) => {
    const body = big().u16(marks.length)
    for (const [id, frame, name] of marks) named(body.u16(id).u32(frame), name)
    return ['MARK', body.done()] as const
  }

  const instrument = (
    note: number,
    detune: number,
    loop: [mode: number, from: number, to: number],
  ) =>
    [
      'INST',
      big()
        .raw([note])
        .whole(detune, 1)
        .raw([0, 127, 1, 127])
        .u16(0)
        .u16(loop[0])
        .u16(loop[1])
        .u16(loop[2])
        .zeros(6)
        .done(),
    ] as const

  const basic = (beats: number, root: number, scale: number, meter: [number, number]) =>
    [
      'basc',
      big()
        .u32(1)
        .u32(beats)
        .u16(root)
        .u16(scale)
        .u16(meter[0])
        .u16(meter[1])
        .u16(1)
        .zeros(66)
        .done(),
    ] as const

  it('reads the note, the fine tune and the held loop between two marks', () => {
    // A mark stands in front of its frame, so a loop ends where the mark of its end is.
    expect(
      facts([
        instrument(52, -8, [1, 3, 4]),
        marks([
          [4, 900, 'out'],
          [3, 200, 'loop'],
          [9, 50, ''],
        ]),
      ]),
    ).toEqual({
      rootNote: 52,
      fineCents: 8,
      loop: { startFrame: 200, endFrame: 900 },
      markers: [{ frame: 50 }, { frame: 200, name: 'loop' }, { frame: 900, name: 'out' }],
    })
  })

  it('gives no loop when it is switched off, has no length or lacks a mark', () => {
    const points = marks([
      [1, 100, 'a'],
      [2, 800, 'b'],
    ])
    expect(facts([instrument(52, 0, [0, 1, 2]), points]).loop).toBeUndefined()
    expect(facts([instrument(52, 0, [1, 1, 5]), points]).loop).toBeUndefined()
    expect(facts([instrument(52, 0, [1, 2, 1]), points]).loop).toBeUndefined()
    expect(facts([instrument(52, 0, [1, 2, 2]), points]).loop).toBeUndefined()
  })

  it('reads its name and its notes', () => {
    expect(
      facts([
        ['ANNO', big().text('Played twice').done()],
        ['NAME', big().text('Slow tune').done()],
        ['ANNO', big().text('In one take').done()],
        ['AUTH', big().text('Somebody').done()],
      ]).texts,
    ).toEqual(['Played twice', 'Slow tune', 'In one take'])
  })

  it('reads the beats, the key and the meter of a loop', () => {
    expect(facts([basic(16, 57, 1, [4, 4])])).toEqual({
      beats: 16,
      rootNote: 57,
      key: { root: 9, mode: 'minor' },
      meter: [4, 4],
    })
    expect(facts([basic(6, 60, 2, [6, 8])]).key).toEqual({ root: 0, mode: 'major' })
  })

  it('gives no key when the loop fits neither scale or no root is set', () => {
    expect(facts([basic(8, 50, 3, [4, 4])])).toEqual({ beats: 8, rootNote: 50, meter: [4, 4] })
    expect(facts([basic(8, 0, 2, [4, 4])])).toEqual({ beats: 8, meter: [4, 4] })
  })

  const FILED = writtenBytes(`
    00000001
    "Percussion" 00*40                  | its kind, in fifty bytes
    "Shaker" 00*44                      | which of those
    "Slow Ones" 00*41                   | its style
    00*66                               | a fourth text that is empty, and zeros
    0002
    "Single" 00*44 "Dark" 00*46
    "Nobody" 00*44                      | one more than it counts
  `)
  const HIT = writtenBytes(`
    0001 0000 0010 0000 00000000 00*60
    00000005
    0001 0000 00000000 00*16
    0001 0000 000000FA 00*16            | frame 250
    0000 0000 000000FB 00*16            | without a one in front of it
    0001 0000 000003E8 00*16            | frame 1,000, which is the end
    0001 0000 000003E9 00*16            | and one behind that
  `)

  it('reads what a loop is filed under, and where it is hit', () => {
    expect(facts([basic(32, 0, 3, [4, 4]), ['cate', FILED], ['trns', HIT]])).toEqual({
      beats: 32,
      meter: [4, 4],
      kinds: ['Shaker', 'Percussion'],
      texts: ['Shaker', 'Percussion', 'Slow Ones', 'Single', 'Dark'],
      markers: [{ frame: 0 }, { frame: 250 }, { frame: 1000 }],
    })
  })

  it('keeps the marks of a loop beside its hits, and reads no more of either than is there', () => {
    const cut = [['cate', FILED.subarray(0, 300)] as const, ['trns', HIT.subarray(0, 120)] as const]
    expect(facts([...cut, marks([[1, 200, 'here']])])).toEqual({
      kinds: ['Shaker', 'Percussion'],
      texts: ['Shaker', 'Percussion', 'Slow Ones', 'Single'],
      markers: [{ frame: 0 }, { frame: 200, name: 'here' }],
    })
    expect(
      facts([
        ['cate', FILED.subarray(0, 150)],
        ['trns', HIT.subarray(0, 74)],
      ]),
    ).toEqual({})
  })
})
