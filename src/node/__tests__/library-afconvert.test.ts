// The program that every Mac has for turning one kind of sound file into another,
// in the place of ffmpeg: what it is told, what is made of what it writes, how
// it is ended, and that nothing is left of it. There is none of it here, so a
// small script stands in for it, which takes the words that it takes and no
// others. The real one has never been started by these tests.

import { getEventListeners } from 'node:events'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { afconvertAt, findAfconvert } from '../library/afconvert'
import { decodeBytes, findDecoder } from '../library/decoder'

// Much else can be going on at the machine.
vi.setConfig({ testTimeout: 30_000 })

/** Where ffmpeg is for whoever looks for it. */
const computer = vi.hoisted((): { ffmpeg: string | null } => ({ ffmpeg: null }))

vi.mock('../library/ffmpeg', async (original) => ({
  ...(await original<object>()),
  findFfmpeg: () => computer.ffmpeg,
}))

/** How many blocks of 4096 bytes are free on the disk, where a test says so. */
const disk = vi.hoisted((): { free?: number } => ({}))

vi.mock('node:fs/promises', async (original) => {
  const real = await original<{ statfs: (path: string) => Promise<object> }>()
  const statfs = async (path: string) => ({
    ...(await real.statfs(path)),
    ...(disk.free !== undefined && { bavail: disk.free, bsize: 4096 }),
  })
  return { ...real, statfs }
})

let base: string
/** The folder for what is temporary, so that a test sees what is left in it. */
let temporary: string
const at = (name: string) => join(base, name)

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'live-mix-afconvert-'))
  temporary = at('temporary')
  await mkdir(temporary)
  vi.stubEnv('TMPDIR', temporary)
})

afterEach(async () => {
  computer.ffmpeg = null
  delete disk.free
  vi.useRealTimers()
  vi.unstubAllEnvs()
  await rm(base, { recursive: true })
})

const RATE = 44_100
/** A tone of 440 Hz as a WAV file of floats. */
function wav(seconds: number): Uint8Array {
  const turn = (2 * Math.PI * 440) / RATE
  const tone = Float32Array.from({ length: seconds * RATE }, (_, i) => Math.sin(i * turn) / 2)
  return new Uint8Array(encodeWav({ channels: [tone], sampleRate: RATE }, { bitDepth: 32 }))
}

const bytesOf = (...parts: (string | number[])[]) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((sign) => sign.charCodeAt(0)) : part,
    ),
  )
const CAF = bytesOf('caff', [0, 1, 0, 0], 'desc')
const MP3 = bytesOf([0xff, 0xfb, 0x90, 0x64])

/**
 * A script in the place of the Mac's program. It takes the six words that this
 * takes for a WAV file of floats at the rate of the sound, and refuses others as
 * that does. `told` has what it was told, one to a line, and `came` the file it got.
 */
async function standIn(then = `cat '${at('made.wav')}' > "$6"`): Promise<string> {
  const script = [
    '#!/bin/sh',
    `for each in "$@"; do printf '%s\\n' "$each"; done > '${at('told')}'`,
    'if [ "$#" != 6 ] || [ "$1 $2 $3 $4" != "-f WAVE -d LEF32" ]; then',
    "  echo 'Error: these are not the words it takes' >&2; exit 1",
    'fi',
    `cat "$5" > '${at('came')}'`,
    then,
  ]
  await writeFile(at('afconvert'), `${script.join('\n')}\n`, { mode: 0o755 })
  await writeFile(at('made.wav'), wav(0.1))
  return at('afconvert')
}
const told = async () => (await readFile(at('told'), 'utf8')).split('\n').slice(0, -1)

/** What is said when a file is refused. */
const refused = (work: Promise<unknown>): Promise<string> =>
  work.then(
    () => 'It was read.',
    (error: unknown) => (error as Error).message,
  )

describe('how it is started', () => {
  it('gets a copy that is called what it is, and writes nowhere else than beside that', async () => {
    await mkdir(at('Samples'))
    // To a shell this name would be two commands, and it says nothing of what the file is.
    const name = at('Samples/$(touch owned); loop.part')
    await writeFile(name, CAF)
    const decoder = afconvertAt(await standIn())
    expect(await decoder.decode(name, { maxSeconds: 600 })).toEqual(wav(0.1))

    const [from, to] = (await told()).slice(4)
    expect(from.endsWith('.caf')).toBe(true)
    expect(dirname(from).startsWith(temporary)).toBe(true)
    expect(dirname(to)).toBe(dirname(from))
    expect(new Uint8Array(await readFile(at('came')))).toEqual(CAF)
    expect(await readdir(temporary)).toEqual([])
    expect(await readdir(at('Samples'))).toEqual(['$(touch owned); loop.part'])
    expect(await readdir(base)).not.toContain('owned')
  })

  it('tells each kind that it reads by its first bytes, and is not asked for another', async () => {
    const decoder = afconvertAt(await standIn())
    const kinds = {
      mp3: MP3,
      aac: bytesOf([0xff, 0xf1, 0x50, 0x80]),
      m4a: bytesOf([0, 0, 0, 32], 'ftypM4A '),
      caf: CAF,
    }
    expect([...decoder.reads].sort()).toEqual(Object.keys(kinds).sort())
    for (const [kind, bytes] of Object.entries(kinds)) {
      await writeFile(at('sound'), bytes)
      await decoder.decode(at('sound'), { maxSeconds: 600 })
      expect((await told())[4].endsWith(`.${kind}`)).toBe(true)
    }
    await rm(at('told'))
    for (const other of [bytesOf('OggS', [0, 2]), bytesOf('ffconcat version 1.0')]) {
      await writeFile(at('sound'), other)
      expect(await refused(decoder.decode(at('sound'), { maxSeconds: 600 }))).toBe(
        'This file is none of the kinds that afconvert reads here: MP3, AAC, M4A and CAF.',
      )
    }
    expect(await readdir(base)).not.toContain('told')
  })
})

describe('what it writes', () => {
  const decoded = async (then: string, maxSeconds = 2) => {
    await writeFile(at('loop.caf'), CAF)
    const said = await refused(
      afconvertAt(await standIn(then)).decode(at('loop.caf'), { maxSeconds }),
    )
    expect(await readdir(temporary)).toEqual([])
    return said
  }

  it('is refused when it is longer than it may be, or has nothing in it', async () => {
    await writeFile(at('long.wav'), wav(3))
    expect(await decoded(`cat '${at('long.wav')}' > "$6"`)).toBe(
      'This sound is longer than 2 seconds, which is the most that is read.',
    )
    await writeFile(at('empty.wav'), wav(0))
    expect(await decoded(`cat '${at('empty.wav')}' > "$6"`)).toBe(
      'This CAF file has no sound in it.',
    )
  })

  it('is refused in its own words when it could not be read, with no path in them', async () => {
    expect(await decoded(`echo "Error: AudioFileOpenURL failed ('typ?')" >&2; exit 1`)).toBe(
      "This CAF file could not be read. afconvert says: Error: AudioFileOpenURL failed ('typ?').",
    )
    expect(await decoded('echo "Error: no room for $6" >&2; exit 1')).toBe(
      'This CAF file could not be read. afconvert says: Error: no room for the file.',
    )
    // What it had written by then can be a part of the sound, and would pass for all of it.
    const part = `cat '${at('made.wav')}' > "$6"; echo 'Error: it ends too soon' >&2; exit 1`
    expect(await decoded(part)).toBe(
      'This CAF file could not be read. afconvert says: Error: it ends too soon.',
    )
    // One that ends well and has written nothing says no more of the file than that.
    for (const then of ['exit 1', 'exit 0']) {
      expect(await decoded(then)).toBe(
        'This CAF file could not be read. afconvert says nothing of why.',
      )
    }
  })

  it('is not what the file is judged by where there may have been no room for it', async () => {
    const says = 'echo "Error: ExtAudioFileWrite failed (-34)" >&2; exit 1'
    const decoder = afconvertAt(await standIn(says))
    const why = 'afconvert says: Error: ExtAudioFileWrite failed (-34).'
    // It can write three seconds of 1,536,000 bytes, which are 1125 blocks.
    disk.free = 1125
    expect(await decodeBytes(decoder, CAF, { maxSeconds: 2 })).toEqual({
      said: `This CAF file could not be read. ${why}`,
      ...{ isTooLong: false, isOfFile: true },
    })
    disk.free = 1124
    expect(await decodeBytes(decoder, CAF, { maxSeconds: 2 })).toEqual({
      said: `It could not be read, and that can be for want of room: "${temporary}" has 4 MB left. ${why} Make room there, then ask again.`,
      ...{ isTooLong: false, isOfFile: false },
    })
  })

  it('is no more than a sound of two channels can be, and it is ended before the disk is full', async () => {
    // Three seconds of two channels, with 192,000 samples of four bytes a second in each.
    expect(await decoded('head -c 4608000 /dev/zero > "$6"')).toBe(
      'This CAF file has no sound in it.',
    )
    expect(await decoded('head -c 4608001 /dev/zero > "$6"')).toBe(
      'This file holds more sound than is read at once.',
    )
    // This one never ends by itself.
    const endless = `echo $$ > '${at('process')}'; exec cat /dev/zero > "$6"`
    expect(await decoded(endless)).toBe('This file holds more sound than is read at once.')
    const id = Number(await readFile(at('process'), 'utf8'))
    expect(() => process.kill(id, 0)).toThrow('ESRCH')
  })
})

describe('how it is ended', () => {
  /** Waits until the stand-in has said which process it is. */
  async function processOf(): Promise<number> {
    for (;;) {
      const said = await readFile(at('process'), 'utf8').catch(() => '')
      if (said.endsWith('\n')) return Number(said)
      await new Promise((go) => setImmediate(go))
    }
  }
  const STUCK = () => `echo $$ > '${at('process')}'\nexec sleep 60`

  it('is when the work is called off, and then it is not started again', async () => {
    await writeFile(at('loop.caf'), CAF)
    const stop = new AbortController()
    const options = { maxSeconds: 2, signal: stop.signal }
    const said = refused(afconvertAt(await standIn(STUCK())).decode(at('loop.caf'), options))
    const id = await processOf()
    stop.abort(new Error('Called off.'))
    expect(await said).toBe('Called off.')
    expect(() => process.kill(id, 0)).toThrow('ESRCH')
    expect(await readdir(temporary)).toEqual([])
    await rm(at('told'))
    expect(await refused(afconvertAt(await standIn()).decode(at('loop.caf'), options))).toBe(
      'Called off.',
    )
    expect(await readdir(base)).not.toContain('told')
  })

  it('is after two minutes', async () => {
    await writeFile(at('loop.caf'), CAF)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const said = refused(
      afconvertAt(await standIn(STUCK())).decode(at('loop.caf'), { maxSeconds: 2 }),
    )
    const id = await processOf()
    vi.advanceTimersByTime(119_999)
    process.kill(id, 0)
    vi.advanceTimersByTime(1)
    expect(await said).toBe('afconvert was ended, since it was not done after 120 seconds.')
    expect(() => process.kill(id, 0)).toThrow('ESRCH')
  })

  it('leaves nothing waiting when it is done', async () => {
    await writeFile(at('loop.caf'), CAF)
    const { signal } = new AbortController()
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    })
    await afconvertAt(await standIn()).decode(at('loop.caf'), { maxSeconds: 600, signal })
    expect(vi.getTimerCount()).toBe(0)
    expect(getEventListeners(signal, 'abort')).toEqual([])
  })
})

describe('finding who unpacks a file', () => {
  it('takes the one that comes with a Mac on a Mac alone, where it can be started', async () => {
    const path = await standIn()
    expect(findAfconvert('darwin', path)).toBe(path)
    expect(findAfconvert('linux', path)).toBeNull()
    expect(findAfconvert('win32', path)).toBeNull()
    expect(findAfconvert('darwin', at('gone'))).toBeNull()
    await writeFile(at('text'), 'no program', { mode: 0o644 })
    expect(findAfconvert('darwin', at('text'))).toBeNull()
  })

  it('takes ffmpeg before it, which reads more', async () => {
    const own = await standIn()
    expect(findDecoder(own)?.name).toBe('afconvert')
    expect(findDecoder(null)).toBeNull()
    computer.ffmpeg = at('ffmpeg')
    expect(findDecoder(own)?.name).toBe('ffmpeg')
    expect(findDecoder(null)?.reads.has('ogg')).toBe(true)
    // The folder of the test has nothing in it that was started meanwhile.
    expect((await stat(temporary)).isDirectory()).toBe(true)
  })
})
