// Unpacks an archive into a folder. The free libraries of sounds that are worth
// having come as archives, and Node reads gzip and deflate but neither the
// containers nor LZMA, so those are read here.
//
// What kind an archive is of is told by how it begins. Its name is only what
// somebody called it.

import { asText } from './bytes'
import { ArchiveFile, type Run } from './file'
import { gunzipped } from './inflate'
import { Place, type Limits, type Unpacked } from './place'
import { un7z } from './sevenzip'
import { untar } from './tar'
import { unxz } from './xz'
import { unzip } from './zip'

export interface UnpackOptions extends Limits, Run {
  /** Whether a folder that everything else is in is left away. */
  readonly dropTop?: boolean
}

type Reader = (archive: ArchiveFile, place: Place) => Promise<void>

/** Each kind with what it has at which place. */
const KINDS: readonly (readonly [at: number, text: string, read: Reader])[] = [
  [0, '7z\xbc\xaf\x27\x1c', un7z],
  [0, '\xfd7zXZ\0', (archive, place) => untar(archive.paced(unxz(archive.pieces())), place)],
  [0, '\x1f\x8b', (archive, place) => untar(archive.paced(gunzipped(archive.pieces())), place)],
  [0, 'PK\x03\x04', unzip],
  // One with nothing in it.
  [0, 'PK\x05\x06', unzip],
  [257, 'ustar', (archive, place) => untar(archive.pieces(), place)],
]

function readerOf(beginning: string): Reader {
  if (beginning === '') throw new Error('This archive is an empty file. Download it again.')
  const kind = KINDS.find(([at, text]) => beginning.startsWith(text, at))
  if (kind) return kind[2]
  throw new Error(
    'This file is no archive of a kind that is read here, which are .zip, .7z, .tar, .tar.gz and ' +
      '.tar.xz. Unpack it with another program, and name the folder that comes out of it.',
  )
}

/**
 * Unpacks the archive `file` into the folder `into`, which has to be new or
 * empty. Nothing is written outside it, and no link is ever made. When it ends
 * in an error, what was written until then is still there.
 */
export async function unpack(
  file: string,
  into: string,
  options: UnpackOptions,
): Promise<Unpacked> {
  const archive = await ArchiveFile.open(file, options)
  try {
    const read = readerOf(asText(await archive.read(0, Math.min(archive.size, 512)), 'latin1'))
    const place = await Place.open(into, options)
    await read(archive, place)
    const unpacked = await place.finish(options.dropTop)
    options.onProgress?.(1)
    return unpacked
  } finally {
    await archive.close()
  }
}
