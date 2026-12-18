// One file of a folder that a person named, from the disk to whoever hears it.
// This is the only place where such a file is opened. It is opened to be read,
// and only when it lies inside the folder at that very moment: an hour can go by
// between a walk and the reading of what it found.
//
// A file can hold many sounds one after another, and be far too long and too
// large to be one itself. So a stretch of it is read by itself, wherever its
// samples lie open, and the limits are those of what is read.

import { constants } from 'node:fs'
import { lstat, open, type FileHandle } from 'node:fs/promises'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'

import { type Workers } from '../../headless/jobs'
import { chunksFrom } from '../../library/decode/bytes'
import {
  type OpenFile,
  openSamples,
  packedSound,
  readSoundHeader,
  SoundFileError,
  stretchOf,
} from '../../library/decode/index'
import {
  type HeardFile,
  type OpenedFile,
  type RefusedFile,
  type SoundFile,
} from '../../library/hear-file'
import { type INSTRUMENT_FILES, type InstrumentFileKind } from '../../library/instrument-host'
import { type SoundHeader, type SoundStretch } from '../../library/types'
import { cleaned } from '../../library/words'
import { decodeBytes, packedKind } from './decoder'
import { type Decoder } from './ffmpeg'
import { openInside, type Refused } from './inside'
import { codeOf } from './lock'
import { Room } from './room'

const MB = 2 ** 20
/** The longest sound that is taken in, in seconds. */
export const MOST_SECONDS = 600
/** The largest file of one. */
export const MOST_SOUND_BYTES = 500 * MB
/** The same for the file of an instrument. One of ten thousand sounds is a fifth of this. */
export const MOST_INSTRUMENT_BYTES = 5 * MB
/** The same once that is unpacked. A text goes into a hundredth of its size, and more. */
const MOST_UNPACKED_BYTES = 64 * MB

/** As much of a file as its header is looked for in, before there is room for all of it. */
const HEAD_BYTES = 2 ** 16
/** The same where that did not reach the samples, and a stretch of them is asked for. */
const LONG_HEAD_BYTES = 16 * MB
/** As much as is read at once: between two pieces the reading can be called off. */
const PIECE_BYTES = 16 * MB

const BYTES_AT_ONCE = 256 * MB
/** Four bytes each, so a gigabyte. */
const SAMPLES_AT_ONCE = 250_000_000
/** The most samples of one file: a job refuses to make more. */
const MOST_SAMPLES = 2 ** 27
/**
 * How many times larger a packed file gets as a WAV file of floats, at about 64
 * kbit/s. Most do not say how long they are before all of them is unpacked.
 */
const GROWS = 50
/** Far fewer than a system lets one program have, and more than there are threads to wait for. */
const FILES_AT_ONCE = 64

/** A file as it was when it was read. */
export interface FileStamp {
  /** Under the folder, with `/` between the parts. */
  readonly path: string
  readonly size: number
  readonly changedMs: number
}

/**
 * Why a file is not read. `gone` is one that is not there, `ffmpeg` one that
 * would need it, and `live` one that Live packed in a way that only Live opens.
 */
export type Unread =
  'cloud' | 'outside' | 'gone' | 'long' | 'large' | 'ffmpeg' | 'live' | 'unreadable'

/** A file that is passed over. */
export interface Passed {
  readonly passed: Unread
  /** What is wrong, in a sentence, for a file with a reason of its own. */
  readonly said?: string
  /** The file, when the reason lies in what it holds, and so is the same until it changes. */
  readonly file?: FileStamp
}

/** A file that was read, and what was made of it. */
export interface Taken<Made> {
  readonly file: FileStamp
  readonly made: Made
  /** Whether another program unpacked it. Another version of that can come to other samples. */
  readonly byOther: boolean
}

/** How to read a file. */
export interface ReadOptions {
  /** The folder that the path starts from, under the one that was named. */
  readonly from?: string
  /** The part of the file that is the sound, where that is not all of it. */
  readonly stretch?: SoundStretch
  readonly signal?: AbortSignal
}

/** A file that is open, and what is done with what is read of it. */
interface Reading<Made> {
  readonly handle: FileHandle
  readonly file: FileStamp
  readonly stretch?: SoundStretch
  readonly signal?: AbortSignal
  readonly work: (file: SoundFile) => Promise<Made | RefusedFile>
}

/** What was read of a file comes from another program, or does not say how long it is. */
interface Read extends Omit<SoundFile, 'maxSeconds'> {
  readonly byOther?: boolean
  readonly isUnsaid?: boolean
}

/** Why what is in the file of an instrument cannot be handed over. */
interface Refusal {
  readonly said: string
}

/** Reads the files of a person's folders, and has what is in them heard. */
export class Reader {
  private readonly files = new Room(FILES_AT_ONCE)
  private readonly bytes = new Room(BYTES_AT_ONCE)
  private readonly samples = new Room(SAMPLES_AT_ONCE)
  private readonly programs: Room
  private found: Decoder | null = null

  constructor(
    private readonly workers: Workers,
    private readonly findDecoder: () => Decoder | null,
  ) {
    this.programs = new Room(workers.width)
  }

  /**
   * What unpacks the files that are not read here, or null while nothing does. It
   * is looked for each time until it is ffmpeg, which reads every kind: whoever is
   * told that it is not there can put it there.
   */
  get decoder(): Decoder | null {
    if (this.found?.name !== 'ffmpeg') this.found = this.findDecoder()
    return this.found
  }

  /** Hears a sound file that lies inside a folder, or a stretch of one. */
  hear(root: string, path: string, options: ReadOptions = {}): Promise<Taken<HeardFile> | Passed> {
    const { signal } = options
    return this.read(root, path, options, (file) => this.workers.run('hear', file, { signal }))
  }

  /** Opens a sound file that lies inside a folder, or a stretch of one, for its samples. */
  open(root: string, path: string, options: ReadOptions = {}): Promise<Taken<OpenedFile> | Passed> {
    const { signal } = options
    return this.read(root, path, options, (file) => this.workers.run('open', file, { signal }))
  }

  /** What a sound file says of itself at its start, or undefined when that cannot be told. */
  async header(root: string, path: string, signal?: AbortSignal): Promise<SoundHeader | undefined> {
    const read = await this.opened(root, path, { signal }, async (handle, file) => ({
      header: headerOf(await startOf(handle, file), file.size),
    }))
    return 'header' in read ? read.header : undefined
  }

  /** The text of a file that lies inside a folder. */
  text(root: string, path: string, options: ReadOptions = {}): Promise<Taken<string> | Passed> {
    return this.content(root, path, options, (bytes) => textOf(bytes))
  }

  /** What is in the file of an instrument, as its reader wants it: a text, or bytes. */
  instrument(
    root: string,
    path: string,
    as: (typeof INSTRUMENT_FILES)[InstrumentFileKind],
    options: ReadOptions = {},
  ): Promise<Taken<string | Uint8Array> | Passed> {
    return this.content<string | Uint8Array>(root, path, options, async (bytes) => {
      if (as === 'bytes') return bytes
      const text = as === 'text' ? bytes : await unpacked(bytes)
      return 'said' in text ? text : textOf(text)
    })
  }

  private content<T extends string | Uint8Array>(
    root: string,
    path: string,
    options: ReadOptions,
    make: (bytes: Uint8Array) => T | Promise<T | Refusal>,
  ): Promise<Taken<T> | Passed> {
    return this.opened(root, path, options, async (handle, file): Promise<Taken<T> | Passed> => {
      if (file.size > MOST_INSTRUMENT_BYTES) return { passed: 'large', file }
      const made = await make(await bytesOf(handle, 0, file.size))
      if (typeof made === 'string' || made instanceof Uint8Array) {
        return { file, made, byOther: false }
      }
      return { passed: 'unreadable', said: made.said, file }
    })
  }

  private opened<T>(
    root: string,
    path: string,
    options: ReadOptions,
    use: (handle: FileHandle, file: FileStamp) => Promise<T | Passed>,
  ): Promise<T | Passed> {
    return this.files.for(1, () => opened(root, path, options, use))
  }

  private read<Made extends object>(
    root: string,
    path: string,
    options: ReadOptions,
    work: Reading<Made>['work'],
  ): Promise<Taken<Made> | Passed> {
    const { stretch, signal } = options
    return this.opened(root, path, options, async (handle, file): Promise<Taken<Made> | Passed> => {
      const reading = { handle, file, stretch, signal, work }
      try {
        // How large the rest is does not matter to a stretch, where the samples lie open.
        if (!stretch && file.size > MOST_SOUND_BYTES) return { passed: 'large', file }
        const head = await startOf(handle, file)
        if (isForLiveAlone(head)) return { passed: 'live', file }
        const kind = packedKind(head)
        if (kind) {
          const { decoder } = this
          if (!decoder?.reads.has(kind)) return { passed: 'ffmpeg', file }
          return await this.readPacked(reading, decoder)
        }
        const lies = stretch && (await liesOpen(handle, file, head))
        return await (lies
          ? this.readStretch(reading, stretchOf(lies, stretch))
          : this.readAll(reading, head))
      } catch (error) {
        if (!(error instanceof SoundFileError)) throw error
        return { passed: 'unreadable', said: error.message, file }
      }
    })
  }

  /** Reads the bytes of a stretch, and nothing else of the file. */
  private async readStretch<Made extends object>(
    reading: Reading<Made>,
    { at, bytes: count, file: samples }: ReturnType<typeof stretchOf>,
  ): Promise<Taken<Made> | Passed> {
    const { handle, file, stretch, signal } = reading
    if (isLong(samples.header)) return { passed: 'long', file }
    if (count > MOST_SOUND_BYTES) return { passed: 'large', file }
    return this.bytes.for(count, () =>
      this.samples.for(samplesOf(samples.header), async () =>
        handOver(reading, { bytes: await bytesOf(handle, at, count, signal), samples, stretch }),
      ),
    )
  }

  /** Reads all of a file that is unpacked here, where it has to be. A stretch is cut out of that. */
  private async readAll<Made extends object>(
    reading: Reading<Made>,
    head: Uint8Array,
  ): Promise<Taken<Made> | Passed> {
    const { handle, file, stretch, signal } = reading
    if (file.size > MOST_SOUND_BYTES) return { passed: 'large', file }
    const header = headerOf(head, file.size)
    if (isLong(header)) return { passed: 'long', file }
    return this.bytes.for(file.size, () =>
      this.samples.for(header ? samplesOf(header) : MOST_SAMPLES, async () => {
        const bytes = await bytesOf(handle, 0, file.size, signal)
        const whole = headerOf(bytes)
        if (isLong(whole)) return { passed: 'long', file }
        const isUnsaid = whole?.frames === 0 && mostOf(whole) < MOST_SAMPLES
        return handOver(reading, { bytes, stretch, isUnsaid })
      }),
    )
  }

  /** Reads all of a file that another program unpacks. */
  private async readPacked<Made extends object>(
    reading: Reading<Made>,
    decoder: Decoder,
  ): Promise<Taken<Made> | Passed> {
    const { handle, file, stretch, signal } = reading
    if (file.size > MOST_SOUND_BYTES) return { passed: 'large', file }
    return this.bytes.for((1 + GROWS) * file.size, async () => {
      const bytes = await bytesOf(handle, 0, file.size, signal)
      const packed = packedSound(bytes)
      if (isLong(packed)) return { passed: 'long', file }
      const wav = await this.programs.for(1, () =>
        decodeBytes(decoder, bytes, { maxSeconds: MOST_SECONDS, signal }),
      )
      if (wav instanceof Uint8Array) {
        return this.samples.for(wav.length / 4, () =>
          handOver(reading, { bytes: wav, packed, stretch, byOther: true }),
        )
      }
      const passed = { passed: wav.isTooLong ? 'long' : 'unreadable', said: wav.said } as const
      return wav.isOfFile ? { ...passed, file } : passed
    })
  }
}

/** Has what was read of a file worked on. */
async function handOver<Made extends object>(
  { file, signal, work }: Reading<Made>,
  { byOther = false, isUnsaid = false, ...its }: Read,
): Promise<Taken<Made> | Passed> {
  signal?.throwIfAborted()
  const made = await work({ ...its, maxSeconds: MOST_SECONDS })
  if (!('unread' in made)) return { file, made, byOther }
  // One that does not say how long it is turns out to be too long only now.
  const long = isUnsaid && made.unread === 'too-long'
  return { passed: long ? 'long' : 'unreadable', said: made.said, file }
}

// --- Opening ------------------------------------------------------------------------------------

/** Opens a file that lies inside a folder, for as long as something is done with it. */
async function opened<T>(
  root: string,
  path: string,
  { from, signal }: ReadOptions,
  use: (handle: FileHandle, file: FileStamp) => Promise<T | Passed>,
): Promise<T | Passed> {
  signal?.throwIfAborted()
  const found = await openInside(root, path, from)
  if ('refused' in found) return notOpened(found.refused)
  let handle: FileHandle | undefined
  try {
    // A link that takes its place from now on is not followed. Windows has no
    // such flag, and to it this is the same as none.
    handle = await open(found.real, constants.O_RDONLY | constants.O_NOFOLLOW)
    const { size, mtimeMs, ino, dev } = await handle.stat()
    // A link can have taken the place of a folder above it. Then another file lies there.
    const again = await openInside(root, path, from)
    if ('refused' in again) return notOpened(again.refused)
    const there = await lstat(again.real)
    if (there.ino !== ino || there.dev !== dev) return { passed: 'gone' }
    return await use(handle, { path: found.path, size, changedMs: mtimeMs })
  } catch (error) {
    signal?.throwIfAborted()
    // The last one is a link, which was put there since it was looked at.
    if (['ENOENT', 'ENOTDIR', 'ELOOP'].includes(codeOf(error))) return { passed: 'gone' }
    const why =
      error instanceof Error && 'syscall' in error
        ? `the system says ${codeOf(error)}`
        : cleaned(error instanceof Error ? error.message : String(error), 200)
    return { passed: 'unreadable', said: `It could not be read: ${why.replace(/\.?$/, '.')}` }
  } finally {
    await handle?.close()
  }
}

/** Why a file is passed over, by the word that the way into the folder has for it. */
export function notOpened(refused: Refused): Passed {
  if (refused === 'not there') return { passed: 'gone' }
  return { passed: refused === 'only in a cloud' ? 'cloud' : 'outside' }
}

/** Bytes of a file from a place in it on. All of them were there when it was opened. */
async function bytesOf(
  handle: FileHandle,
  from: number,
  count: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const bytes = new Uint8Array(count)
  let got = 0
  while (got < count) {
    signal?.throwIfAborted()
    const most = Math.min(count - got, PIECE_BYTES)
    const { bytesRead } = await handle.read(bytes, got, most, from + got)
    if (bytesRead === 0) throw new Error('it became shorter while it was read')
    got += bytesRead
  }
  return bytes
}

/** The start of a file, with its header in most. */
const startOf = (handle: FileHandle, { size }: FileStamp, most = HEAD_BYTES): Promise<Uint8Array> =>
  bytesOf(handle, 0, Math.min(size, most))

// --- What is in an instrument's file ------------------------------------------------------------

const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)

/** A text that is packed with gzip as it was before that, and one that is not packed as it is. */
async function unpacked(bytes: Uint8Array): Promise<Uint8Array | Refusal> {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes
  try {
    return await promisify(gunzip)(bytes, { maxOutputLength: MOST_UNPACKED_BYTES })
  } catch (error) {
    return {
      said:
        codeOf(error) === 'ERR_BUFFER_TOO_LARGE'
          ? `This file comes to more than ${MOST_UNPACKED_BYTES / MB} MB when it is unpacked, and no instrument is so large.`
          : 'This file is packed, and it was cut off or damaged, so it cannot be unpacked. Copy it or save it again.',
    }
  }
}

// --- What a sound file holds ----------------------------------------------------------------------

/** What a file says of itself, or undefined when the part that is given ends before that. */
function headerOf(part: Uint8Array, size = part.length): SoundHeader | undefined {
  try {
    return readSoundHeader(part, size)
  } catch (error) {
    if (error instanceof SoundFileError && error.reason === 'cut-off') return undefined
    throw error
  }
}

const isLong = (its: Pick<SoundHeader, 'frames' | 'sampleRate'> | undefined): boolean =>
  its !== undefined && its.frames > MOST_SECONDS * its.sampleRate

/** The most samples that a file of this shape can come to. */
const mostOf = ({ sampleRate, channels }: SoundHeader): number =>
  Math.min(MOST_SECONDS * sampleRate * channels, MOST_SAMPLES)

const samplesOf = (header: SoundHeader): number =>
  header.frames === 0 ? mostOf(header) : Math.min(header.frames * header.channels, MOST_SAMPLES)

/** Where the samples of a file lie, or undefined for one that has them packed. Much can stand before them. */
async function liesOpen(
  handle: FileHandle,
  file: FileStamp,
  head: Uint8Array,
): Promise<OpenFile | undefined> {
  for (let part = head; ; part = await startOf(handle, file, 16 * part.length)) {
    try {
      return openSamples(part, file.size)
    } catch (error) {
      const isShort = error instanceof SoundFileError && error.reason === 'cut-off'
      if (!isShort || part.length === file.size || part.length >= LONG_HEAD_BYTES) throw error
    }
  }
}

const tagAt = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4))

/** Whether a file is an AIFF-C one that Live packed in a way of its own. Its COMM chunk says how, 18 bytes in. */
function isForLiveAlone(head: Uint8Array): boolean {
  if (tagAt(head, 0) !== 'FORM' || tagAt(head, 8) !== 'AIFC') return false
  for (const { id, body } of chunksFrom(head, 12, false)) {
    if (id === 'COMM') return tagAt(body, 18) === 'able'
  }
  return false
}
