// One file of a person's, from the disk to whoever hears it: that it is read
// only where it lies inside the folder at that moment, what is passed over and
// why, what is worth remembering of that, and how much is held at a time.

import { createReadStream, type Dirent } from 'node:fs'
import {
  type FileHandle,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  truncate,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { finished } from 'node:stream/promises'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { inline, type Workers } from '../../headless/jobs'
import { soundId } from '../../library/entry'
import { joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { flacFile } from '../../library/__tests__/fixtures/flac-writer'
import { hertz, RATE, tone } from '../../library/__tests__/fixtures/made-audio'
import { ffmpegAt } from '../library/ffmpeg'
import { Reader } from '../library/read-file'

// Much else can be going on at the machine. A wait ends as soon as what it is for has come.
vi.setConfig({ testTimeout: 30_000 })
const until = (holds: () => unknown) => vi.waitFor(holds, { timeout: 20_000, interval: 5 })

/** Every path the disk was asked about. */
const asked = vi.hoisted((): string[] => [])
const disk = vi.hoisted(
  (): {
    /** Which files were opened, by the numbers that the disk has for them. */
    opened: number[]
    /** What a test does in the moment before the disk is asked, and what the disk refuses to open. */
    meanwhile?: () => Promise<void>
    refuses?: (path: string) => boolean
    /** Told how much is asked for, each time that an open file is read from. */
    reads?: (bytes: number) => void
  } => ({ opened: [] }),
)

vi.mock('node:fs/promises', async (original) => {
  const real = await original<Record<string, unknown>>()
  const watched = Object.entries(real).map(([name, value]) => {
    if (typeof value !== 'function') return [name, value] as const
    const call = value as (...given: unknown[]) => unknown
    return [
      name,
      async (path: unknown, ...more: unknown[]) => {
        asked.push(String(path))
        await disk.meanwhile?.()
        if (name === 'open' && disk.refuses?.(String(path))) {
          throw Object.assign(new Error('EACCES: permission denied'), {
            code: 'EACCES',
            syscall: 'open',
          })
        }
        const given = await call(path, ...more)
        if (name !== 'open') return given
        const handle = given as FileHandle
        disk.opened.push((await handle.stat()).ino)
        const read = handle.read.bind(handle) as (...given: unknown[]) => unknown
        return Object.assign(handle, {
          read: (into: unknown, at: unknown, bytes: number, from: unknown) => {
            disk.reads?.(bytes)
            return read(into, at, bytes, from)
          },
        })
      },
    ] as const
  })
  return Object.fromEntries(watched)
})

let base: string
/** The folder that was named, and one beside it that was not. */
let folder: string
let other: string

beforeEach(async () => {
  base = await realpath(await mkdtemp(join(tmpdir(), 'live-mix-file-')))
  folder = join(base, 'Samples')
  other = join(base, 'Other')
  await mkdir(folder)
  await mkdir(other)
})

afterEach(async () => {
  vi.unstubAllEnvs()
  delete disk.meanwhile
  delete disk.refuses
  delete disk.reads
  await rm(base, { recursive: true })
})

const at = (path: string) => join(folder, path)

/** Writes a file under the folder. */
async function put(path: string, content: Uint8Array | string): Promise<void> {
  await mkdir(dirname(at(path)), { recursive: true })
  await writeFile(at(path), content)
}

const wav = (samples: Float32Array, sampleRate = RATE): Uint8Array =>
  new Uint8Array(encodeWav({ channels: [samples], sampleRate }, { bitDepth: 32 }))

const A = tone(0.1, hertz(57))
const E = tone(0.1, hertz(64))

const reader = (ffmpeg: string | null = null, workers: Workers = inline) =>
  new Reader(workers, () => (ffmpeg === null ? null : ffmpegAt(ffmpeg)))

/** A program in the place of ffmpeg, which is told where the file is by the word after `-i`. */
async function standIn(script: string): Promise<string> {
  const path = join(base, 'ffmpeg')
  await writeFile(path, `#!/bin/sh\n${script}\n`, { mode: 0o755 })
  return path
}

/** The first bytes of an MP3 file: a frame of the third layer at 128 kbit/s. */
const MP3 = joinBytes(Uint8Array.of(0xff, 0xfb, 0x90, 0x64), new Uint8Array(400))

/** What this process holds open under the folders of the test. */
async function stillOpen(): Promise<string[]> {
  const held = await readdir('/proc/self/fd')
  const paths = await Promise.all(held.map((fd) => readlink(`/proc/self/fd/${fd}`).catch(() => '')))
  return paths.filter((path) => path.startsWith(base))
}

describe('a file that is read', () => {
  it('is heard as it is, and comes with its size and its time', async () => {
    await put('Keys/A3.wav', wav(A))
    const { size, mtimeMs } = await stat(at('Keys/A3.wav'))
    const file = { path: 'Keys/A3.wav', size, changedMs: mtimeMs }
    const heard = await reader().hear(folder, 'Keys/A3.wav')
    expect(heard).toMatchObject({ file, made: { id: soundId([A], RATE) } })
    const opened = await reader().open(folder, 'Keys/A3.wav')
    const audio = { channels: [A], sampleRate: RATE }
    expect(opened).toMatchObject({ file, made: { id: soundId([A], RATE), audio } })
  })

  it('is read whole where its header lies behind something long', async () => {
    const whole = wav(A)
    const junk = little().chunk('JUNK', new Uint8Array(100_000)).done()
    await put('late.wav', joinBytes(whole.subarray(0, 12), junk, whole.subarray(12)))
    expect(await reader().hear(folder, 'late.wav')).toMatchObject({
      made: { id: soundId([A], RATE) },
    })
  })

  it('is found by the path an instrument has for it, from the folder of that', async () => {
    await put('Keys/Samples/A3.wav', wav(A))
    expect(await reader().hear(folder, 'samples\\a3.WAV', { from: 'Keys' })).toMatchObject({
      file: { path: 'Keys/Samples/A3.wav' },
    })
    await put('Keys/More.sfz', '<region> sample=A3.wav')
    expect(await reader().text(folder, 'More.sfz', { from: 'Keys' })).toMatchObject({
      file: { path: 'Keys/More.sfz' },
      made: '<region> sample=A3.wav',
    })
  })

  it.runIf(process.platform === 'linux')('is closed again, whatever comes of it', async () => {
    await put('good.wav', wav(A))
    await put('bad.wav', 'no sound at all')
    await put('text.sfz', '<region>')
    await reader().hear(folder, 'good.wav')
    await reader().hear(folder, 'bad.wav')
    await reader().text(folder, 'text.sfz')
    const lost = { width: 1, run: () => Promise.reject(new Error('lost')) } as unknown as Workers
    await reader(null, lost).hear(folder, 'good.wav')
    expect(await stillOpen()).toEqual([])
  })
})

describe('a file that a link has taken the place of', () => {
  /**
   * Reads once for each moment in which a link can take the place of `path`. It
   * stays there, or it is gone again before the disk is asked the next time.
   */
  async function atEachMoment(
    path: string,
    stays: boolean,
    read: () => Promise<unknown>,
  ): Promise<unknown[]> {
    asked.length = 0
    await read()
    const { length } = asked
    expect(length).toBeGreaterThan(4)
    const answers: unknown[] = []
    for (let moment = 0; moment < length; moment += 1) {
      asked.length = 0
      let isThere = false
      const takeAway = async () => {
        delete disk.meanwhile
        isThere = false
        await rm(at(path))
        await rename(join(base, 'away'), at(path))
      }
      disk.meanwhile = async () => {
        if (asked.length <= moment) return
        delete disk.meanwhile
        isThere = true
        await rename(at(path), join(base, 'away'))
        await symlink(join(other, path), at(path))
        if (!stays) disk.meanwhile = takeAway
      }
      answers.push(await read())
      if (isThere) await takeAway()
    }
    return answers
  }

  it.each([true, false])(
    'gives nothing of what lies outside, at whatever moment that was, and whether it stays: %s',
    async (stays) => {
      await put('Keys/A3.wav', wav(A))
      await mkdir(join(other, 'Keys'))
      await writeFile(join(other, 'Keys/A3.wav'), wav(E))
      const { ino } = await stat(join(other, 'Keys/A3.wav'))
      for (const path of ['Keys/A3.wav', 'Keys']) {
        disk.opened.length = 0
        const answers = await atEachMoment(path, stays, () => reader().hear(folder, 'Keys/A3.wav'))
        // Behind a folder that was changed in that very moment it is opened, and closed again unread.
        if (path !== 'Keys') expect(disk.opened).not.toContain(ino)
        const inside = { made: { id: soundId([A], RATE) } }
        const passed = { passed: expect.stringMatching(/^(gone|outside)$/) }
        for (const answer of answers) {
          expect(answer).toMatchObject('made' in (answer as object) ? inside : passed)
        }
      }
    },
  )
})

describe('a file that is passed over', () => {
  it('is no sound, or a broken one, and will be the same the next time', async () => {
    await put('text.wav', 'no sound at all')
    await put('empty.wav', '')
    await put('half.wav', wav(A).subarray(0, 9000))
    const { size, mtimeMs } = await stat(at('half.wav'))
    expect(await reader().hear(folder, 'text.wav')).toMatchObject({
      passed: 'unreadable',
      said: 'This file is not a WAV, AIFF, FLAC or CAF file, whatever its name says.',
      file: { path: 'text.wav' },
    })
    expect(await reader().hear(folder, 'empty.wav')).toMatchObject({
      passed: 'unreadable',
      said: 'This file has nothing in it.',
      file: { path: 'empty.wav', size: 0 },
    })
    expect(await reader().hear(folder, 'half.wav')).toMatchObject({
      passed: 'unreadable',
      said: expect.stringContaining('cut off'),
      file: { path: 'half.wav', size, changedMs: mtimeMs },
    })
  })

  it('was cut short after it was opened, and nobody waits for the rest', async () => {
    await put('short.wav', wav(A))
    const before = disk.opened.length
    disk.meanwhile = async () => {
      if (disk.opened.length === before) return
      delete disk.meanwhile
      await truncate(at('short.wav'), 1000)
    }
    expect(await reader().hear(folder, 'short.wav')).toEqual({
      passed: 'unreadable',
      said: 'It could not be read: it became shorter while it was read.',
    })
  })

  it('may not be opened, which can be another the next time', async () => {
    await put('closed.wav', wav(A))
    disk.refuses = (path) => path === at('closed.wav')
    expect(await reader().hear(folder, 'closed.wav')).toEqual({
      passed: 'unreadable',
      said: 'It could not be read: the system says EACCES.',
    })
  })

  it('is one that the workers failed at, which says nothing of the file', async () => {
    await put('good.wav', wav(A))
    const run = () => Promise.reject(new Error('a thread ended in the middle of its work'))
    const passed = await reader(null, { width: 1, run } as unknown as Workers).hear(
      folder,
      'good.wav',
    )
    expect(passed).toEqual({
      passed: 'unreadable',
      said: expect.stringContaining('a thread ended in the middle of its work'),
    })
  })

  it('is longer than ten minutes, also when it does not say so', async () => {
    const seconds = (count: number) => new Float32Array(count * 1000)
    await put('ten.wav', wav(seconds(600), 1000))
    await put('over.wav', wav(seconds(601), 1000))
    expect(await reader().hear(folder, 'ten.wav')).toMatchObject({ made: {} })
    const over = { passed: 'long', file: { path: 'over.wav' } }
    let read = 0
    disk.reads = (bytes) => (read += bytes)
    expect(await reader().hear(folder, 'over.wav')).toMatchObject(over)
    // It says so at its beginning, and the rest of its 2.4 MB is left alone.
    expect(read).toBeLessThan(100_000)
    const quiet = { channels: [new Array<number>(4000).fill(0)], codings: [{ kind: 'constant' }] }
    const blocks = new Array<typeof quiet>(151).fill(quiet)
    await put('unsaid.flac', flacFile({ bits: 16, rate: 1000, total: 0, blocks } as never))
    expect(await reader().hear(folder, 'unsaid.flac')).toMatchObject({
      passed: 'long',
      file: { path: 'unsaid.flac' },
    })
  })

  it('is larger than is read', async () => {
    await put('huge.wav', wav(A))
    await truncate(at('huge.wav'), 500 * 2 ** 20 + 1)
    expect(await reader().hear(folder, 'huge.wav')).toMatchObject({
      passed: 'large',
      file: { path: 'huge.wav', size: 500 * 2 ** 20 + 1 },
    })
    await put('huge.sfz', '<region>')
    await truncate(at('huge.sfz'), 5 * 2 ** 20 + 1)
    expect(await reader().text(folder, 'huge.sfz')).toMatchObject({ passed: 'large' })
  })

  it('is gone, or leads outside, and nothing outside is asked about', async () => {
    await symlink(join(other, 'secret.wav'), at('link.wav'))
    await writeFile(join(other, 'secret.wav'), wav(E))
    asked.length = 0
    expect(await reader().hear(folder, 'gone.wav')).toEqual({ passed: 'gone' })
    expect(await reader().hear(folder, 'link.wav')).toEqual({ passed: 'outside' })
    expect(await reader().text(folder, '../Other/secret.wav')).toEqual({ passed: 'outside' })
    expect(asked.filter((path) => path.startsWith(other))).toEqual([])
  })

  it('is called off, and then it is nothing at all', async () => {
    await put('good.wav', wav(A))
    const stop = new AbortController()
    stop.abort(new Error('No more.'))
    const { signal } = stop
    await expect(reader().hear(folder, 'good.wav', { signal })).rejects.toThrow('No more.')
  })

  it('is called off in the middle, and then it is not read to its end', async () => {
    await put('long.wav', encodeHeader(100 * 2 ** 20, 96_000, 2, 3))
    await truncate(at('long.wav'), 44 + 100 * 2 ** 20)
    const stop = new AbortController()
    let read = 0
    disk.reads = (bytes) => {
      read += bytes
      if (read > 2 ** 20) stop.abort(new Error('No more.'))
    }
    const { signal } = stop
    await expect(reader().hear(folder, 'long.wav', { signal })).rejects.toThrow('No more.')
    expect(read).toBeLessThan(50 * 2 ** 20)
  })
})

describe('a file that only ffmpeg reads', () => {
  it('is passed over where there is none', async () => {
    await put('loop.mp3', MP3)
    expect(await reader().hear(folder, 'loop.mp3')).toMatchObject({
      passed: 'ffmpeg',
      file: { path: 'loop.mp3', size: MP3.length },
    })
  })

  it('is heard as what ffmpeg makes of it, whatever its name says', async () => {
    await writeFile(join(base, 'made.wav'), wav(A))
    const ffmpeg = await standIn(`cat '${join(base, 'made.wav')}'`)
    await put('loop.wav', MP3)
    const found = await reader(ffmpeg).hear(folder, 'loop.wav')
    expect(found).toMatchObject({ file: { path: 'loop.wav' }, made: { id: soundId([A], RATE) } })
  })

  it('is handed to it as a copy, since ffmpeg would follow a link', async () => {
    // It is told by "-i" where the file is. What is there is kept for the test to see.
    const ffmpeg = await standIn(
      [
        'while [ "$1" != "-i" ]; do shift; done',
        `echo "$2" > '${join(base, 'where')}'`,
        `cat "\${2#file:}" > '${join(base, 'copy')}'`,
        `cat '${join(base, 'made.wav')}'`,
      ].join('\n'),
    )
    await writeFile(join(base, 'made.wav'), wav(A))
    await put('loop.mp3', MP3)
    const before = (await readdir(folder, { withFileTypes: true })).map(({ name }: Dirent) => name)
    expect(await reader(ffmpeg).hear(folder, 'loop.mp3')).toMatchObject({ made: {} })
    expect(new Uint8Array(await readFile(join(base, 'copy')))).toEqual(MP3)
    const where = (await readFile(join(base, 'where'), 'utf8')).trim().replace('file:', '')
    expect(where.startsWith(folder)).toBe(false)
    await expect(stat(dirname(where))).rejects.toThrow('ENOENT')
    expect(await readdir(folder)).toEqual(before)
  })

  it('is remembered as broken, but not when ffmpeg itself is', async () => {
    await put('loop.mp3', MP3)
    const broken = await standIn("echo 'Header missing' >&2; exit 1")
    expect(await reader(broken).hear(folder, 'loop.mp3')).toMatchObject({
      passed: 'unreadable',
      said: 'This MP3 file could not be read. ffmpeg says: Header missing.',
      file: { path: 'loop.mp3' },
    })
    expect(await reader(join(base, 'none')).hear(folder, 'loop.mp3')).toEqual({
      passed: 'unreadable',
      said: expect.stringMatching(/^ffmpeg could not be started/),
    })
    // Whoever does what this says has the file read the next time.
    expect(await reader('ffmpeg').hear(folder, 'loop.mp3')).toEqual({
      passed: 'unreadable',
      said: expect.stringContaining('Give the whole path of ffmpeg.'),
    })
  })

  it.each([
    ['was ended from outside', 'kill -9 $$', 'nothing of why'],
    [
      'lacks a library that it needs',
      'echo "$0: error while loading shared libraries: libmade.so.1: cannot open shared object file: No such file or directory" >&2; exit 127',
      'nothing of why',
    ],
    [
      'lacks one on a Mac',
      "echo 'dyld[411]: Library not loaded: /opt/made/lib/libmade.1.dylib' >&2; kill -6 $$",
      'Library not loaded',
    ],
    [
      'has another folder for what is temporary than this program',
      "echo '[in#0 @ 0x558e] Error opening input: No such file or directory' >&2; exit 254",
      'No such file or directory',
    ],
    [
      'may not read in that folder',
      "echo '[in#0 @ 0x558e] Error opening input: Permission denied' >&2; exit 243",
      'Permission denied',
    ],
    [
      'cannot open any more files',
      "echo '[out#0/wav @ 0x558e] Error opening output pipe:1: Too many open files' >&2; exit 232",
      'Too many open files',
    ],
  ])('is not remembered as broken when ffmpeg %s', async (_, script, said) => {
    await put('loop.mp3', MP3)
    expect(await reader(await standIn(script)).hear(folder, 'loop.mp3')).toEqual({
      passed: 'unreadable',
      said: expect.stringContaining(said),
    })
  })

  it('is neither gone nor broken when the copy of it cannot be made, or be opened', async () => {
    await writeFile(join(base, 'made.wav'), wav(A))
    const ffmpeg = await standIn(`cat '${join(base, 'made.wav')}'`)
    await put('loop.mp3', MP3)
    const nowhere = join(base, 'nowhere')
    vi.stubEnv('TMPDIR', nowhere)
    expect(await reader(ffmpeg).hear(folder, 'loop.mp3')).toEqual({
      passed: 'unreadable',
      said: `ffmpeg gets a copy of it, and none could be made in "${nowhere}": the system says ENOENT. Look at whether that folder is there, and has room.`,
    })
    await mkdir(nowhere)
    disk.refuses = (path) => path.startsWith(nowhere)
    expect(await reader(ffmpeg).hear(folder, 'loop.mp3')).toEqual({
      passed: 'unreadable',
      said: 'This file could not be opened: the system says EACCES.',
    })
    expect(await readdir(nowhere)).toEqual([])
    delete disk.refuses
    expect(await reader(ffmpeg).hear(folder, 'loop.mp3')).toMatchObject({ made: {} })
  })

  it('can be longer than ten minutes too', async () => {
    await writeFile(join(base, 'made.wav'), wav(new Float32Array(601_000), 1000))
    const ffmpeg = await standIn(`cat '${join(base, 'made.wav')}'`)
    await put('talk.mp3', MP3)
    expect(await reader(ffmpeg).hear(folder, 'talk.mp3')).toMatchObject({
      passed: 'long',
      file: { path: 'talk.mp3' },
    })
  })
})

describe('how much is held at a time', () => {
  /** Takes longer than whoever began to read the file at the same time as another still needs. */
  async function readAgain(path: string): Promise<void> {
    for (let i = 0; i < 2; i += 1) {
      await finished(createReadStream(at(path), { highWaterMark: 16 * 2 ** 20 }).resume())
    }
    // A small one is read in no time, and its reader asks the disk for more than that.
    for (let i = 0; i < 40; i += 1) await stat(at(path))
  }

  /**
   * Has a file read so many times at once, and answers how many of them the
   * workers had in hand together. They let go only when whoever could still
   * come would have.
   */
  async function atOnce(times: number, path: string): Promise<number> {
    const inHand: (() => void)[] = []
    const run = () =>
      new Promise((done) => {
        inHand.push(() => done({ unread: 'broken', said: 'Nobody listened.' }))
      })
    const files = reader(null, { width: 100, run } as unknown as Workers)
    let left = times
    const all = Array.from({ length: times }, async () => {
      await files.hear(folder, path)
      left -= 1
    })
    let most = 0
    while (left > 0) {
      await until(() => expect(inHand.length).toBeGreaterThan(0))
      await readAgain(path)
      most = Math.max(most, inHand.length)
      const before = left
      const going = inHand.splice(0)
      for (const done of going) done()
      await until(() => expect(left).toBe(before - going.length))
    }
    await Promise.all(all)
    return most
  }

  it('is no more than 256 MB of files', async () => {
    // 90 MB of silence, which takes up no room on the disk: two of them, and no third.
    await put('long.wav', encodeHeader(90 * 2 ** 20, 96_000, 2, 3))
    await truncate(at('long.wav'), 44 + 90 * 2 ** 20)
    expect(await atOnce(4, 'long.wav')).toBe(2)
  })

  it('is no more than 1 GB of samples, and what does not say its length counts as the most', async () => {
    const block = {
      channels: [0, 1].map(() => new Array<number>(4000).fill(0)),
      codings: [{ kind: 'constant' }, { kind: 'constant' }],
    }
    const flac = (total: number) => flacFile({ bits: 16, total, blocks: [block] } as never)
    // Ten minutes in stereo at 44.1 kHz are 212 MB, four bytes to the sample.
    await put('unsaid.flac', flac(0))
    expect(await atOnce(12, 'unsaid.flac')).toBe(4)
    await put('said.flac', flac(4000))
    expect(await atOnce(12, 'said.flac')).toBe(12)
  })

  it('is one file alone when that is larger', async () => {
    await put('long.wav', encodeHeader(300 * 2 ** 20, 96_000, 4, 3))
    await truncate(at('long.wav'), 44 + 300 * 2 ** 20)
    expect(await atOnce(2, 'long.wav')).toBe(1)
  })
})

/** The 44 bytes in front of the samples of a WAV file. */
function encodeHeader(bytes: number, rate: number, channels: number, width: number): Uint8Array {
  return little()
    .text('RIFF')
    .u32(36 + bytes)
    .text('WAVEfmt ')
    .u32(16)
    .u16(1)
    .u16(channels)
    .u32(rate)
    .u32(rate * channels * width)
    .u16(channels * width)
    .u16(8 * width)
    .text('data')
    .u32(bytes)
    .done()
}
