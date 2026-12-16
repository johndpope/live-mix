// The checksums that archives hold their contents against. Node brings the one
// of 32 bits from 22.2 on, and this package runs on 22.0. It has none of 64.

import { type Pieces } from './bytes'
import { damaged } from './error'

/** What is left of each byte, and of one with one, two and three more behind it, in two halves. */
interface Remainders {
  readonly low: Int32Array
  readonly high: Int32Array
}

/** A checksum of 32 bits is worked out as one of 64 whose upper half stays empty. */
function remainders(low: number, high: number): Remainders {
  const of = { low: new Int32Array(4 * 256), high: new Int32Array(4 * 256) }
  for (let i = 0; i < 4 * 256; i += 1) {
    // Those with bytes behind them go on from the ones without.
    let a = i < 256 ? i : of.low[i - 256]
    let b = i < 256 ? 0 : of.high[i - 256]
    for (let bit = 0; bit < 8; bit += 1) {
      const odd = a & 1
      a = (a >>> 1) | (b << 31)
      b >>>= 1
      if (odd) {
        a ^= low
        b ^= high
      }
    }
    of.low[i] = a
    of.high[i] = b
  }
  return of
}

const SHORT = remainders(0xedb88320, 0)
const LONG = remainders(0xd7870f42, 0xc96c5795)

/** A checksum that is added up piece by piece: CRC-32, or the CRC-64 that .xz files have. */
export class Crc {
  private low = -1
  private high: number
  private readonly of: Remainders

  constructor(private readonly bits: 32 | 64) {
    this.of = bits === 32 ? SHORT : LONG
    this.high = bits === 32 ? 0 : -1
  }

  add(bytes: Uint8Array): this {
    const { low: lows, high: highs } = this.of
    let { low, high } = this
    let i = 0
    // Four bytes at a time, which takes less than half of the time of one by one.
    for (const end = bytes.length - 3; i < end; i += 4) {
      low ^= bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24)
      const a = 768 + (low & 255)
      const b = 512 + ((low >>> 8) & 255)
      const c = 256 + ((low >>> 16) & 255)
      const d = low >>> 24
      low = high ^ lows[a] ^ lows[b] ^ lows[c] ^ lows[d]
      high = highs[a] ^ highs[b] ^ highs[c] ^ highs[d]
    }
    for (; i < bytes.length; i += 1) {
      const a = (low ^ bytes[i]) & 255
      low = ((low >>> 8) | (high << 24)) ^ lows[a]
      high = (high >>> 8) ^ highs[a]
    }
    this.low = low
    this.high = high
    return this
  }

  /** The checksum of 32 bits as a number. */
  get sum(): number {
    return ~this.low >>> 0
  }

  /** The checksum as it lies in a file, its smallest byte first. */
  digest(): Uint8Array {
    const digest = new DataView(new ArrayBuffer(8))
    digest.setInt32(0, ~this.low, true)
    digest.setInt32(4, ~this.high, true)
    return new Uint8Array(digest.buffer, 0, this.bits / 8)
  }
}

/** The CRC-32 of bytes that are all there. */
export const crc32 = (bytes: Uint8Array): number => new Crc(32).add(bytes).sum

/** Hands on what is in a file, which has to have the length and the checksum said of it. */
export async function* checked(
  pieces: Pieces,
  size: number,
  sum: number | undefined,
): AsyncGenerator<Uint8Array> {
  const crc = new Crc(32)
  let left = size
  for await (const piece of pieces) {
    left -= piece.length
    if (left < 0) break
    crc.add(piece)
    yield piece
  }
  if (left !== 0) throw damaged('a file in it is not as long as it says')
  if (sum !== undefined && sum !== crc.sum) {
    throw damaged('the checksum of a file in it does not fit it')
  }
}
