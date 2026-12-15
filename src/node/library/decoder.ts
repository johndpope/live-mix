// Who unpacks the files whose samples are not read here, and which files those
// are. It is ffmpeg where there is one, which reads all of them, and on a Mac
// without it the program that comes with every Mac.

import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { sniffSound } from '../../library/decode/index'
import { afconvertAt, findAfconvert } from './afconvert'
import {
  type DecodeOptions,
  type Decoder,
  ffmpegAt,
  type FfmpegFormat,
  findFfmpeg,
  sniffForFfmpeg,
} from './ffmpeg'
import { inOwnFolder } from './program'

/** What unpacks files on this computer, or null when nothing here does. */
export function findDecoder(afconvert: string | null = findAfconvert()): Decoder | null {
  const ffmpeg = findFfmpeg()
  if (ffmpeg !== null) return ffmpegAt(ffmpeg)
  return afconvert === null ? null : afconvertAt(afconvert)
}

/** The decoder of somebody who says where ffmpeg is, or with null that no other program is to be started. */
export const decoderOf = (ffmpeg: string | null | undefined): Decoder | null => {
  if (ffmpeg === undefined) return findDecoder()
  return ffmpeg === null ? null : ffmpegAt(ffmpeg)
}

/**
 * The kind of a file that has to be unpacked elsewhere, by its first bytes, or
 * undefined when its samples are read here or it is no sound at all.
 */
export function packedKind(start: Uint8Array): FfmpegFormat | undefined {
  const own = sniffSound(start)
  if (own === undefined) return sniffForFfmpeg(start)
  // A CAF file says in the first of its chunks, 28 bytes in, how its samples are written.
  const isOpen = own !== 'caf' || String.fromCharCode(...start.subarray(28, 32)) === 'lpcm'
  return isOpen ? undefined : 'caf'
}

/** Why a decoder did not unpack a file. */
export interface NotDecoded {
  readonly said: string
  readonly isTooLong: boolean
  /** Whether it lies in the file, so that it will be the same until the file is changed. */
  readonly isOfFile: boolean
}

/**
 * What is said where the file can be a good one all the same: its copy was not
 * opened, or the program was ended, or lacks a library that it needs. On a Mac
 * `dyld` says the last. On Linux that begins with a path, and nothing of it is left.
 */
const NOT_OF_THE_FILE =
  /could not be opened|says nothing of why|says: dyld|: (No such file or directory|Permission denied|Too many open files)\.$/

/**
 * The sound in the bytes of a file, as a WAV file, or why there is none. A
 * decoder opens a file by its path and follows whatever link is there by then.
 * So it gets a copy of the bytes that were read here.
 */
export async function decodeBytes(
  decoder: Decoder,
  bytes: Uint8Array,
  options: DecodeOptions,
): Promise<Uint8Array | NotDecoded> {
  try {
    return await inOwnFolder(decoder.name, async (folder) => {
      const copy = join(folder, 'sound')
      await writeFile(copy, bytes)
      return decoder.decode(copy, options)
    })
  } catch (error) {
    options.signal?.throwIfAborted()
    const said = error instanceof Error ? error.message : String(error)
    return {
      said,
      isTooLong: said.startsWith('This sound is longer than'),
      // What is of the file begins so. The rest is of the program: it did not start, or it took too long.
      isOfFile: said.startsWith('This ') && !NOT_OF_THE_FILE.test(said),
    }
  }
}
