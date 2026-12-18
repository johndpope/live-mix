// A sound that a person has a link to: fetched once, listened to, and kept in a
// folder of the library under the name they give it. What comes is whatever a
// stranger's server sends, so it is kept only when it is a sound that can be
// read to its end.
//
// The link itself is kept nowhere, and no message repeats it: such a link is
// often a key to the file. What the file was called there is told to nobody
// either, since it is a part of the link.

import { randomUUID } from 'node:crypto'
import { lstat, mkdir, open, readdir, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { type Workers } from '../../headless/jobs'
import { packedSound, readSoundHeader, sniffSound } from '../../library/decode/index'
import { openFile } from '../../library/hear-file'
import { type SoundFormat, type SoundHeader } from '../../library/types'
import { decoderOf, packedKind } from './decoder'
import { download, type Request } from './download'
import { type Decoder, type FfmpegFormat } from './ffmpeg'
import { MOST_SECONDS } from './read-file'
import { safeName } from './safe-name'

/** Where a sound is kept, and under what name. */
export interface TakeInOptions {
  /** The folder it goes into. It is made when it is not there. */
  readonly into: string
  /** What to call it. Signs that a file's name cannot have are left out, and its ending is added. */
  readonly name: string
  /** The largest file that is taken, 100 MB when nothing is said. */
  readonly maxBytes?: number
  /**
   * Where ffmpeg is, or null to start no other program. When nothing is said it
   * is looked for, and where a Mac has none its own program is taken.
   */
  readonly ffmpeg?: string | null
  /** Threads that read what came, which can take seconds. When nothing is said the calling one does. */
  readonly workers?: Pick<Workers, 'run'>
  /** In place of `request` of `node:https`. The checks of where a link leads run before it. */
  readonly request?: Request
  readonly signal?: AbortSignal
  /** Is told how many bytes have come, and how many there are: 0 when nobody says. */
  readonly onBytes?: (bytes: number, all: number) => void
}

/** A sound that was taken in. */
export interface TakenIn {
  readonly path: string
  readonly bytes: number
  readonly format: SoundFormat | FfmpegFormat
  readonly seconds: number
}

const ENDING = /\.(wave?|aiff?|aifc|flac|mp3|mp2|aac|m4a|mp4|ogg|oga|opus|caf)$/i

const STARTS: readonly (readonly [string, readonly string[]])[] = [
  [
    'an archive. One with a library in it can be fetched as a library, and gets a folder of its own',
    ['PK', '7z\xbc\xaf', '\x1f\x8b', 'Rar!', '\xfd7zXZ'],
  ],
  ['a picture', ['\x89PNG', '\xff\xd8\xff', 'GIF8']],
  ['a MIDI file, which has notes in it and no sound', ['MThd']],
]

/** What a file is that is no sound, from the host it came from. */
function notSound(bytes: Uint8Array, host: string): string {
  if (bytes.length === 0) return `${host} sent nothing: the file at this link is empty.`
  const start = String.fromCharCode(...bytes.subarray(0, 8))
  const known = STARTS.find(([, starts]) => starts.some((first) => start.startsWith(first)))
  if (known) return `What came from ${host} is ${known[0]}.`
  // Any other file has signs in it very soon that no text has.
  const isText = bytes.subarray(0, 1000).every((byte) => byte > 31 || (byte > 8 && byte < 14))
  return isText
    ? `What came from ${host} is a page of text and no sound. Many links to a file work for a short time only and lead to such a page after it: make a new one.`
    : `What came from ${host} is no sound file that can be read. WAV, AIFF, FLAC, CAF, MP3, OGG and M4A files can.`
}

/** Reads all of a file as a library does, so that what a library would refuse is refused here. */
async function readAll(
  bytes: Uint8Array,
  { workers, signal }: Pick<TakeInOptions, 'workers' | 'signal'>,
): Promise<Pick<SoundHeader, 'frames' | 'sampleRate'>> {
  const job = { bytes, maxSeconds: MOST_SECONDS }
  const read = workers ? await workers.run('open', job, { signal }) : openFile(job)
  if ('unread' in read) throw new Error(read.said)
  const { channels, sampleRate } = read.audio
  return { frames: channels[0].length, sampleRate }
}

/** What kind of sound a file is and how long it lasts, after all of it was read. */
async function listenTo(
  file: string,
  host: string,
  decoder: Decoder | null,
  options: Pick<TakeInOptions, 'workers' | 'signal'>,
): Promise<Pick<TakenIn, 'format' | 'seconds'>> {
  const { signal } = options
  const bytes = await readFile(file)
  const packed = packedKind(bytes)
  const format = packed ?? sniffSound(bytes)
  if (!format) throw new Error(notSound(bytes, host))
  if (packed && !decoder?.reads.has(packed)) {
    throw new Error(
      `What came from ${host} is ${packed === 'caf' ? 'a' : 'an'} ${format.toUpperCase()} file, and ffmpeg, which reads those, is not on this computer. Install it, or take in a WAV, AIFF, FLAC or CAF file.`,
    )
  }
  try {
    // A decoder has read all of it by then, and gives no more than a library takes.
    const { frames, sampleRate } =
      packed && decoder
        ? readSoundHeader(await decoder.decode(file, { maxSeconds: MOST_SECONDS, signal }))
        : await readAll(bytes, options)
    const seconds = frames / sampleRate
    // A decoder can give frames before and behind the sound as well, and then the file says how long it is.
    const own = packedSound(bytes)
    return {
      format,
      seconds: own?.frames ? Math.min(seconds, own.frames / own.sampleRate) : seconds,
    }
  } catch (error) {
    signal?.throwIfAborted()
    throw new Error(
      `The file from ${host} was not kept. ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}

/**
 * Gives a file its name, with a number when another has it. The name is taken
 * first, by an empty file that only one can make, so that nothing is written
 * over even when two do this at once.
 */
async function nameIt(file: string, path: string, ending: string): Promise<string> {
  for (let i = 1; ; i++) {
    const named = `${path}${i > 1 ? ` ${i}` : ''}.${ending}`
    try {
      await (await open(named, 'wx')).close()
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EEXIST') continue
      throw error
    }
    try {
      await rename(file, named)
    } catch (error) {
      await rm(named, { force: true })
      throw error
    }
    return named
  }
}

/** The hidden name of a file, or of a folder with one in it, that is not all there yet. */
const PART = /^\.[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}\.part$/
/**
 * Nobody is at one any more that nothing was written to for an hour. A server
 * that sends nothing is given up after half a minute, and a program that unpacks
 * is ended after two.
 */
const LEFT_MS = 60 * 60 * 1000

/** When something was last written to a file, or to a folder and what lies in it. */
async function lastWritten(path: string): Promise<number> {
  const its = await lstat(path)
  const inner = its.isDirectory() ? await readdir(path) : []
  const times = inner.map(async (name) => (await lstat(join(path, name))).mtimeMs)
  return Math.max(its.mtimeMs, ...(await Promise.all(times)))
}

/**
 * Clears away what fetches into a folder have left that were ended in the
 * middle, and nothing that another process may still be at. What cannot be
 * cleared is hidden, and in nobody's way.
 */
export async function clearLeft(into: string): Promise<void> {
  const names = await readdir(into).catch((): string[] => [])
  for (const name of names) {
    if (!PART.test(name)) continue
    const path = join(into, name)
    const last = await lastWritten(path).catch(() => Infinity)
    if (Date.now() - last < LEFT_MS) continue
    await rm(path, { recursive: true, force: true }).catch(() => undefined)
  }
}

/**
 * Takes in the sound that a link leads to. Every error is a sentence to show to
 * the person, and none has a part of the link in it but its host.
 */
export async function takeIn(address: string, options: TakeInOptions): Promise<TakenIn> {
  const { into, name, maxBytes = 100 * 2 ** 20, workers, request, signal, onBytes } = options
  const decoder = decoderOf(options.ffmpeg)
  // A hidden name, which a walk through the folder passes over meanwhile.
  const part = join(into, `.${randomUUID()}.part`)
  try {
    await mkdir(into, { recursive: true })
    await clearLeft(into)
    try {
      const to = await open(part, 'wx')
      const { bytes, host } = await download(address, to, {
        ...{ maxBytes, request, signal, onBytes },
      }).finally(() => to.close())
      const { format, seconds } = await listenTo(part, host, decoder, { workers, signal })
      const path = await nameIt(part, join(into, safeName(name, ENDING, 'sound')), format)
      return { path, bytes, format, seconds }
    } finally {
      await rm(part, { force: true })
    }
  } catch (error) {
    if (!(error instanceof Error && 'syscall' in error && 'code' in error)) throw error
    throw new Error(
      `No sound can be kept in "${into}": the system says ${String(error.code)}. Look at whether it is a folder, whether its disk is full, and whether this program may write there.`,
    )
  }
}
