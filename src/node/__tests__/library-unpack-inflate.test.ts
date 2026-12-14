// What is handed to zlib. A stream of Node asks for the next piece before it is
// done with the last, while the memory of a piece can be written over then.

import { deflateRawSync, gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

import { asText } from '../library/unpack/bytes'
import { gunzipped, inflated } from '../library/unpack/inflate'

/** Short pieces of `bytes`, each in the memory of the one before. */
async function* inOneMemory(bytes: Uint8Array): AsyncGenerator<Uint8Array> {
  const memory = new Uint8Array(100)
  for (let at = 0; at < bytes.length; at += memory.length) {
    const piece = bytes.subarray(at, at + memory.length)
    memory.set(piece)
    yield memory.subarray(0, piece.length)
  }
}

describe('what zlib unpacks', () => {
  // More than comes out of it at a time.
  const text = Array.from({ length: 20_000 }, (_, i) => `${i} `).join('')

  it.each([
    ['a .gz file', gunzipped, gzipSync(text)],
    ['what was deflated alone', inflated, deflateRawSync(text)],
  ])('is %s that comes in pieces which are written over', async (_what, unpacked, packed) => {
    let out = ''
    for await (const piece of unpacked(inOneMemory(packed))) out += asText(piece, 'latin1')
    expect(out).toBe(text)
  })
})
