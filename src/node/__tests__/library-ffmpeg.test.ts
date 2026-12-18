// The one program that is started for a sound file: how it is found, what it is
// told, how it is ended, and that a file which is no sound gets it to open
// nothing. A small script stands in for it where that is the point. The last
// part needs ffmpeg itself and is skipped where there is none.

import { getEventListeners } from 'node:events'
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join, relative, type PlatformPath } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { encodeWav } from '../../core/render/encode'
import { joinBytes, little } from '../../library/__tests__/fixtures/byte-writer'
import { decodeSound, sniffSound } from '../../library/decode/index'
import {
  decodeWith,
  encodeWith,
  findFfmpeg,
  mostBytesFor,
  sniffForFfmpeg,
  type WrittenFormat,
} from '../library/ffmpeg'

/** Where it is set, the words of paths are those of Windows, and every file that is asked about is there. */
const windows = vi.hoisted((): { on?: true } => ({}))

vi.mock('node:path', async (original) => {
  const paths = await original<PlatformPath>()
  const get = (_: unknown, name: string): unknown =>
    Reflect.get(windows.on ? paths.win32 : paths, name)
  return new Proxy(paths, { get })
})

vi.mock('node:fs', async (original) => {
  const disk = await original<Record<string, unknown>>()
  const there = { accessSync: () => undefined, statSync: () => ({ isFile: () => true }) }
  const get = (_: unknown, name: string): unknown =>
    Reflect.get(windows.on && name in there ? there : disk, name)
  return new Proxy(disk, { get })
})

let base: string
const at = (name: string) => join(base, name)

/** What in the folder of a test is still open. Linux tells it, and other systems are not asked. */
async function stillOpen(): Promise<string[]> {
  const all = await readdir('/proc/self/fd').catch(() => [])
  const paths = await Promise.all(all.map((at) => readlink(`/proc/self/fd/${at}`).catch(() => '')))
  return paths.filter((path) => path.startsWith(base))
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'live-mix-ffmpeg-'))
})

afterEach(async () => {
  delete windows.on
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  const unclosed = await stillOpen()
  await rm(base, { recursive: true })
  expect(unclosed).toEqual([])
})

const RATE = 44_100
/** A tone of 440 Hz as a WAV file, of floats where it is louder than full scale. */
function wav(seconds = 1, loud = 0.5): Uint8Array {
  const turn = (2 * Math.PI * 440) / RATE
  const tone = Float32Array.from({ length: seconds * RATE }, (_, i) => loud * Math.sin(i * turn))
  const audio = { channels: [tone], sampleRate: RATE }
  return new Uint8Array(encodeWav(audio, { bitDepth: loud > 1 ? 32 : 16 }))
}

const bytesOf = (...parts: (string | number[])[]) =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string' ? [...part].map((sign) => sign.charCodeAt(0)) : part,
    ),
  )

/** The head of an MP3 file: a frame of 128 kbit/s at 44.1 kHz begins with these four bytes. */
const MP3_FRAME = [0xff, 0xfb, 0x90, 0x64]
const ID3 = bytesOf('ID3', [4, 0, 0, 0, 0, 0, 5], '-----')
/** A picture of one dot, as a PNG file that was made by hand. */
const DOT =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgZGIGAAAOAAfXb+R4AAAAAElFTkSuQmCC'

describe('finding ffmpeg', () => {
  const put = async (folder: string, mode: number) => {
    await mkdir(at(folder))
    await writeFile(join(at(folder), 'ffmpeg'), '#!/bin/sh\n', { mode })
    return at(folder)
  }

  it('looks through PATH for a file that can be started, and then where else one may be', async () => {
    const text = await put('text', 0o644)
    const good = await put('good', 0o755)
    const other = await put('other', 0o755)
    await mkdir(join(at('folder'), 'ffmpeg'), { recursive: true })
    const path = [at('nothing'), text, at('folder'), good, other].join(delimiter)
    expect(findFfmpeg({ PATH: path }, [other])).toBe(join(good, 'ffmpeg'))
    expect(findFfmpeg({ PATH: text }, [other])).toBe(join(other, 'ffmpeg'))
    expect(findFfmpeg({ PATH: text }, [])).toBeNull()
    expect(findFfmpeg({}, [])).toBeNull()
  })

  it('passes over folders that are not named in full, which are another one each time', async () => {
    const good = await put('good', 0o755)
    expect(findFfmpeg({ PATH: relative(process.cwd(), good) }, [])).toBeNull()
  })

  it('passes over folders on Windows that name no drive, as those of a Mac are there', () => {
    // At the top of a drive anybody who may use the computer can make them.
    vi.spyOn(process, 'cwd').mockReturnValue('D:\\Work')
    vi.stubGlobal('process', Object.create(process, { platform: { value: 'win32' } }))
    windows.on = true
    expect(findFfmpeg({ PATH: 'bin;D:bin;\\bin' })).toBeNull()
    expect(findFfmpeg({ PATH: '\\bin;C:\\Tools\\' })).toBe('C:\\Tools\\ffmpeg.exe')
  })
})

describe('the kind of a file', () => {
  it.each([
    ['mp3', bytesOf(MP3_FRAME)],
    ['mp3', bytesOf([0xff, 0xfd, 0x90, 0x64])],
    ['mp3', bytesOf('ID3', [4, 0, 0, 0, 0, 0, 5], '-----', MP3_FRAME)],
    // With some room behind the tag, and with one that goes on past what was read of the file.
    ['mp3', bytesOf([...ID3], [0, 0, 0, 0], MP3_FRAME)],
    ['mp3', bytesOf('ID3', [4, 0, 0, 0, 0, 9, 0], '-----')],
    ['aac', bytesOf([0xff, 0xf1, 0x50, 0x80])],
    ['aac', bytesOf('ID3', [4, 0, 0, 0, 0, 0, 5], '-----', [0xff, 0xf9, 0x50, 0x80])],
    ['ogg', bytesOf('OggS', [0, 2])],
    ['m4a', bytesOf([0, 0, 0, 32], 'ftypM4A ')],
    ['caf', bytesOf('caff', [0, 1])],
    [undefined, bytesOf('ffconcat version 1.0\nfile other.mp3\n')],
    [undefined, bytesOf('#EXTM3U\n/etc/hosts\n')],
    [undefined, bytesOf('RIFF', [36, 0, 0, 0], 'WAVEfmt ')],
    // A text in UTF-16, and a picture.
    [undefined, bytesOf([0xff, 0xfe, 0x41, 0x00])],
    [undefined, bytesOf([0xff, 0xd8, 0xff, 0xe0])],
    // What no frame has: such a version, such a rate, so many samples a second.
    [undefined, bytesOf([0xff, 0xeb, 0x90, 0x64])],
    [undefined, bytesOf([0xff, 0xfb, 0xf0, 0x64])],
    [undefined, bytesOf([0xff, 0xfb, 0x9c, 0x64])],
    [undefined, bytesOf([0xff, 0xfb])],
    [undefined, new Uint8Array(0)],
  ])('is %s by its first bytes', (kind, bytes) => {
    expect(sniffForFfmpeg(bytes)).toBe(kind)
  })
})

describe('how it is started', () => {
  /**
   * A script in the place of ffmpeg. `told` then has what it was told, one to a
   * line, and it hands over the file `out.wav`.
   */
  async function standIn(then = `cat '${at('out.wav')}'`): Promise<string> {
    const script = `#!/bin/sh\nfor each in "$@"; do printf '%s\\n' "$each"; done > '${at('told')}'\n`
    await writeFile(at('ffmpeg'), `${script}${then}\n`, { mode: 0o755 })
    await writeFile(at('out.wav'), wav(3))
    return at('ffmpeg')
  }
  const told = async () => (await readFile(at('told'), 'utf8')).split('\n').slice(0, -1)

  it('is told the kind of the file, its whole name, and to open nothing but files', async () => {
    // To a shell this name would be three commands.
    const name = `$(touch owned); -i 'a"b.mp3`
    await writeFile(at(name), bytesOf(MP3_FRAME))
    expect(await decodeWith(await standIn(), at(name), { maxSeconds: 600 })).toEqual(wav(3))
    const words = await told()
    expect(words.slice(words.indexOf('-i'), words.indexOf('-i') + 2)).toEqual([
      '-i',
      `file:${at(name)}`,
    ])
    const before = words.slice(0, words.indexOf('-i')).join(' ')
    expect(before).toBe('-nostdin -v error -protocol_whitelist file,pipe -f mp3')
    expect((await readdir(base)).sort()).toEqual([name, 'ffmpeg', 'out.wav', 'told'].sort())
  })

  it("is started where what it leaves behind lies among nobody's sounds", async () => {
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    const ffmpeg = await standIn(`pwd > '${at('where')}'\ncat '${at('out.wav')}'`)
    await decodeWith(ffmpeg, at('a.mp3'), { maxSeconds: 600 })
    // This program can have been started in a folder of samples, and ffmpeg writes a log where it is when it is told to.
    expect(await readFile(at('where'), 'utf8')).toBe(`${await realpath(tmpdir())}\n`)
  })

  it.each([
    ['aac', bytesOf([0xff, 0xf1, 0x50, 0x80]), 'aac'],
    ['ogg', bytesOf('OggS', [0, 2]), 'ogg'],
    ['m4a', bytesOf([0, 0, 0, 32], 'ftypM4A '), 'mov'],
    ['caf', bytesOf('caff', [0, 1]), 'caf'],
    // Behind a tag of 100,000 bytes, such as one with a picture in it.
    [
      'tagged aac',
      bytesOf('ID3', [4, 0, 0, 0, 6, 13, 32], '-'.repeat(100_000), [0xff, 0xf1, 0x50, 0x80]),
      'aac',
    ],
    ['cut off', bytesOf('ID3', [4, 0, 0, 0, 6, 13, 32], '-----'), 'mp3'],
  ])('has the reader for %s files, whatever the name says', async (_kind, bytes, reader) => {
    await writeFile(at('sound.mp3'), bytes)
    await decodeWith(await standIn(), at('sound.mp3'), { maxSeconds: 600 })
    const words = await told()
    expect(words[words.indexOf('-i') - 1]).toBe(reader)
  })

  it('is not started for a file that is no sound, such as a script of its own', async () => {
    await writeFile(at('list.mp3'), 'ffconcat version 1.0\nfile other.mp3\n')
    await expect(decodeWith(await standIn(), at('list.mp3'), { maxSeconds: 600 })).rejects.toThrow(
      'This file is none of the kinds that ffmpeg reads here: MP3, AAC, OGG, M4A and CAF.',
    )
    expect(await readdir(base)).not.toContain('told')
  })

  it('refuses a sound that is longer than it may be, and one with nothing in it', async () => {
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    const ffmpeg = await standIn()
    await expect(decodeWith(ffmpeg, at('a.mp3'), { maxSeconds: 2 })).rejects.toThrow(
      'This sound is longer than 2 seconds, which is the most that is read.',
    )
    const words = await told()
    // It is ended a little after the most, so that a longer sound is seen to be one.
    expect(words[words.indexOf('-t') + 1]).toBe('3')
    await writeFile(at('out.wav'), wav(0))
    await expect(decodeWith(ffmpeg, at('a.mp3'), { maxSeconds: 2 })).rejects.toThrow(
      'This MP3 file has no sound in it.',
    )
  })

  it('refuses a sound that takes more room than one of two channels can', async () => {
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    const handedOver = async (bytes: number) => {
      const ffmpeg = await standIn(`head -c ${bytes} /dev/zero`)
      return decodeWith(ffmpeg, at('a.mp3'), { maxSeconds: 2 }).catch(
        (error: Error) => error.message,
      )
    }
    // Three seconds of two channels, with 192,000 samples a second in each. So many bytes
    // are taken for what they are, which is no sound here.
    expect(await handedOver(4_608_000)).toBe('This MP3 file has no sound in it.')
    expect(await handedOver(4_608_001)).toBe('This file holds more sound than is read at once.')
  })

  it('is ended once it has written all that a library takes of one sound, however long that is', () => {
    // Ten minutes of two channels at 192,000 samples a second are nearly a gigabyte, and are refused.
    const most = 4 * 2 ** 27
    expect(mostBytesFor(600)).toBeGreaterThan(most)
    expect(mostBytesFor(600)).toBeLessThan(1.001 * most)
  })

  it('says why in one line of its own words, with no path in it', async () => {
    await writeFile(at('a b.mp3'), bytesOf(MP3_FRAME))
    const says = async (...lines: string[]) => {
      const print = lines.map((line) => `printf '%s\\n' "${line}" >&2`).join('\n')
      const ffmpeg = await standIn(`${print}\nexit 1`)
      return decodeWith(ffmpeg, at('a b.mp3'), { maxSeconds: 2 }).catch(
        (error: Error) => error.message,
      )
    }
    expect(await says('[mp3 @ 0x55d0] Failed to read frame size.', 'And more.')).toBe(
      'This MP3 file could not be read. ffmpeg says: Failed to read frame size.',
    )
    expect(await says(`file:${at('a b.mp3')}: Input/output error`)).toBe(
      'This MP3 file could not be read. ffmpeg says: the file: Input/output error.',
    )
    expect(await says('Impossible to open /etc/some where/else')).toBe(
      'This MP3 file could not be read. ffmpeg says: Impossible to open.',
    )
    expect(await says('', 'End of file')).toBe(
      'This MP3 file could not be read. ffmpeg says: End of file.',
    )
    expect(await says()).toBe('This MP3 file could not be read. ffmpeg says nothing of why.')
  })

  it('says so when it cannot be started', async () => {
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    await expect(decodeWith(at('gone'), at('a.mp3'), { maxSeconds: 2 })).rejects.toThrow(
      `ffmpeg could not be started at "${at('gone')}": the system says ENOENT.`,
    )
  })

  it('is started by its whole path alone, and looked for nowhere', async () => {
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    await standIn()
    vi.stubEnv('PATH', base)
    await expect(decodeWith('ffmpeg', at('a.mp3'), { maxSeconds: 600 })).rejects.toThrow(
      /^"ffmpeg" is not the whole path of a program/,
    )
    expect(await readdir(base)).not.toContain('told')
  })

  it('says so when the file is not there, with no path in it', async () => {
    await expect(decodeWith(await standIn(), at('gone.mp3'), { maxSeconds: 2 })).rejects.toThrow(
      /^This file could not be opened: the system says ENOENT\.$/,
    )
  })

  /** Waits until the stand-in has said which process it is. */
  async function processOf(): Promise<number> {
    for (;;) {
      const said = await readFile(at('process'), 'utf8').catch(() => '')
      if (said.endsWith('\n')) return Number(said)
      await new Promise((go) => setImmediate(go))
    }
  }
  const STUCK = () => `echo $$ > '${at('process')}'\nexec sleep 60`

  it('is ended when the work is called off', async () => {
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    const stop = new AbortController()
    const ended = expect(
      decodeWith(await standIn(STUCK()), at('a.mp3'), { maxSeconds: 2, signal: stop.signal }),
    ).rejects.toThrow('Called off.')
    const id = await processOf()
    stop.abort(new Error('Called off.'))
    await ended
    expect(() => process.kill(id, 0)).toThrow('ESRCH')
    // Called off before, it is not started at all.
    await rm(at('told'))
    await expect(
      decodeWith(await standIn(), at('a.mp3'), { maxSeconds: 600, signal: stop.signal }),
    ).rejects.toThrow('Called off.')
    expect(await readdir(base)).not.toContain('told')
  })

  it('is not waited for when what it started itself goes on', async () => {
    // What some package managers put in its place starts the real one, and waits for it.
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    const ffmpeg = await standIn(`sleep 60 &\necho $! > '${at('process')}'\nwait`)
    const stop = new AbortController()
    const decoding = decodeWith(ffmpeg, at('a.mp3'), { maxSeconds: 2, signal: stop.signal })
    const ended = expect(decoding).rejects.toThrow('Called off.')
    const id = await processOf()
    try {
      stop.abort(new Error('Called off.'))
      await ended
    } finally {
      process.kill(id)
    }
  })

  it('is ended when it takes too long', async () => {
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const ended = expect(
      decodeWith(await standIn(STUCK()), at('a.mp3'), { maxSeconds: 2 }),
    ).rejects.toThrow('ffmpeg was ended, since it was not done after 120 seconds.')
    const id = await processOf()
    vi.advanceTimersByTime(119_999)
    process.kill(id, 0)
    vi.advanceTimersByTime(1)
    await ended
    expect(() => process.kill(id, 0)).toThrow('ESRCH')
  })

  it('leaves nothing waiting when it is done', async () => {
    // The timer would keep a program open for two minutes, and one signal goes with many files.
    await writeFile(at('a.mp3'), bytesOf(MP3_FRAME))
    const { signal } = new AbortController()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await decodeWith(await standIn(), at('a.mp3'), { maxSeconds: 600, signal })
    expect(vi.getTimerCount()).toBe(0)
    expect(getEventListeners(signal, 'abort')).toEqual([])
  })

  it('writes over no file, and leaves none that is half written', async () => {
    await writeFile(at('in.wav'), wav())
    await writeFile(at('there.mp3'), 'a file of somebody')
    const half = `for last in "$@"; do :; done\nprintf half > "\${last#file:}"\necho No room. >&2\nexit 1`
    const ffmpeg = await standIn(half)
    await expect(
      encodeWith(ffmpeg, at('in.wav'), at('there.mp3'), { format: 'mp3' }),
    ).rejects.toThrow(`There is a file at "${at('there.mp3')}" already`)
    expect(await readFile(at('there.mp3'), 'utf8')).toBe('a file of somebody')
    await expect(
      encodeWith(ffmpeg, at('in.wav'), at('new.mp3'), { format: 'mp3' }),
    ).rejects.toThrow('The MP3 file could not be written. ffmpeg says: No room.')
    expect(await readdir(base)).not.toContain('new.mp3')
    await expect(
      encodeWith(ffmpeg, at('in.wav'), at('gone/new.mp3'), { format: 'mp3' }),
    ).rejects.toThrow(`No file can be made at "${at('gone/new.mp3')}": the system says ENOENT.`)
  })

  it('may print a word of its own while it writes a file', async () => {
    await writeFile(at('in.wav'), wav())
    const ffmpeg = await standIn('echo Hello.')
    await encodeWith(ffmpeg, at('in.wav'), at('new.mp3'), { format: 'mp3' })
    expect(await readdir(base)).toContain('new.mp3')
  })

  it('says what to do when a rate may be what cannot be done', async () => {
    await writeFile(at('in.wav'), wav())
    const ffmpeg = await standIn(`echo '[libvorbis @ 0x55d0] encoder setup failed' >&2\nexit 1`)
    const written = (format: WrittenFormat, kbps?: number) =>
      encodeWith(ffmpeg, at('in.wav'), at('new'), { format, kbps }).catch(
        (error: Error) => error.message,
      )
    const failed = 'The OGG file could not be written. ffmpeg says: encoder setup failed.'
    expect(await written('ogg')).toBe(failed)
    expect(await written('ogg', 320)).toBe(
      `${failed} It may not be able to do 320 kbit/s for this sound: name another rate, or none.`,
    )
    // To FLAC a rate is no matter.
    expect(await written('flac', 320)).toBe(failed.replace('OGG', 'FLAC'))
  })
})

const ffmpeg = findFfmpeg()

describe.skipIf(!ffmpeg)('ffmpeg itself, where it is there', () => {
  const real = ffmpeg ?? ''

  it.each(['mp3', 'ogg', 'm4a', 'flac'] as const)(
    'writes an %s file that comes back as the same tone',
    async (format) => {
      await writeFile(at('in.wav'), wav())
      const file = at(`out.${format}`)
      await encodeWith(real, at('in.wav'), file, { format, kbps: 160 })
      const bytes = await readFile(file)
      expect(sniffSound(bytes) ?? sniffForFfmpeg(bytes)).toBe(format)
      const back = decodeSound(
        format === 'flac' ? bytes : await decodeWith(real, file, { maxSeconds: 10 }),
      )
      expect(back).toMatchObject({ sampleRate: RATE, channels: 1 })
      // A coder may add up to two of its blocks at the ends.
      expect(Math.abs(back.frames - RATE)).toBeLessThan(2 * 1152 + 1)
      const middle = back.audio[0].subarray(RATE / 4, (3 * RATE) / 4)
      const power = middle.reduce((sum, sample) => sum + sample * sample, 0) / middle.length
      // One of the coders turns what it is given down by a twentieth.
      expect(Math.abs(10 * Math.log10(power / (0.5 * 0.5 * 0.5)))).toBeLessThan(0.5)
      let crossings = 0
      for (let i = 1; i < middle.length; i++) if (middle[i] >= 0 !== middle[i - 1] >= 0) crossings++
      // Half a second of 440 Hz.
      expect(Math.abs(crossings - 440)).toBeLessThanOrEqual(1)
    },
  )

  it('gives what is louder than full scale as it is', async () => {
    await writeFile(at('in.wav'), wav(1, 1.5))
    await encodeWith(real, at('in.wav'), at('loud.ogg'), { format: 'ogg' })
    const { audio } = decodeSound(await decodeWith(real, at('loud.ogg'), { maxSeconds: 10 }))
    expect(audio[0].some((sample) => sample > 1.4)).toBe(true)
  })

  it.each(['mp3', 'ogg', 'm4a'] as const)(
    'writes a smaller %s file for fewer kilobits, and the same file each time',
    async (format) => {
      await writeFile(at('in.wav'), wav(3))
      const written = async (name: string, kbps: number) => {
        await encodeWith(real, at('in.wav'), at(name), { format, kbps })
        return readFile(at(name))
      }
      const few = await written('a', 64)
      const many = await written('b', 192)
      // Three seconds in bytes, with some for the ends and for what is round the sound.
      expect(few.length).toBeLessThan(24_000 + 3000)
      expect(many.length).toBeLessThan(72_000 + 3000)
      expect(few.length).toBeLessThan(0.7 * many.length)
      expect((await written('c', 192)).equals(many)).toBe(true)
    },
  )

  it.each(['mp3', 'ogg', 'm4a', 'flac', 'webm'] as const)(
    'puts nothing into an %s file of what the other said of itself, and not its own version',
    async (format) => {
      // A title, a chapter of half a second with one of its own, and a picture of one dot.
      const frame = (name: string, ...parts: (string | number[])[]) => {
        const body = [...bytesOf(...parts)]
        return [...bytesOf(name, [0, 0, body.length >> 7, body.length & 127, 0, 0]), ...body]
      }
      const half = [0, 0, 0, 0, 0, 0, 1, 244, ...Array.from({ length: 8 }, () => 255)]
      const tag = [
        ...frame('TIT2', [3], 'Their title'),
        ...frame('CHAP', 'one\0', half, frame('TIT2', [3], 'Their chapter')),
        ...frame('APIC', [0], 'image/png\0', [3, 0], [...Buffer.from(DOT, 'base64')]),
      ]
      const head = bytesOf('ID3', [4, 0, 0, 0, 0, tag.length >> 7, tag.length & 127])
      const file = joinBytes(
        wav(),
        little()
          .chunk('id3 ', joinBytes(head, Uint8Array.from(tag)))
          .done(),
      )
      new DataView(file.buffer).setUint32(4, file.length - 8, true)
      await writeFile(at('tagged.wav'), file)
      await writeFile(at('plain.wav'), wav())
      await encodeWith(real, at('tagged.wav'), at('tagged'), { format })
      await encodeWith(real, at('plain.wav'), at('plain'), { format })
      const plain = await readFile(at('plain'))
      expect((await readFile(at('tagged'))).equals(plain)).toBe(true)
      expect(plain.toString('latin1')).not.toMatch(/Lav[cf]\d/)
    },
  )

  it.each([
    ['a script of its own', 'ffconcat version 1.0\nfile tone.mp3\n'],
    ['a playlist', '#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\ntone.mp3\n#EXT-X-ENDLIST\n'],
  ])('opens no other file for %s that is dressed as a sound', async (_what, text) => {
    await writeFile(at('in.wav'), wav())
    await encodeWith(real, at('in.wav'), at('tone.mp3'), { format: 'mp3' })
    for (const dressed of [bytesOf(text), bytesOf([...ID3], text)]) {
      await writeFile(at('list.mp3'), dressed)
      await expect(decodeWith(real, at('list.mp3'), { maxSeconds: 10 })).rejects.toThrow(
        /^This (file is none of the kinds|MP3 file (could not be read|has no sound in it))/,
      )
    }
    await writeFile(at('in.wav'), text)
    await expect(encodeWith(real, at('in.wav'), at('new.mp3'), { format: 'mp3' })).rejects.toThrow(
      'The MP3 file could not be written.',
    )
  })

  it('gets a name that is a command to a shell as a name', async () => {
    const name = `$(touch owned) & touch owned; -i 'a"b.mp3`
    await writeFile(at('in.wav'), wav())
    await encodeWith(real, at('in.wav'), at(name), { format: 'mp3' })
    const back = decodeSound(await decodeWith(real, at(name), { maxSeconds: 10 }))
    expect(back.frames).toBeGreaterThan(RATE / 2)
    expect((await readdir(base)).sort()).toEqual([name, 'in.wav'].sort())
  })
})
