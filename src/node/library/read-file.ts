// One file of a folder that a person named, from the disk to whoever hears it.
// This is the only place where such a file is opened. It is opened to be read,
// and only when it lies inside the folder at that very moment: an hour can go by
// between a walk and the reading of what it found.
//
// Files are read side by side, and some are large. So each waits until there is
// room for its bytes and for what they decode to, however many threads there are.

import { constants } from 'node:fs'
import { lstat, mkdtemp, open, rm, writeFile, type FileHandle } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { type Workers } from '../../headless/jobs'
import { readSoundHeader, SoundFileError, sniffSound } from '../../library/decode/index'
import {
  type HeardFile,
  type OpenedFile,
  type RefusedFile,
  type SoundFile,
} from '../../library/hear-file'
import { type SoundHeader } from '../../library/types'
import { cleaned } from '../../library/words'
import { decodeWith, sniffForFfmpeg } from './ffmpeg'
import { openInside, type Refused } from './inside'
import { codeOf } from './lock'

const MB = 2 ** 20
/** The longest sound that is taken in, in seconds. */
export const MOST_SECONDS = 600
/** The largest file of one. */
export const MOST_SOUND_BYTES = 500 * MB
/** The same for the text of an instrument. One of ten thousand sounds is a fifth of this. */
export const MOST_TEXT_BYTES = 5 * MB

/** As much of a file as its header is looked for in, before there is room for all of it. */
const HEAD_BYTES = 2 ** 16
/** As much as is read at once: between two pieces the reading can be called off. */
const PIECE_BYTES = 16 * MB

const BYTES_AT_ONCE = 256 * MB
/** Four bytes each, so a gigabyte. */
const SAMPLES_AT_ONCE = 250_000_000
/** The most samples of one file: a job refuses to make more. */
const MOST_SAMPLES = 2 ** 27
/**
 * How many times larger a file of ffmpeg's kinds gets as a WAV file of floats,
 * at about 64 kbit/s. Only ffmpeg knows how long it is, and only when it is done.
 */
const GROWS = 50

/** A file as it was when it was read. */
export interface FileStamp {
  /** Under the folder, with `/` between the parts. */
  readonly path: string
  readonly size: number
  readonly changedMs: number
}

/** Why a file is not read. `gone` is one that is not there, and `ffmpeg` one that would need it. */
export type Unread = 'cloud' | 'outside' | 'gone' | 'long' | 'large' | 'ffmpeg' | 'unreadable'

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
  /** Whether ffmpeg decoded it. Another version of that can come to other samples. */
  readonly byFfmpeg: boolean
}

/** How to read a file. */
export interface ReadOptions {
  /** The folder that the path starts from, under the one that was named. */
  readonly from?: string
  readonly signal?: AbortSignal
}

/** Room for so much at a time. It is given in the order it is asked for. */
class Room {
  private taken = 0
  private readonly waiting: { readonly share: number; readonly go: () => void }[] = []

  constructor(private readonly most: number) {}

  /** Does something once there is room for it. What is larger than all of the room has it alone. */
  async for<T>(amount: number, work: () => Promise<T>): Promise<T> {
    const share = Math.min(amount, this.most)
    await new Promise<void>((go) => {
      this.waiting.push({ share, go })
      this.give()
    })
    try {
      return await work()
    } finally {
      this.taken -= share
      this.give()
    }
  }

  private give(): void {
    for (;;) {
      const next = this.waiting.at(0)
      if (!next || this.taken + next.share > this.most) return
      this.waiting.shift()
      this.taken += next.share
      next.go()
    }
  }
}

/** Reads the files of a person's folders, and has what is in them heard. */
export class Reader {
  private readonly bytes = new Room(BYTES_AT_ONCE)
  private readonly samples = new Room(SAMPLES_AT_ONCE)
  private found: string | null = null

  constructor(
    private readonly workers: Workers,
    private readonly findFfmpeg: () => string | null,
  ) {}

  /**
   * The whole path of ffmpeg, or null while there is none. Then it is looked for
   * each time: whoever is told that it is not there can put it there.
   */
  get ffmpeg(): string | null {
    this.found ??= this.findFfmpeg()
    return this.found
  }

  /** Hears a sound file that lies inside a folder. */
  hear(root: string, path: string, options: ReadOptions = {}): Promise<Taken<HeardFile> | Passed> {
    const { signal } = options
    return this.read(root, path, options, (file) => this.workers.run('hear', file, { signal }))
  }

  /** Opens a sound file that lies inside a folder, for its samples. */
  open(root: string, path: string, options: ReadOptions = {}): Promise<Taken<OpenedFile> | Passed> {
    const { signal } = options
    return this.read(root, path, options, (file) => this.workers.run('open', file, { signal }))
  }

  /** The text of a file that lies inside a folder. */
  text(root: string, path: string, options: ReadOptions = {}): Promise<Taken<string> | Passed> {
    return opened(root, path, options, async (handle, file) => {
      if (file.size > MOST_TEXT_BYTES) return { passed: 'large' }
      const made = new TextDecoder().decode(await bytesOf(handle, file.size))
      return { file, made, byFfmpeg: false }
    })
  }

  private read<Made extends object>(
    root: string,
    path: string,
    options: ReadOptions,
    work: (file: SoundFile) => Promise<Made | RefusedFile>,
  ): Promise<Taken<Made> | Passed> {
    const { signal } = options
    return opened(root, path, options, async (handle, file): Promise<Taken<Made> | Passed> => {
      const { size } = file
      if (size > MOST_SOUND_BYTES) return { passed: 'large' }
      /** Has all of a file worked on, once it is clear that it is not too long for that. */
      const handOver = async (
        bytes: Uint8Array,
        byFfmpeg: boolean,
      ): Promise<Taken<Made> | Passed> => {
        signal?.throwIfAborted()
        const header = headerOf(bytes)
        if (isLong(header)) return { passed: 'long', file }
        const made = await work({ bytes, maxSeconds: MOST_SECONDS })
        if (!('unread' in made)) return { file, made, byFfmpeg }
        const { unread, said } = made
        // One that does not say how long it is turns out to be so only now.
        const long = unread === 'too-long' && header?.frames === 0 && mostOf(header) < MOST_SAMPLES
        return { passed: long ? 'long' : 'unreadable', said, file }
      }
      try {
        const head = await bytesOf(handle, Math.min(size, HEAD_BYTES))
        if (!sniffSound(head) && sniffForFfmpeg(head)) {
          const { ffmpeg } = this
          if (ffmpeg === null) return { passed: 'ffmpeg' }
          return await this.bytes.for((1 + GROWS) * size, async () => {
            const wav = await decoded(ffmpeg, await bytesOf(handle, size, signal), signal)
            if (wav instanceof Uint8Array) {
              return this.samples.for(wav.length / 4, () => handOver(wav, true))
            }
            const { ofTheFile, ...passed } = wav
            return ofTheFile ? { ...passed, file } : passed
          })
        }
        const header = headerOf(head, size)
        if (isLong(header)) return { passed: 'long', file }
        return await this.bytes.for(size, () =>
          this.samples.for(header ? samplesOf(header) : MOST_SAMPLES, async () =>
            handOver(await bytesOf(handle, size, signal), false),
          ),
        )
      } catch (error) {
        if (!(error instanceof SoundFileError)) throw error
        return { passed: 'unreadable', said: error.message, file }
      }
    })
  }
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

/** The first bytes of a file: as many as are asked for, or as there are by now. */
async function bytesOf(
  handle: FileHandle,
  count: number,
  signal?: AbortSignal,
): Promise<Uint8Array> {
  const bytes = new Uint8Array(count)
  let at = 0
  while (at < count) {
    signal?.throwIfAborted()
    const { bytesRead } = await handle.read(bytes, at, Math.min(count - at, PIECE_BYTES), at)
    if (bytesRead === 0) break
    at += bytesRead
  }
  return bytes.subarray(0, at)
}

// --- How much a file holds ----------------------------------------------------------------------

/** What a file says of itself, or undefined when the part that is given ends before that. */
function headerOf(part: Uint8Array, size = part.length): SoundHeader | undefined {
  try {
    return readSoundHeader(part, size)
  } catch (error) {
    if (error instanceof SoundFileError && error.reason === 'cut-off') return undefined
    throw error
  }
}

const isLong = (header: SoundHeader | undefined): boolean =>
  header !== undefined && header.frames > MOST_SECONDS * header.sampleRate

/** The most samples that a file of this shape can come to. */
const mostOf = ({ sampleRate, channels }: SoundHeader): number =>
  Math.min(MOST_SECONDS * sampleRate * channels, MOST_SAMPLES)

const samplesOf = (header: SoundHeader): number =>
  header.frames === 0 ? mostOf(header) : Math.min(header.frames * header.channels, MOST_SAMPLES)

// --- What ffmpeg makes of it ----------------------------------------------------------------------

/**
 * What is said where the file can be a good one all the same: its copy was not
 * opened, or ffmpeg was ended, or lacks a library that it needs. On a Mac `dyld`
 * says the last. On Linux that begins with a path, and nothing of it is left.
 */
const NOT_OF_THE_FILE =
  /could not be opened|says nothing of why|says: dyld|: (No such file or directory|Permission denied|Too many open files)\.$/

/**
 * A file as ffmpeg decodes it, or why it does not. ffmpeg opens a file by its
 * path and follows whatever link is there by then. So it gets a copy of the
 * bytes that were read here, in the folder for what is temporary.
 */
async function decoded(
  ffmpeg: string,
  bytes: Uint8Array,
  signal: AbortSignal | undefined,
): Promise<Uint8Array | (Passed & { readonly ofTheFile: boolean })> {
  let folder: string | undefined
  try {
    folder = await mkdtemp(join(tmpdir(), 'live-mix-'))
    const copy = join(folder, 'sound')
    await writeFile(copy, bytes)
    return await decodeWith(ffmpeg, copy, { maxSeconds: MOST_SECONDS, signal })
  } catch (error) {
    signal?.throwIfAborted()
    let said = error instanceof Error ? error.message : String(error)
    if (error instanceof Error && 'syscall' in error) {
      said = `ffmpeg gets a copy of it, and none could be made in "${tmpdir()}": the system says ${codeOf(error)}. Look at whether that folder is there, and has room.`
    }
    // What is of the file begins so. The rest is of ffmpeg: it did not start, or it took too long.
    const ofTheFile = said.startsWith('This ') && !NOT_OF_THE_FILE.test(said)
    const long = said.startsWith('This sound is longer than')
    return { passed: long ? 'long' : 'unreadable', said, ofTheFile }
  } finally {
    if (folder !== undefined) await rm(folder, { recursive: true, force: true })
  }
}
