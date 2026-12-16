// CAF: samples that lie open in it, what a packed one says of itself before
// another program unpacks it, and the tags and hits of a loop.

import { describe, expect, it } from 'vitest'

import {
  decodeSound,
  openSamples,
  packedSound,
  readSoundHeader,
  sniffSound,
  stretchOf,
} from '../decode'
import { type FileFacts } from '../types'
import { type ByteWriter, big, interleaved, little, sines, toWhole } from './fixtures/byte-writer'
import { type CafParts, cafFile, loopHits, type LoopTag, loopTags } from './fixtures/caf-writer'
import { writtenBytes } from './fixtures/written-bytes'

describe('a CAF file written out by hand', () => {
  /** A packed loop of 5.333 seconds: eight beats at 90 to the minute. */
  const LOOP = writtenBytes(`
    "caff" 0001 0000                    | the first version
    "desc" 00000000 00000020
      40E58880 00000000                 | 44,100 frames a second
      "aac " 00000000
      00000000 00000400                 | packets of any size, 1,024 frames each
      00000002 00000000                 | two channels, no bits
    "pakt" 00000000 0000001A
      00000000 000000E8                 | 232 packets
      00000000 000396C0                 | 235,200 frames of sound
      00000840 00000100                 | 2,112 before them, 256 behind
      1122                              | how large the packets are
    "free" 00000000 00000003 000000     | an odd size, and nothing to fill it up
    "data" 00000000 00000008
      00000001 AABBCCDD                 | changed once, then what is packed
    "uuid" 00000000 000000B5
      29819273B5BF4AEFB78D62D1EF90BB2C  | what the loop is filed under
      00000008
      "subcategory" 00 "Electric Guitar" 00
      "category" 00 "Guitars" 00
      "key signature" 00 "F#" 00
      "time signature" 00 "4/4" 00
      "beat count" 00 "8" 00
      "descriptors" 00 "Single,Melodic,Grooving" 00
      "genre" 00 "Slow Ones" 00
      "key type" 00 "minor" 00
    "uuid" 00000000 00000048
      0352811B9D5D42E1882D6AF61A6B330C  | where it is hit
      00000000 0001 0000 0032 0010 00000000
      00000003
      0001 0000 00000000 00000000
      0001 0000 00000000 00002454       | frame 9,300
      0001 0000 00000000 00035F48       | frame 221,000
  `)

  it('says what it holds, and what a decoder gives before and behind that', () => {
    expect(packedSound(LOOP)).toEqual({
      format: 'caf',
      channels: 2,
      sampleRate: 44100,
      frames: 235200,
      before: 2112,
      behind: 256,
      facts: {
        beats: 8,
        meter: [4, 4],
        key: { root: 6, mode: 'minor' },
        oneShot: false,
        kinds: ['Electric Guitar', 'Guitars'],
        texts: ['Electric Guitar', 'Guitars', 'Slow Ones', 'Single', 'Melodic', 'Grooving'],
        markers: [{ frame: 0 }, { frame: 9300 }, { frame: 221000 }],
      },
    })
  })

  it('is known for what it is and how long it is, and is not unpacked here', () => {
    expect(sniffSound(LOOP)).toBe('caf')
    expect(readSoundHeader(LOOP)).toMatchObject({
      ...{ format: 'caf', frames: 235200, channels: 2, bits: 0 },
    })
    expect(openSamples(LOOP, LOOP.length)).toBeUndefined()
    expect(() => decodeSound(LOOP)).toThrow(
      'This CAF file has its samples packed as "aac ", and only those that lie open are read here. Export it as WAV.',
    )
  })

  it('gives samples that lie open, the high byte first', () => {
    const sound = decodeSound(
      writtenBytes(`
        "caff" 0001 0000
        "desc" 00000000 00000020
          40E58880 00000000 "lpcm" 00000000
          00000004 00000001 00000002 00000010   | four bytes a frame, two channels, 16 bits
        "data" 00000000 00000010
          00000000
          4000 C000                             | a half, and a half under nothing
          0001 8000                             | the smallest step, and as low as it goes
          7FFF 0000
      `),
    )
    expect(sound).toMatchObject({ format: 'caf', sampleRate: 44100, channels: 2, frames: 3 })
    expect(sound.bits).toBe(16)
    expect(sound.facts).toEqual({})
    expect([...sound.audio[0]]).toEqual([0.5, 2 ** -15, 1 - 2 ** -15])
    expect([...sound.audio[1]]).toEqual([-0.5, -1, 0])
  })
})

describe('the chunks of a CAF file', () => {
  const PACKED = { kind: 'ima4', packetBytes: 68, packetFrames: 64, bits: 0 }
  const TEN_PACKETS = new Uint8Array(68 * 10)
  const tableOf = (text: string) => {
    const file = cafFile({ ...PACKED, data: TEN_PACKETS, before: [['pakt', writtenBytes(text)]] })
    return packedSound(file)?.frames
  }

  it('count once, and the first of each is the one that does', () => {
    const mono = writtenBytes('40E58880 00000000 "lpcm" 00*4 00000002 00000001 00000001 00000010')
    const open = cafFile({
      data: new Uint8Array(400),
      before: [['desc', mono]],
      after: [
        ['data', new Uint8Array(44)],
        loopTags(['beat count', '8']),
        loopTags(['beat count', '32']),
      ],
    })
    expect(readSoundHeader(open)).toMatchObject({ channels: 2, frames: 100, facts: { beats: 8 } })
    const second = writtenBytes('00*8 00000000 00000005 00*8')
    const table = [581, 0, 59] as const
    const packed = cafFile({ ...PACKED, data: TEN_PACKETS, table, after: [['pakt', second]] })
    expect(packedSound(packed)?.frames).toBe(581)
  })

  it('are believed where they are whole, and say what can be', () => {
    expect(tableOf('00*8 00000000 00000245 00*8')).toBe(581)
    expect(tableOf('00*8 00000000 00000245 00*4')).toBe(640)
    // One frame less than none.
    expect(tableOf('00*8 FFFFFFFF FFFFFFFF 00*8')).toBe(640)
    expect(() =>
      readSoundHeader(
        writtenBytes(`
          "caff" 0001 0000
          "desc" 00000000 00000018
            40E58880 00000000 "lpcm" 00000000
            00000004 00000001                   | and neither channels nor bits
          "data" 00000000 00000008 00000000 4000C000
        `),
      ),
    ).toThrow('This CAF file has no chunk that holds its format. Export it again.')
  })

  it('can be longer than four bytes can say', () => {
    const start = writtenBytes(`
      "caff" 0001 0000
      "desc" 00000000 00000020
        40E58880 00000000 "lpcm" 00000000
        00000004 00000001 00000002 00000010
      "data" 00000001 00000004 00000000     | 4 GB behind the count of changes
    `)
    expect(openSamples(start, start.length + 2 ** 32)?.header.frames).toBe(2 ** 30)
  })

  it('end where something stands that is none', () => {
    const beatsBehind = (id: string) => {
      const after = [[id, new Uint8Array(4)] as const, loopTags(['beat count', '8'])]
      return readSoundHeader(cafFile({ data: new Uint8Array(400), after })).facts.beats
    }
    expect(beatsBehind('free')).toBe(8)
    expect(beatsBehind('\u0001\u0002\u0003\u0004')).toBeUndefined()
  })
})

describe('the samples of a CAF file', () => {
  const onSteps = (channel: Float64Array, bits: number): Float32Array =>
    Float32Array.from(channel, (sample) => toWhole(sample, bits) / 2 ** (bits - 1))
  const orders = [
    ['high', big, 0],
    ['low', little, 2],
  ] as const

  for (const [first, writer, order] of orders) {
    it.each([8, 16, 24, 32])(`are read with %i bits, the ${first} byte first`, (bits) => {
      const sound = sines(200, 2)
      const data = interleaved(writer(), sound, (to, sample) =>
        to.whole(toWhole(sample, bits), bits / 8),
      )
      const decoded = decodeSound(cafFile({ data, flags: order, packetBytes: bits / 4, bits }))
      expect(decoded.bits).toBe(bits)
      expect(decoded.audio).toEqual(sound.map((channel) => onSteps(channel, bits)))
    })

    it.each([4, 8] as const)(`are read as floats of %i bytes, the ${first} byte first`, (width) => {
      const sound = sines(100, 2)
      const data = interleaved(writer(), sound, (to, sample) => to.float(sample, width))
      const shape = { packetBytes: 2 * width, bits: 8 * width }
      const decoded = decodeSound(cafFile({ data, flags: 1 + order, ...shape }))
      expect(decoded.bits).toBe(8 * width)
      expect(decoded.audio).toEqual(sound.map((channel) => Float32Array.from(channel)))
    })
  }

  it('are read where 24 bits lie at the top of four bytes, in either order', () => {
    // A quarter, and the lowest there is.
    const high = cafFile({
      ...{ channels: 1, packetBytes: 4, bits: 24 },
      data: Uint8Array.of(0x20, 0, 0, 0, 0x80, 0, 0, 0),
    })
    const low = cafFile({
      ...{ channels: 1, packetBytes: 4, bits: 24, flags: 2 },
      data: Uint8Array.of(0, 0, 0, 0x20, 0, 0, 0, 0x80),
    })
    for (const file of [high, low]) {
      expect(decodeSound(file)).toMatchObject({ bits: 24 })
      expect([...decodeSound(file).audio[0]]).toEqual([0.25, -1])
    }
  })

  it('are found by the head of the file alone, and a stretch of them read without the rest', () => {
    const sound = sines(5000, 2)
    const write = (to: ByteWriter, sample: number) => void to.whole(toWhole(sample, 16), 2)
    const file = cafFile({
      data: interleaved(big(), sound, write),
      before: [['free', new Uint8Array(3001)]],
      after: [loopTags(['beat count', '8'])],
    })
    const opened = openSamples(file.subarray(0, 3200), file.length)
    if (!opened) throw new Error('its samples do not lie open')
    expect(opened.header).toMatchObject({ format: 'caf', frames: 5000, channels: 2 })
    expect(opened.header.facts).toEqual({})
    const { at, bytes } = stretchOf(opened, { from: 4000, to: 4010 })
    expect(bytes).toBe(40)
    expect(file.subarray(at, at + bytes)).toEqual(
      interleaved(
        big(),
        sound.map((channel) => channel.subarray(4000, 4010)),
        write,
      ),
    )
    // The tags are behind the samples, so they are there only with all of the file.
    expect(readSoundHeader(file).facts).toEqual({ beats: 8, oneShot: false })
  })

  it('go on to the end of a file that leaves their length open', () => {
    const data = new Uint8Array(400).fill(0x10)
    expect(decodeSound(cafFile({ data, open: true })).frames).toBe(100)
  })

  it('are refused when the file was cut off, and when its start is too short to find them', () => {
    const file = cafFile({ data: new Uint8Array(4000) })
    expect(decodeSound(file.subarray(0, file.length - 20)).frames).toBe(995)
    expect(() => decodeSound(file.subarray(0, file.length - 24))).toThrow(
      'This CAF file says it holds 1,000 frames and has 994 of them.',
    )
    expect(() => readSoundHeader(file.subarray(0, 60), file.length)).toThrow(
      'The first 60 bytes of this CAF file do not reach its samples: read more of it.',
    )
    expect(() => decodeSound(file.subarray(0, 52))).toThrow(
      'This CAF file has no chunk that holds its samples. Export it again.',
    )
  })

  it.each<[string, Partial<CafParts>]>([
    ['whole numbers of four bits', { bits: 4, packetBytes: 2 }],
    ['more bits than it has bytes for', { bits: 24, packetBytes: 4 }],
    ['frames of a length that its channels do not share', { packetBytes: 5 }],
    ['floats of sixteen bits', { flags: 1 }],
    ['floats of four bytes in eight', { flags: 1, bits: 32, packetBytes: 16 }],
    ['packets of several frames', { packetFrames: 2 }],
  ])('are refused with %s', (_what, parts) => {
    const file = cafFile({ data: new Uint8Array(400), ...parts })
    expect(() => readSoundHeader(file)).toThrow(
      /^This CAF file writes its samples as .* export it as one of these\.$/,
    )
  })

  it('are refused in a later version of the format, whose rules nobody knows yet', () => {
    const file = cafFile({ data: new Uint8Array(400) })
    file[5] = 2
    expect(() => readSoundHeader(file)).toThrow(
      'This CAF file is of version 2 of its format, and 1 is the one that is read.',
    )
  })
})

describe('a packed CAF file', () => {
  it('whose packets are all of one size needs no table to say how long it is', () => {
    const parts = { kind: 'ima4', packetBytes: 68, packetFrames: 64, bits: 0 }
    const data = new Uint8Array(68 * 10)
    expect(packedSound(cafFile({ ...parts, data }))).toEqual({
      ...{ format: 'caf', channels: 2, sampleRate: 44100 },
      ...{ frames: 640, before: 0, behind: 0, facts: {} },
    })
    const frames = { kind: 'ulaw', packetBytes: 2, packetFrames: 1, bits: 8 }
    expect(packedSound(cafFile({ ...frames, data: new Uint8Array(100) }))?.frames).toBe(50)
    // With one, the last packet is not all sound.
    expect(packedSound(cafFile({ ...parts, data, table: [581, 0, 59] }))).toMatchObject({
      ...{ frames: 581, before: 0, behind: 59 },
    })
  })

  it('is as long as it says, told from its start alone', () => {
    const parts = { kind: 'aac ', packetBytes: 0, packetFrames: 1024, bits: 0 }
    const table = [588000, 2112, 736] as const
    const file = cafFile({ ...parts, data: new Uint8Array(9000), table })
    expect(readSoundHeader(file.subarray(0, 120), file.length).frames).toBe(588000)
    // Where that stands behind what was read, nothing is said of it.
    expect(readSoundHeader(file.subarray(0, 60), file.length).frames).toBe(0)
  })

  it('says what it can when its end was cut off', () => {
    const file = cafFile({
      ...{ kind: 'aac ', packetBytes: 0, packetFrames: 1024, bits: 0, data: new Uint8Array(90) },
      table: [10240, 0, 0],
      after: [loopTags(['beat count', '8'], ['genre', 'House']), loopHits(0, 500, 900)],
    })
    const said = (cut: number) => packedSound(file.subarray(0, file.length - cut))
    expect(said(0)?.facts.markers).toHaveLength(3)
    // Half of the last hit is gone, and then the last letters of the tags.
    expect(said(5)?.facts.markers).toEqual([{ frame: 0 }, { frame: 500 }])
    expect(said(87)?.facts).toEqual({ beats: 8, oneShot: false })
    expect(said(87)?.frames).toBe(10240)
  })

  it('is nothing that lies open, is of another kind, or is no sound', () => {
    expect(packedSound(cafFile({ data: new Uint8Array(40) }))).toBeUndefined()
    expect(packedSound(new TextEncoder().encode('ID3 and what comes after it'))).toBeUndefined()
    expect(packedSound(writtenBytes('"caff" 0001 0000 "desc"'))).toBeUndefined()
    expect(packedSound(new Uint8Array(0))).toBeUndefined()
  })
})

describe('what the tags of a loop say', () => {
  const facts = (...pairs: readonly LoopTag[]): FileFacts =>
    readSoundHeader(cafFile({ data: new Uint8Array(4000), after: [loopTags(...pairs)] })).facts

  it.each([
    ['E', 'major', { root: 4, mode: 'major' }],
    ['Bb', 'minor', { root: 10, mode: 'minor' }],
    ['C#', 'minor', { root: 1, mode: 'minor' }],
    ['Gb', 'major', { root: 6, mode: 'major' }],
    // Without one of the two it says which note it is about, and not which key it is in.
    ['E', 'both', undefined],
    ['E', 'neither', undefined],
    ['E', '', undefined],
    // This one was seen, and is no note.
    ['Bc', 'minor', undefined],
    ['', 'minor', undefined],
  ] as const)('of the key %j with %j', (key, type, expected) => {
    expect(facts(['key type', type], ['key signature', key]).key).toEqual(expected)
  })

  it('a loop, only where its beats are counted', () => {
    expect(facts(['beat count', '32'], ['time signature', '6/8'])).toEqual({
      beats: 32,
      meter: [6, 8],
      oneShot: false,
    })
    expect(facts(['beat count', '0'], ['time signature', '4'])).toEqual({})
    expect(facts(['beat count', '12.5'])).toEqual({})
    expect(facts(['category', 'Sound Effect'])).toEqual({
      kinds: ['Sound Effect'],
      texts: ['Sound Effect'],
    })
  })

  it('what it is filed under, each word of a list by itself and none twice', () => {
    expect(
      facts(
        ['descriptors', 'Single, Dark,,Single,Piano'],
        ['category', 'Keyboards'],
        ['collection', 'Nobody asked'],
        ['genre', ''],
        ['subcategory', 'Piano'],
      ).texts,
    ).toEqual(['Piano', 'Keyboards', 'Single', 'Dark'])
  })

  it('as far as a hundred of them, which is more than any loop has', () => {
    const others = (count: number) =>
      Array.from({ length: count }, (_, i): LoopTag => [`other ${i}`, 'text'])
    expect(facts(...others(99), ['beat count', '8']).beats).toBe(8)
    expect(facts(...others(100), ['beat count', '8'])).toEqual({})
  })
})

describe('the hits of a loop', () => {
  const marked = (chunk: ReturnType<typeof loopHits>) =>
    readSoundHeader(cafFile({ data: new Uint8Array(4000), after: [chunk] })).facts.markers
  const hits = (...frames: number[]) => marked(loopHits(...frames))

  it('are in order, as far as the sound goes', () => {
    expect(hits(0, 250, 1000, 1001)).toEqual([{ frame: 0 }, { frame: 250 }, { frame: 1000 }])
    expect(hits(500, 20)).toEqual([{ frame: 20 }, { frame: 500 }])
    expect(hits()).toBeUndefined()
    expect(hits(5000)).toBeUndefined()
  })

  it('are those with a one in front of them, and at most a thousand', () => {
    const list = writtenBytes(`
      0352811B9D5D42E1882D6AF61A6B330C
      00000000 0001 0000 0032 0010 00000000
      00000003
      0000 0000 00000000 000000FA
      0001 0000 00000000 000001F4           | frame 500
      0002 0000 00000000 00000190
    `)
    expect(marked(['uuid', list])).toEqual([{ frame: 500 }])
    expect(hits(...new Array<number>(1200).fill(7))).toHaveLength(1000)
  })
})
