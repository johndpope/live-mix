// What Node unpacks by itself: deflate, which is in .gz files, in most zip
// archives and in many .7z ones. It does that on a thread beside this one.

import { pipeline } from 'node:stream'
import { createGunzip, createInflateRaw, type Gunzip, type InflateRaw } from 'node:zlib'

import { type Pieces } from './bytes'
import { codeOf, cutOff, damaged } from './error'

/** How much comes out at a time. */
const chunkSize = 2 ** 16

/** What is in a .gz file. */
export const gunzipped = (pieces: Pieces): Pieces =>
  unpacked(pieces, () => createGunzip({ chunkSize }), cutOff)

/** What was deflated and lies in an archive that is all there. */
export const inflated = (pieces: Pieces): Pieces =>
  unpacked(
    pieces,
    () => createInflateRaw({ chunkSize }),
    () => damaged('a file in it ends before it should'),
  )

async function* unpacked(
  pieces: Pieces,
  unpacker: () => Gunzip | InflateRaw,
  isShort: () => Error,
): AsyncGenerator<Uint8Array> {
  try {
    // What ends one of the two ends the other, and comes out here.
    yield* pipeline(copied(pieces), unpacker(), () => {}) as Pieces
  } catch (error) {
    const code = codeOf(error)
    if (code === 'Z_BUF_ERROR') throw isShort()
    throw code.startsWith('Z_') ? damaged('what is packed in it cannot be unpacked') : error
  }
}

/** The same pieces to keep. A stream of Node asks for the next before it is done with the last. */
async function* copied(pieces: Pieces): AsyncGenerator<Uint8Array> {
  for await (const piece of pieces) yield new Uint8Array(piece)
}
