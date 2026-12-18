// The program that every Mac has for making one kind of sound file of another.
// Where there is no ffmpeg it takes its place, so that the loops which come with
// Logic and GarageBand are heard there with nothing installed.
//
// It was held to ffmpeg over ten real files on a Mac and gave the same number of
// frames, with one `.caf` a frame later. The tests need no Mac: they start a
// stand-in that takes the words its own help asks for, and no others.

import { accessSync, constants, statSync } from 'node:fs'
import { copyFile, readFile, statfs } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  type DecodeOptions,
  type Decoder,
  type FfmpegFormat,
  formatOf,
  mostBytesFor,
  soundIn,
} from './ffmpeg'
import { inOwnFolder, itsWords, run } from './program'

/** It is a part of the system, and lies here on every Mac. */
const AFCONVERT = '/usr/bin/afconvert'

/** The kinds that it is given. What is packed for OGG it does not unpack. */
const READS: readonly FfmpegFormat[] = ['mp3', 'aac', 'm4a', 'caf']

/** The whole path of the Mac's own program, or null on a computer that has none. */
export function findAfconvert(
  platform: NodeJS.Platform = process.platform,
  path = AFCONVERT,
): string | null {
  if (platform !== 'darwin') return null
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile() ? path : null
  } catch {
    return null
  }
}

/** The sound in a file, as a WAV file of 32 bit floats at the rate that it has in the file. */
async function decodeWith(
  path: string,
  file: string,
  { maxSeconds, signal }: DecodeOptions,
): Promise<Uint8Array> {
  const kind = await formatOf(file, 'afconvert', READS)
  const called = `This ${kind.toUpperCase()} file`
  const mostBytes = mostBytesFor(maxSeconds)
  return inOwnFolder('afconvert', async (folder) => {
    // It may tell what a file is by how its name ends, and not by what is in it.
    const from = join(folder, `sound.${kind}`)
    const to = join(folder, 'sound.wav')
    await copyFile(file, from)
    const { well, said } = await run(
      { name: 'afconvert', path },
      ['-f', 'WAVE', '-d', 'LEF32', from, to],
      // It cannot be told how much to read at most. So it is ended when it has written too much.
      { signal, into: to, mostBytes },
    )
    const wav = well ? await readFile(to).catch(() => undefined) : undefined
    if (wav) {
      // What was read and no copy of it, since it can be half a gigabyte.
      const { buffer, byteOffset, length } = wav
      return soundIn(new Uint8Array(buffer, byteOffset, length), called, maxSeconds)
    }
    const why = itsWords('afconvert', said, from, to)
    const { bavail, bsize } = await statfs(folder)
    const left = bavail * bsize
    if (left >= mostBytes) throw new Error(`${called} could not be read. ${why}`)
    // What it says of a full disk is not known here. The file can be a good one then.
    throw new Error(
      `It could not be read, and that can be for want of room: "${tmpdir()}" has ${Math.floor(left / 2 ** 20)} MB left. ${why} Make room there, then ask again.`,
    )
  })
}

/** The Mac's own program as a decoder, by its whole path. */
export const afconvertAt = (path: string): Decoder => ({
  name: 'afconvert',
  reads: new Set(READS),
  decode: (file, options) => decodeWith(path, file, options),
})
