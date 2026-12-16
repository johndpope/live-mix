// A stretch of a file that lies on a disk: all the notes of a piano can lie one
// after another in one file of a quarter of an hour. That only its own bytes are
// read where samples lie open, that it is exact to the frame, and what is done
// where they are packed. And files that another program has to unpack, with what
// these say of themselves.

import {
  type FileHandle,
  mkdir,
  mkdtemp,
  open,
  rm,
  stat,
  truncate,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline, type Workers } from '../../headless/jobs'
import { soundId } from '../../library/entry'
import { type HeardFile, type OpenedFile, type SoundFile } from '../../library/hear-file'
import { big, joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { cafFile, loopHits, loopTags } from '../../library/__tests__/fixtures/caf-writer'
import { flacFile } from '../../library/__tests__/fixtures/flac-writer'
import { hertz, RATE, tone } from '../../library/__tests__/fixtures/made-audio'
import { type Decoder, ffmpegAt, type FfmpegFormat } from '../library/ffmpeg'
import { type Passed, Reader, type Taken } from '../library/read-file'
import { wavHead } from './library-kit'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

const disk = vi.hoisted(() => ({
  /** Every stretch of bytes that an open file was asked for. */
  reads: [] as { at: number; bytes: number }[],
  /** How many files are open, and the most that were at one time. */
  open: 0,
  most: 0,
  /** Done once before the next read of an open file. */
  beforeRead: undefined as (() => Promise<void>) | undefined,
}))

vi.mock('node:fs/promises', async (original) => {
  const real = await original<{ open: (...given: unknown[]) => Promise<FileHandle> }>()
  return {
    ...real,
    open: async (...given: unknown[]) => {
      const handle = await real.open(...given)
      disk.open += 1
      disk.most = Math.max(disk.most, disk.open)
      const read = handle.read.bind(handle) as (...given: unknown[]) => unknown
      const close = handle.close.bind(handle)
      return Object.assign(handle, {
        read: async (into: unknown, to: unknown, bytes: number, at: number) => {
          const first = disk.beforeRead
          disk.beforeRead = undefined
          await first?.()
          disk.reads.push({ at, bytes })
          return read(into, to, bytes, at)
        },
        close: () => {
          disk.open -= 1
          return close()
        },
      })
    },
  }
})

let base: string
let folder: string
const at = (path: string) => join(folder, path)
const put = (path: string, content: Uint8Array | string) => writeFile(at(path), content)

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'live-mix-stretch-'))
  folder = join(base, 'Samples')
  await mkdir(folder)
  Object.assign(disk, { reads: [], open: 0, most: 0, beforeRead: undefined })
})

afterEach(async () => {
  await rm(base, { recursive: true })
})

const reader = (decoder: Decoder | null = null, workers: Workers = inline) =>
  new Reader(workers, () => decoder)

/** What was made of a file that was read, or an error that says why it was not. */
function taken<Made>(answer: Taken<Made> | Passed): Made {
  if ('passed' in answer) throw new Error(`${answer.passed}: ${answer.said ?? 'no word of why'}`)
  return answer.made
}

const wav = (samples: Float32Array, sampleRate = RATE): Uint8Array =>
  new Uint8Array(encodeWav({ channels: [samples], sampleRate }, { bitDepth: 32 }))

/** Six notes one after another, each of 4,410 frames and at its own pitch. */
const NOTES = [48, 52, 55, 60, 64, 67].map((note) => tone(0.1, hertz(note)))
const LENGTH = 4410
const stretchAt = (index: number) => ({ from: index * LENGTH, to: (index + 1) * LENGTH })
function oneAfterAnother(): Float32Array {
  const all = new Float32Array(NOTES.length * LENGTH)
  NOTES.forEach((note, i) => all.set(note, i * LENGTH))
  return all
}

describe('a stretch of samples that lie open', () => {
  it('is those frames and no others, for every note of a file', async () => {
    await put('notes.wav', wav(oneAfterAnother()))
    const { size, mtimeMs } = await stat(at('notes.wav'))
    for (const [i, note] of NOTES.entries()) {
      const stretch = stretchAt(i)
      const opened = await reader().open(folder, 'notes.wav', { stretch })
      expect(opened).toMatchObject({
        file: { path: 'notes.wav', size, changedMs: mtimeMs },
        made: { id: soundId([note], RATE), audio: { channels: [note], sampleRate: RATE } },
      })
      const heard = taken(await reader().hear(folder, 'notes.wav', { stretch }))
      expect(heard.id).toBe(soundId([note], RATE))
      expect(heard.heard.seconds).toBeCloseTo(0.1, 9)
      expect(heard.heard.pitch?.value).toBeCloseTo([48, 52, 55, 60, 64, 67][i], 1)
    }
  })

  it('is read by itself, from a file that is too long and too large to be a sound', async () => {
    // 700 MB of two channels of 16 bits at 44.1 kHz are 66 minutes. It takes up no room on the disk.
    const size = 700 * 2 ** 20
    const head = wavHead(size, RATE, 2, 2)
    const samples = Int16Array.from({ length: 2 * 4410 }, (_, i) => (i * 37) % 20_000)
    const from = 100_000_000
    const handle = await open(at('kit.wav'), 'w')
    await handle.write(head, 0, head.length, 0)
    await handle.write(new Uint8Array(samples.buffer), 0, samples.byteLength, 44 + 4 * from)
    await handle.truncate(44 + size)
    await handle.close()
    disk.reads.length = 0

    expect(await reader().hear(folder, 'kit.wav')).toMatchObject({ passed: 'large' })
    const stretch = { from, to: from + 4410 }
    const { audio } = taken(await reader().open(folder, 'kit.wav', { stretch }))
    expect(audio.channels.map(({ length }) => length)).toEqual([4410, 4410])
    expect(audio.channels[0][7]).toBe(samples[14] / 32768)
    expect(audio.channels[1][4409]).toBe(samples[8819] / 32768)
    // The start of the file, and 4,410 frames of four bytes where they lie.
    expect(disk.reads).toEqual([
      { at: 0, bytes: 65_536 },
      { at: 44 + 4 * from, bytes: 17_640 },
    ])
  })

  it('is found in each kind of file whose samples lie open', async () => {
    const frames = 3000
    const value = (i: number) => ((i * 91) % 30_000) - 15_000
    const body = big()
    for (let i = 0; i < frames; i += 1) body.u16(value(i) & 0xffff)
    const data = body.done()
    await put('low.caf', cafFile({ data, channels: 1 }))
    const common = big().u16(1).u32(frames).u16(16)
    common.raw([0x40, 0x0e, 0xac, 0x44, 0, 0, 0, 0, 0, 0])
    const sound = joinBytes(big().u32(0).u32(0).done(), data)
    const chunks = big().text('AIFF').chunk('COMM', common.done()).chunk('SSND', sound).done()
    await put('low.aif', big().chunk('FORM', chunks).done())
    for (const path of ['low.caf', 'low.aif']) {
      const stretch = { from: 1000, to: 2500 }
      const { audio } = taken(await reader().open(folder, path, { stretch }))
      expect(audio.sampleRate).toBe(44_100)
      expect(audio.channels[0]).toEqual(
        Float32Array.from({ length: 1500 }, (_, i) => value(1000 + i) / 32768),
      )
    }
  })

  it('is found behind something long at the front of a file, and not behind more than 16 MB', async () => {
    const whole = wav(oneAfterAnother())
    const heardBehind = async (bytes: number) => {
      const junk = little().chunk('JUNK', new Uint8Array(bytes)).done()
      await put('late.wav', joinBytes(whole.subarray(0, 12), junk, whole.subarray(12)))
      return reader().hear(folder, 'late.wav', { stretch: stretchAt(3) })
    }
    expect(taken(await heardBehind(3_000_000)).id).toBe(soundId([NOTES[3]], RATE))
    disk.reads.length = 0
    expect(await heardBehind(17_000_000)).toMatchObject({ passed: 'unreadable' })
    expect(Math.max(...disk.reads.map(({ at, bytes }) => at + bytes))).toBe(2 ** 24)
  })

  it('stops where the file does, and is nothing behind that', async () => {
    await put('notes.wav', wav(oneAfterAnother()))
    const past = { from: 5 * LENGTH, to: 9 * LENGTH }
    expect(taken(await reader().hear(folder, 'notes.wav', { stretch: past })).id).toBe(
      soundId([NOTES[5]], RATE),
    )
    const behind = { from: 6 * LENGTH, to: 7 * LENGTH }
    expect(await reader().hear(folder, 'notes.wav', { stretch: behind })).toMatchObject({
      passed: 'unreadable',
      said: 'The frames from 26,460 to 30,870 are asked for, and this file has 26,460.',
      file: { path: 'notes.wav' },
    })
  })

  it('is refused in a file that breaks off among its samples', async () => {
    const all = wav(oneAfterAnother())
    await put('broken.wav', all.slice(0, all.length / 2))
    const answer = await reader().hear(folder, 'broken.wav', { stretch: stretchAt(0) })
    expect(answer).toMatchObject({ passed: 'unreadable', file: { path: 'broken.wav' } })
    expect(answer).toHaveProperty('said', expect.stringContaining('It was cut off'))
  })

  it('is passed over when it is itself longer than ten minutes, or larger than is read', async () => {
    await put('long.wav', wav(new Float32Array(700_000), 1000))
    const heardTo = (to: number) =>
      reader().hear(folder, 'long.wav', { stretch: { from: 50_000, to } })
    expect(await heardTo(650_000)).toMatchObject({ made: {} })
    expect(await heardTo(650_001)).toMatchObject({ passed: 'long' })

    // Eight bytes a frame, at so high a rate that five minutes of it come to more than 500 MB.
    const [size, rate] = [2 ** 30, 384_000]
    await put('large.wav', wavHead(size, rate, 2, 4))
    await truncate(at('large.wav'), 44 + size)
    const stretch = { from: 0, to: 300 * rate }
    expect(await reader().hear(folder, 'large.wav', { stretch })).toMatchObject({ passed: 'large' })
  })

  it('is refused when the file became shorter meanwhile', async () => {
    const refused = {
      passed: 'unreadable',
      said: 'It could not be read: it became shorter while it was read.',
    }
    const files = reader()
    await put('notes.wav', wav(oneAfterAnother()))
    disk.beforeRead = () => {
      // The first read is of the start, and the second of the stretch.
      disk.beforeRead = () => put('notes.wav', wav(NOTES[0]))
      return Promise.resolve()
    }
    expect(await files.hear(folder, 'notes.wav', { stretch: stretchAt(4) })).toEqual(refused)

    // What is left of it here ends inside its header, so its samples would be looked for in vain.
    await put('notes.wav', wav(oneAfterAnother()))
    disk.beforeRead = () => truncate(at('notes.wav'), 40)
    expect(await files.hear(folder, 'notes.wav', { stretch: stretchAt(4) })).toEqual(refused)
  })

  it('is one of many that are asked for at once, with few files open at a time', async () => {
    await put('notes.wav', wav(oneAfterAnother()))
    const files = reader()
    const asked = Array.from({ length: 800 }, (_, i) =>
      files.open(folder, 'notes.wav', { stretch: { from: 30 * i, to: 30 * i + 100 } }),
    )
    const all = oneAfterAnother()
    for (const [i, answer] of (await Promise.all(asked)).entries()) {
      expect(taken(answer).audio.channels[0]).toEqual(all.slice(30 * i, 30 * i + 100))
    }
    expect(disk.most).toBeGreaterThan(1)
    expect(disk.most).toBeLessThanOrEqual(64)
  })
})

/** A decoder that gives what it is told to, and keeps what it was given. */
function made(wav: Uint8Array, reads: readonly FfmpegFormat[] = ['mp3', 'caf']) {
  const given: number[] = []
  const decoder: Decoder = {
    name: 'ffmpeg',
    reads: new Set(reads),
    decode: async (file) => {
      given.push((await stat(file)).size)
      return wav
    },
  }
  return { decoder, given }
}

/** The first bytes of an MP3 file: a frame of the third layer at 128 kbit/s. */
const MP3 = joinBytes(Uint8Array.of(0xff, 0xfb, 0x90, 0x64), new Uint8Array(400))

describe('a stretch of samples that are packed', () => {
  it('is cut out of all of them, by this package or by what came from another program', async () => {
    const whole = Array.from({ length: 4000 }, (_, i) => ((i * 53) % 9000) - 4500)
    const block = { channels: [whole], codings: [{ kind: 'verbatim' }] }
    const packed = { bits: 16, total: 4000, blocks: [block] }
    await put('notes.flac', flacFile(packed as never))
    const stretch = { from: 1000, to: 2500 }
    const { audio } = taken(await reader().open(folder, 'notes.flac', { stretch }))
    expect(audio.channels[0]).toEqual(
      Float32Array.from(whole.slice(1000, 2500), (sample) => sample / 32768),
    )

    await put('notes.mp3', MP3)
    const { decoder } = made(wav(oneAfterAnother()))
    const second = await reader(decoder).hear(folder, 'notes.mp3', { stretch: stretchAt(1) })
    expect(second).toMatchObject({ made: { id: soundId([NOTES[1]], RATE) }, byOther: true })
  })

  it('needs a file that is small enough to be read whole', async () => {
    await put('huge.mp3', MP3)
    const quiet = { channels: [[0, 0, 0, 0]], codings: [{ kind: 'constant' }] }
    await put('huge.flac', flacFile({ bits: 16, total: 0, blocks: [quiet] } as never))
    for (const path of ['huge.mp3', 'huge.flac']) {
      const handle = await open(at(path), 'r+')
      await handle.truncate(500 * 2 ** 20 + 1)
      await handle.close()
      const { decoder, given } = made(wav(NOTES[0]))
      const stretch = { from: 0, to: 100 }
      expect(await reader(decoder).hear(folder, path, { stretch })).toMatchObject({
        passed: 'large',
      })
      expect(given).toEqual([])
    }
  })
})

/** A loop of 16 beats at 120, 8 seconds in stereo, packed, with what it is filed under. */
const LOOP = {
  data: new Uint8Array(3000),
  kind: 'aac ',
  packetBytes: 0,
  packetFrames: 1024,
  bits: 0,
  table: [352_800, 2112, 1208] as const,
  after: [
    loopTags(
      ['category', 'Drums'],
      ['beat count', '16'],
      ['time signature', '4/4'],
      ['key signature', 'A'],
      ['key type', 'minor'],
    ),
    loopHits(0, 22_050),
  ],
}

describe('a CAF file', () => {
  it('is read here where its samples lie open, whoever else is there', async () => {
    const data = new Uint8Array(400)
    data[2] = 64
    await put('tick.caf', cafFile({ data, channels: 1 }))
    const { decoder, given } = made(wav(NOTES[0]))
    const { audio } = taken(await reader(decoder).open(folder, 'tick.caf'))
    expect([audio.channels[0].length, audio.channels[0][1]]).toEqual([200, 0.5])
    expect(given).toEqual([])
  })

  it('is unpacked elsewhere otherwise, and what it says of itself is not lost on the way', async () => {
    await put('beat.caf', cafFile(LOOP))
    const { size } = await stat(at('beat.caf'))
    expect(await reader().hear(folder, 'beat.caf')).toMatchObject({
      passed: 'ffmpeg',
      file: { path: 'beat.caf', size },
    })
    // One program gives what stands before and behind the sound as well, and another does not.
    const own = tone(8, 110)
    const more = new Float32Array(2112 + 352_800 + 1208).fill(0.25)
    more.set(own, 2112)
    for (const samples of [own, more]) {
      const { decoder, given } = made(wav(samples))
      const heard: HeardFile = taken(await reader(decoder).hear(folder, 'beat.caf'))
      expect(given).toEqual([size])
      expect(heard.id).toBe(soundId([own], RATE))
      expect(heard.header.facts).toMatchObject({
        ...{ beats: 16, meter: [4, 4], key: { root: 9, mode: 'minor' }, oneShot: false },
        markers: [{ frame: 0 }, { frame: 22_050 }],
      })
    }
  })

  it('is not unpacked at all when it says itself that it is longer than ten minutes', async () => {
    const frames = 600 * RATE + 1
    await put('long.caf', cafFile({ ...LOOP, table: [frames, 2112, 0], after: [] }))
    const { decoder, given } = made(wav(NOTES[0]))
    expect(await reader(decoder).hear(folder, 'long.caf')).toMatchObject({
      passed: 'long',
      file: { path: 'long.caf' },
    })
    expect(given).toEqual([])
  })
})

describe('a file that nobody here can open', () => {
  it('is of a kind that the program which is there does not read', async () => {
    await put('loop.ogg', joinBytes(little().text('OggS').done(), new Uint8Array(400)))
    const { decoder, given } = made(wav(NOTES[0]), ['mp3'])
    expect(await reader(decoder).hear(folder, 'loop.ogg')).toMatchObject({ passed: 'ffmpeg' })
    expect(given).toEqual([])
  })

  it('is one that Live packed in a way of its own', async () => {
    // An AIFF-C file says in its COMM chunk, 18 bytes in, how its samples are packed.
    const common = big().u16(2).u32(1000).u16(16)
    common.raw([0x40, 0x0e, 0xac, 0x44, 0, 0, 0, 0, 0, 0]).text('able').raw([0, 0])
    const chunks = big()
      .text('AIFC')
      .chunk('FVER', new Uint8Array(4))
      .chunk('COMM', common.done())
      .chunk('SSND', new Uint8Array(500))
    await put('packed.aif', big().chunk('FORM', chunks.done()).done())
    const passed = { passed: 'live', file: { path: 'packed.aif' } }
    expect(await reader().hear(folder, 'packed.aif')).toMatchObject(passed)
    const stretch = { from: 0, to: 10 }
    expect(await reader().hear(folder, 'packed.aif', { stretch })).toMatchObject(passed)
  })
})

describe('programs that are started', () => {
  it('are no more at a time than there are threads', async () => {
    await put('loop.mp3', MP3)
    let going = 0
    let most = 0
    const decoder: Decoder = {
      ...made(wav(NOTES[0])).decoder,
      decode: async () => {
        going += 1
        most = Math.max(most, going)
        for (let i = 0; i < 20; i += 1) await stat(at('loop.mp3'))
        going -= 1
        return wav(NOTES[0])
      },
    }
    const heard = { id: 'x', header: {}, heard: {} } as unknown as HeardFile | OpenedFile
    const run = (_: string, file: SoundFile) => Promise.resolve(file.bytes && heard)
    const files = reader(decoder, { width: 3, run } as unknown as Workers)
    await Promise.all(Array.from({ length: 40 }, () => files.hear(folder, 'loop.mp3')))
    expect(most).toBe(3)
  })

  it('are looked for again until it is ffmpeg, which reads every kind', async () => {
    const { decoder } = made(wav(NOTES[0]))
    const own: Decoder = { ...decoder, name: 'afconvert', reads: new Set(['mp3']) }
    let there: Decoder | null = null
    let looked = 0
    const files = new Reader(inline, () => {
      looked += 1
      return there
    })
    expect(files.decoder).toBeNull()
    there = own
    expect(files.decoder).toBe(own)
    const best = ffmpegAt(join(base, 'ffmpeg'))
    there = best
    expect([files.decoder, files.decoder, looked]).toEqual([best, best, 3])
  })
})

describe('the file of an instrument', () => {
  const TEXT = '<?xml version="1.0"?><Made Name="Håndværk"/>'

  it('is handed over as its reader wants it', async () => {
    await put('keys.sfz', TEXT)
    await put('keys.adg', gzipSync(TEXT))
    await put('keys.exs', Uint8Array.of(1, 2, 250))
    const files = reader()
    const { size, mtimeMs } = await stat(at('keys.adg'))
    expect(await files.instrument(folder, 'keys.sfz', 'text')).toMatchObject({ made: TEXT })
    expect(await files.instrument(folder, 'keys.adg', 'packed text')).toMatchObject({
      file: { path: 'keys.adg', size, changedMs: mtimeMs },
      made: TEXT,
    })
    // One that is not packed at all is whatever its reader makes of it.
    expect(await files.instrument(folder, 'keys.sfz', 'packed text')).toMatchObject({ made: TEXT })
    expect(taken(await files.instrument(folder, 'keys.exs', 'bytes'))).toEqual(
      Uint8Array.of(1, 2, 250),
    )
  })

  it('is passed over when it is larger than such a file is, packed or not', async () => {
    const files = reader()
    for (const kind of ['text', 'packed text', 'bytes'] as const) {
      await put('large', new Uint8Array(5 * 2 ** 20 + 1))
      expect(await files.instrument(folder, 'large', kind)).toMatchObject({
        passed: 'large',
        file: { path: 'large' },
      })
    }
    // 65 MB of spaces are 64 KB once they are packed.
    await put('bomb.adg', gzipSync(new Uint8Array(65 * 2 ** 20).fill(32)))
    expect(await files.instrument(folder, 'bomb.adg', 'packed text')).toMatchObject({
      passed: 'unreadable',
      said: 'This file comes to more than 64 MB when it is unpacked, and no instrument is so large.',
      file: { path: 'bomb.adg' },
    })
  })

  it('is passed over when it cannot be unpacked', async () => {
    const whole = gzipSync(TEXT.repeat(50))
    await put('half.adg', whole.subarray(0, whole.length - 20))
    await put(
      'bad.adg',
      whole.map((byte, i) => (i === 14 ? byte ^ 255 : byte)),
    )
    for (const path of ['half.adg', 'bad.adg']) {
      expect(await reader().instrument(folder, path, 'packed text')).toMatchObject({
        passed: 'unreadable',
        said: 'This file is packed, and it was cut off or damaged, so it cannot be unpacked. Copy it or save it again.',
        file: { path },
      })
    }
  })
})
