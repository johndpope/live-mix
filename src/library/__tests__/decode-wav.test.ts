// WAV files written here byte by byte, in the ways they are met with: every
// depth, both byte orders, chunks that nobody expects, sizes a stream left
// open, and what makers of sound packs write beside the samples.

import { describe, expect, it } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { SoundFileError, decodeSound, readSoundHeader, sniffSound } from '../decode'
import {
  type ByteWriter,
  big,
  interleaved,
  joinBytes,
  little,
  sines,
  toWhole,
} from './fixtures/byte-writer'

const RATE = 44100

interface Format {
  tag?: number
  channels: number
  bits: number
  rate?: number
  /** Bytes after the sixteen every format has. */
  more?: Uint8Array
}

function formatChunk(
  { tag = 1, channels, bits, rate = RATE, more }: Format,
  writer: ByteWriter = little(),
): Uint8Array {
  const frameBytes = channels * Math.ceil(bits / 8)
  writer.u16(tag).u16(channels).u32(rate)
  writer
    .u32(rate * frameBytes)
    .u16(frameBytes)
    .u16(bits)
  if (more) writer.raw(more)
  return writer.done()
}

interface WavParts {
  format: Uint8Array
  data: Uint8Array
  /** Chunks between the format and the samples. */
  between?: readonly (readonly [id: string, body: Uint8Array])[]
  /** Chunks after the samples. */
  after?: readonly (readonly [id: string, body: Uint8Array])[]
}

function wav({ format, data, between = [], after = [] }: WavParts): Uint8Array {
  const body = little().text('WAVE').chunk('fmt ', format)
  for (const [id, bytes] of between) body.chunk(id, bytes)
  body.chunk('data', data)
  for (const [id, bytes] of after) body.chunk(id, bytes)
  const inside = body.done()
  return joinBytes(little().text('RIFF').u32(inside.length).done(), inside)
}

/** Sixteen bits, one channel: a small sound to hang other chunks on. */
function small(frames: number, parts: Partial<WavParts> = {}, bits = 16): Uint8Array {
  const data = interleaved(little(), sines(frames, 1), (writer, sample) =>
    writer.whole(toWhole(sample, bits), bits / 8),
  )
  return wav({ format: formatChunk({ channels: 1, bits }), data, ...parts })
}

/** The refusal a call ends in. */
function refusal(call: () => unknown): SoundFileError {
  try {
    call()
  } catch (error) {
    expect(error).toBeInstanceOf(SoundFileError)
    return error as SoundFileError
  }
  throw new Error('it was read')
}

const ODD = ['odd ', Uint8Array.of(1, 2, 3)] as const
const JUNK = ['JUNK', new Uint8Array(28)] as const

describe('the samples of a WAV file', () => {
  it.each([
    [8, 1],
    [8, 2],
    [16, 1],
    [16, 2],
    [24, 1],
    [24, 2],
    [32, 1],
    [32, 2],
  ])('%i bits, whole numbers, %i channels, with odd chunks between and after', (bits, count) => {
    const sound = sines(501, count)
    // Eight bits are written from 0 to 255 with silence at 128, every other depth around zero.
    const data = interleaved(little(), sound, (writer, sample) =>
      writer.whole(toWhole(sample, bits) + (bits === 8 ? 128 : 0), bits / 8),
    )
    const file = wav({
      format: formatChunk({ channels: count, bits }),
      data,
      between: [ODD, JUNK],
      after: [ODD, JUNK, ODD],
    })
    const decoded = decodeSound(file)
    expect(sniffSound(file)).toBe('wav')
    expect(decoded).toMatchObject({
      format: 'wav',
      sampleRate: RATE,
      channels: count,
      frames: 501,
      bits,
    })
    expect(decoded.audio).toHaveLength(count)
    const halfStep = 0.5 / 2 ** (bits - 1) + 2 ** -24
    decoded.audio.forEach((channel, c) => {
      expect(channel).toHaveLength(501)
      for (let i = 0; i < 501; i += 1) {
        expect(Math.abs(channel[i] - sound[c][i])).toBeLessThanOrEqual(halfStep)
      }
    })
  })

  it.each([
    [32, 1],
    [32, 2],
    [64, 1],
    [64, 2],
  ] as const)('%i bits, floats, %i channels, over full scale too', (bits, count) => {
    const sound = sines(400, count).map((channel) => channel.map((sample) => 2 * sample))
    const data = interleaved(little(), sound, (writer, sample) =>
      writer.float(sample, bits === 32 ? 4 : 8),
    )
    const decoded = decodeSound(
      wav({ format: formatChunk({ tag: 3, channels: count, bits }), data, between: [ODD] }),
    )
    expect(decoded.bits).toBe(bits)
    decoded.audio.forEach((channel, c) => expect(channel).toEqual(Float32Array.from(sound[c])))
  })

  it('takes a float that is no number as silence, so that one bad sample spoils nothing', () => {
    const data = little()
    for (const value of [0.5, NaN, Infinity, -Infinity, -0.25]) data.float(value, 4)
    const format = formatChunk({ tag: 3, channels: 1, bits: 32 })
    expect(decodeSound(wav({ format, data: data.done() })).audio[0]).toEqual(
      Float32Array.of(0.5, 0, 0, 0, -0.25),
    )
  })

  it.each([16, 24, 32] as const)('reads back what encodeWav wrote at %i bits', (bitDepth) => {
    const channels = sines(300, 3).map((channel) =>
      // On the steps of the depth, so that nothing is rounded on the way out.
      Float32Array.from(channel, (sample) =>
        bitDepth === 32 ? sample : toWhole(sample, bitDepth) / 2 ** (bitDepth - 1),
      ),
    )
    channels[0][0] = -1
    const decoded = decodeSound(
      new Uint8Array(encodeWav({ channels, sampleRate: 48000 }, { bitDepth })),
    )
    expect(decoded).toMatchObject({ channels: 3, frames: 300, sampleRate: 48000, bits: bitDepth })
    expect(decoded.audio).toEqual(channels)
  })

  it('reads the extensible format: twenty bits at the top of three bytes', () => {
    const guid = [0, 0, 0, 0, 0x10, 0, 0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71]
    const more = little().u16(22).u16(20).u32(4).u16(1).raw(guid).done()
    const data = little().whole(0x7ffff0, 3).whole(-0x800000, 3).whole(0x10, 3).done()
    const decoded = decodeSound(
      wav({ format: formatChunk({ tag: 0xfffe, channels: 1, bits: 24, more }), data }),
    )
    expect(decoded.bits).toBe(20)
    expect([...decoded.audio[0]]).toEqual([1 - 2 ** -19, -1, 2 ** -19])
  })

  it('reads A-law and mu-law by the steps the standard gives', () => {
    // ITU-T G.711: the loudest and the softest code of each sign, in sixteenths of its 13 and 14 bits.
    const read = (tag: number, codes: number[]): number[] =>
      [
        ...decodeSound(
          wav({ format: formatChunk({ tag, channels: 1, bits: 8 }), data: Uint8Array.from(codes) }),
        ).audio[0],
      ].map((sample) => sample * 32768)
    expect(read(6, [0xaa, 0x2a, 0xd5, 0x55])).toEqual([32256, -32256, 8, -8])
    expect(read(7, [0x80, 0x00, 0xff, 0x7f, 0xf0])).toEqual([32124, -32124, 0, 0, 120])
  })

  it('reads the byte order of RIFX', () => {
    const sound = sines(64, 2)
    const body = big()
      .text('WAVE')
      .chunk('fmt ', formatChunk({ channels: 2, bits: 16 }, big()))
      .chunk(
        'data',
        interleaved(big(), sound, (writer, sample) => writer.whole(toWhole(sample, 16), 2)),
      )
      .done()
    const decoded = decodeSound(joinBytes(big().text('RIFX').u32(body.length).done(), body))
    expect(decoded.audio[1]).toEqual(
      Float32Array.from(sound[1], (sample) => toWhole(sample, 16) / 32768),
    )
  })

  it('reads the extensible format in the byte order of RIFX', () => {
    // What names the kind of sample begins with a number of four bytes, then two of two.
    const kind = big().u32(1).u16(0).u16(0x10).raw([0x80, 0, 0, 0xaa, 0, 0x38, 0x9b, 0x71]).done()
    const more = big().u16(22).u16(32).u32(4).raw(kind).done()
    const body = big()
      .text('WAVE')
      .chunk('fmt ', formatChunk({ tag: 0xfffe, channels: 1, bits: 32, more }, big()))
      .chunk(
        'data',
        big()
          .whole(2 ** 30, 4)
          .whole(-(2 ** 31), 4)
          .done(),
      )
      .done()
    const decoded = decodeSound(joinBytes(big().text('RIFX').u32(body.length).done(), body))
    expect(decoded.bits).toBe(32)
    expect([...decoded.audio[0]]).toEqual([0.5, -1])
  })

  it.each(['RF64', 'BW64'])('takes the length of %s from its ds64 chunk', (form) => {
    const data = little().u16(16384).u16(0xc000).done()
    const sizes = little().u32(0).u32(0).u32(data.length).u32(0).u32(2).u32(0).u32(0).done()
    const body = little()
      .text('WAVE')
      .chunk('ds64', sizes)
      .chunk('fmt ', formatChunk({ channels: 1, bits: 16 }))
      .text('data')
      .u32(0xffffffff)
      .raw(data)
      .chunk('odd ', Uint8Array.of(7))
      .done()
    const decoded = decodeSound(joinBytes(little().text(form).u32(0xffffffff).done(), body))
    expect([...decoded.audio[0]]).toEqual([0.5, -0.5])
  })

  it('reads a length of over four gigabytes, which is what RF64 is for', () => {
    const size = 2 ** 33 + 16
    const body = little()
      .text('WAVE')
      .chunk('ds64', little().u32(0).u32(2).u32(16).u32(2).zeros(12).done())
      .chunk('fmt ', formatChunk({ channels: 2, bits: 16 }))
      .text('data')
      .u32(0xffffffff)
      .done()
    const start = joinBytes(little().text('RF64').u32(0xffffffff).done(), body)
    expect(readSoundHeader(start, start.length + size + 100).frames).toBe(size / 4)
  })

  it.each([0, 0xffffffff])('reads to the end where a stream left the length at %i', (size) => {
    const data = little().u16(16384).u16(8192).u16(4096).done()
    const body = little()
      .text('WAVE')
      .chunk('fmt ', formatChunk({ channels: 1, bits: 16 }))
      .text('data')
      .u32(size)
      .raw(data)
      .done()
    const file = joinBytes(little().text('RIFF').u32(size).done(), body)
    expect([...decodeSound(file).audio[0]]).toEqual([0.5, 0.25, 0.125])
    expect(readSoundHeader(file.subarray(0, 44), file.length).frames).toBe(3)
  })

  it('takes 0 at its word in a file that was closed, and not the chunks behind it for samples', () => {
    const texts = little().text('INFO').chunk('ISFT', little().text('A desk, 11.2').done()).done()
    for (const [id, body] of [['LIST', texts], ODD, ['bext', new Uint8Array(602)]] as const) {
      const file = small(0, { after: [[id, body]] })
      expect(refusal(() => decodeSound(file)).reason).toBe('empty')
      expect(refusal(() => readSoundHeader(file.subarray(0, 60), file.length)).reason).toBe('empty')
    }
    // One that was never closed says of all its lengths what it said at the start, whatever comes.
    const data = little().u16(16384).u16(0x4c4c).u16(0x4c4c).u16(8).u16(0).done()
    const file = joinBytes(small(0), data)
    expect(decodeSound(file).frames).toBe(5)
  })

  it('reads to the end where a stream left nothing in the ds64 chunk either', () => {
    const body = little()
      .text('WAVE')
      .chunk('ds64', new Uint8Array(28))
      .chunk('fmt ', formatChunk({ channels: 1, bits: 16 }))
      .text('data')
      .u32(0xffffffff)
      .u16(16384)
      .u16(0xc000)
      .done()
    const file = joinBytes(little().text('RF64').u32(0xffffffff).done(), body)
    expect([...decodeSound(file).audio[0]]).toEqual([0.5, -0.5])
  })

  it('refuses samples that are packed in a way it does not read, and says which', () => {
    const format = formatChunk({ tag: 0x55, channels: 2, bits: 16 })
    const error = refusal(() => decodeSound(wav({ format, data: new Uint8Array(64) })))
    expect(error.reason).toBe('unsupported')
    expect(error.message).toContain('0x0055')
  })

  it('refuses a sound one frame longer than was asked for, in words that hold for it', () => {
    expect(decodeSound(small(2 * RATE), { maxSeconds: 2 }).frames).toBe(2 * RATE)
    const error = refusal(() => decodeSound(small(2 * RATE + 1), { maxSeconds: 2 }))
    expect(error.reason).toBe('too-long')
    expect(error.message).toContain('This sound is 2.001 seconds long, and 2 is the most')
  })
})

describe('a WAV file that is cut off', () => {
  const whole = small(2000)
  it('is refused when more than half a percent is gone', () => {
    const error = refusal(() => decodeSound(whole.subarray(0, whole.length - 22)))
    expect(error.reason).toBe('cut-off')
    expect(error.message).toContain('2,000')
    expect(error.message).toContain('1,989')
  })

  it('is taken as it is when less is gone', () => {
    const decoded = decodeSound(whole.subarray(0, whole.length - 20))
    expect(decoded.frames).toBe(1990)
    expect(decoded.audio[0]).toEqual(decodeSound(whole).audio[0].subarray(0, 1990))
  })

  it('is taken as it is when one frame of a short one is gone', () => {
    const short = small(20)
    expect(decodeSound(short.subarray(0, short.length - 1)).frames).toBe(19)
  })
})

describe('the start of a WAV file', () => {
  it('says what the whole of it holds', () => {
    const file = small(60000, { between: [ODD] })
    const header = readSoundHeader(file.subarray(0, 4096), file.length)
    expect(header).toEqual({
      format: 'wav',
      sampleRate: RATE,
      channels: 1,
      frames: 60000,
      bits: 16,
      facts: {},
    })
  })

  it('refuses two billion frames in a hundred bytes before making room for them', () => {
    const body = little()
      .text('WAVE')
      .chunk('fmt ', formatChunk({ channels: 1, bits: 16 }))
      .text('data')
      .u32(4_000_000_000)
      .zeros(56)
      .done()
    const file = joinBytes(little().text('RIFF').u32(4_000_000_036).done(), body)
    expect(file).toHaveLength(100)
    expect(refusal(() => readSoundHeader(file)).reason).toBe('cut-off')
    expect(refusal(() => decodeSound(file)).reason).toBe('cut-off')
  })

  it.each([
    ['no channels', { channels: 0, bits: 16 }],
    ['more channels than are read', { channels: 33, bits: 16 }],
    ['samples of no bits', { channels: 1, bits: 0 }],
    ['whole numbers of 64 bits', { channels: 1, bits: 64 }],
    ['no rate', { channels: 1, bits: 16, rate: 0 }],
  ])('refuses %s', (_what, format) => {
    const file = wav({ format: formatChunk(format), data: new Uint8Array(64) })
    expect(['broken', 'unsupported']).toContain(refusal(() => readSoundHeader(file)).reason)
  })

  it('says what is missing of a whole file', () => {
    const format = formatChunk({ channels: 1, bits: 16 })
    for (const [body, missing] of [
      [little().text('WAVE').chunk('fmt ', format), 'samples'],
      [little().text('WAVE').chunk('data', new Uint8Array(64)), 'format'],
    ] as const) {
      const inside = body.done()
      const file = joinBytes(little().text('RIFF').u32(inside.length).done(), inside)
      const error = refusal(() => readSoundHeader(file))
      expect(error.reason).toBe('broken')
      expect(error.message).toContain(missing)
    }
  })

  it('says so when its format comes after the part it was given', () => {
    const body = little()
      .text('WAVE')
      .chunk('JUNK', new Uint8Array(9000))
      .chunk('fmt ', formatChunk({ channels: 1, bits: 16 }))
      .chunk('data', new Uint8Array(64))
      .done()
    const file = joinBytes(little().text('RIFF').u32(body.length).done(), body)
    expect(refusal(() => readSoundHeader(file.subarray(0, 4096), file.length)).reason).toBe(
      'cut-off',
    )
    expect(readSoundHeader(file).frames).toBe(32)
  })
})

describe('what a WAV file says of itself', () => {
  const facts = (chunks: NonNullable<WavParts['after']>) =>
    decodeSound(small(1000, { after: chunks })).facts

  const sampler = (root: number, fraction: number, loops: readonly [number, number][]) => {
    const body = little().u32(0).u32(0).u32(22676).u32(root).u32(fraction).u32(0).u32(0)
    body.u32(loops.length).u32(0)
    for (const [first, last] of loops) body.u32(0).u32(0).u32(first).u32(last).u32(0).u32(0)
    return ['smpl', body.done()] as const
  }

  const acid = (flags: number, root: number, beats: number, meter: [number, number], bpm: number) =>
    [
      'acid',
      little()
        .u32(flags)
        .u16(root)
        .u16(0x8000)
        .float(0, 4)
        .u32(beats)
        .u16(meter[1])
        .u16(meter[0])
        .float(bpm, 4)
        .done(),
    ] as const

  it('reads the root note with its fraction and the first loop of a sampler chunk', () => {
    // The last frame of a loop in the file is played too, so the loop ends one past it.
    expect(facts([sampler(57, 0x40000000, [[100, 899]])])).toEqual({
      rootNote: 57,
      fineCents: 25,
      loop: { startFrame: 100, endFrame: 900 },
    })
  })

  it('leaves out a loop that is not inside the sound, or that nobody set', () => {
    expect(facts([sampler(48, 0, [[1000, 2000]])])).toEqual({ rootNote: 48 })
    expect(facts([sampler(48, 0, [[500, 400]])])).toEqual({ rootNote: 48 })
    expect(facts([sampler(48, 0, [[0, 0]])])).toEqual({ rootNote: 48 })
  })

  it('ends a loop with the sound where a writer named the frame after its last', () => {
    expect(facts([sampler(48, 0, [[200, 1000]])]).loop).toEqual({ startFrame: 200, endFrame: 1000 })
  })

  it('reads a loop of eight beats at 92.5', () => {
    expect(facts([acid(0x06, 50, 8, [6, 8], 92.5)])).toEqual({
      oneShot: false,
      rootNote: 50,
      beats: 8,
      meter: [6, 8],
      tempo: 92.5,
    })
  })

  it('gives no root note when the flag says none was set', () => {
    expect(facts([acid(0x01, 60, 0, [4, 4], 120)])).toEqual({
      oneShot: true,
      meter: [4, 4],
      tempo: 120,
    })
  })

  it('takes a root someone set over the 60 a sampler chunk has when nobody did', () => {
    expect(facts([sampler(60, 0, []), acid(0x02, 54, 4, [4, 4], 100)]).rootNote).toBe(54)
    expect(facts([sampler(42, 0, []), acid(0x02, 54, 4, [4, 4], 100)]).rootNote).toBe(42)
  })

  it('reads an instrument chunk, whose fine tune says what a player has to add', () => {
    // A sound that has to be raised by 12 cents lies 12 under its note.
    const body = little().whole(45, 1).whole(12, 1).whole(0, 1).raw([0, 127, 1, 127]).done()
    expect(facts([['inst', body]])).toEqual({ rootNote: 45, fineCents: -12 })
  })

  it('reads its markers in order, with their names', () => {
    const points = little().u32(5)
    // A mark can stand behind the last frame, and none behind that.
    for (const [id, frame] of [
      [7, 600],
      [2, 10],
      [5, 300],
      [8, 1000],
      [9, 1001],
    ]) {
      points.u32(id).u32(frame).text('data').u32(0).u32(0).u32(frame)
    }
    const labels = little()
      .text('adtl')
      .chunk('labl', little().u32(2).text('Verse\0').done())
      .chunk('note', little().u32(5).text('not a name\0').done())
      .chunk('labl', little().u32(7).text('Out\0').done())
    expect(
      facts([
        ['LIST', labels.done()],
        ['cue ', points.done()],
      ]).markers,
    ).toEqual([
      { frame: 10, name: 'Verse' },
      { frame: 300 },
      { frame: 600, name: 'Out' },
      { frame: 1000 },
    ])
  })

  it('reads the texts that say what it is, with their control characters out', () => {
    const info = little()
      .text('INFO')
      .chunk('INAM', little().text('Low\tdrum\r\nloop\0').done())
      .chunk('ISFT', little().text('A program\0').done())
      .chunk('IGNR', little().raw([0x43, 0x61, 0x66, 0xc3, 0xa9, 0]).done())
      .chunk('ICMT', little().raw([0x43, 0x61, 0x66, 0xe9]).done())
      .chunk('IKEY', little().text('   \0').done())
    const described = little()
      .text('Recorded in a hall')
      .zeros(602 - 18)
    expect(
      facts([
        ['LIST', info.done()],
        ['bext', described.done()],
      ]).texts,
    ).toEqual(['Low drum loop', 'Café', 'Recorded in a hall'])
  })

  it('cuts a text to 300 characters and keeps twenty at most', () => {
    const info = little().text('INFO')
    for (let i = 0; i < 40; i += 1) {
      info.chunk('ICMT', little().text(`${i} `).text('x'.repeat(5000)).done())
    }
    const texts = facts([['LIST', info.done()]]).texts ?? []
    expect(texts).toHaveLength(20)
    for (const text of texts) expect(text).toHaveLength(300)
  })

  it('reads on past a chunk that is too short for what it should hold', () => {
    const short = Uint8Array.of(1, 2)
    expect(
      facts([
        ['smpl', short],
        ['acid', short],
        ['inst', short],
        ['cue ', short],
        ['LIST', short],
        ['bext', short],
      ]),
    ).toEqual({})
  })
})
