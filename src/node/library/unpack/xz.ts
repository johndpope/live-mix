// Unpacks .xz files: streams of blocks, each of them LZMA2 with a checksum
// behind it, and after the blocks a list that says how long each was.
//
// The list says nothing that was not seen by then, so it is not read: what it
// has to be is worked out from the blocks, and the two have to be the same.

import { createHash } from 'node:crypto'

import { Header, Incoming, whole, type Pieces } from './bytes'
import { Crc, crc32 } from './crc'
import { damaged, notRead } from './error'
import { LzmaDecoder, lzma2Dictionary, unlzma2 } from './lzma'

/** The first four bytes, as one number. The other two are a letter and a zero. */
const BEGINNING = 0x587a37fd
/** More blocks than any file has. How long each of them was is kept in memory until the end. */
const MOST_BLOCKS = 2 ** 16

/** Something a block is held against at its end. */
interface Check {
  readonly size: number
  add(piece: Uint8Array): void
  digest(): Uint8Array
}

/** The checks by the number that a stream names its own with. */
const CHECKS: Readonly<Record<number, (() => Check) | undefined>> = {
  0: () => ({ size: 0, add: () => {}, digest: () => new Uint8Array(0) }),
  1: () => checkOf(4, new Crc(32)),
  4: () => checkOf(8, new Crc(64)),
  10: () => {
    const hash = createHash('sha256')
    return { size: 32, add: (piece) => void hash.update(piece), digest: () => hash.digest() }
  },
}

const checkOf = (size: number, sum: Crc): Check => ({
  size,
  add: (piece) => void sum.add(piece),
  digest: () => sum.digest(),
})

/** A filter that a block goes through before it is packed, by its number. */
function nameOfFilter(id: number): string {
  if (id === 3) return 'the delta filter'
  return id > 3 && id < 12 ? 'a filter for programs' : `a filter with the number ${id}`
}
const LZMA2 = 0x21

/** Unpacks one .xz file, or several that stand behind each other as one. */
export async function* unxz(pieces: Pieces): AsyncGenerator<Uint8Array> {
  const bytes = new Incoming(pieces)
  let decoder: LzmaDecoder | undefined
  while (!(await bytes.ended())) {
    const beginning = whole(await bytes.exactly(4), 0, 4)
    // Only zeros may stand between two streams, four at a time.
    if (beginning === 0) continue
    const flags = await startOf(bytes, beginning)
    const checkFor = CHECKS[flags[1]]
    if (!checkFor) throw damaged('its checksum is of no kind that there is')

    const blocks: number[] = []
    for (;;) {
      const [length] = await bytes.exactly(1)
      if (length === 0) break
      const block = readBlockHeader(length, await bytes.exactly(4 * length + 3))
      const window = Math.min(block.dictionary, block.size ?? Infinity)
      // A window is kept for the next block, so that a file of many small ones makes it once.
      if (!decoder || decoder.reach < window) decoder = new LzmaDecoder(window)

      const check = checkFor()
      const from = bytes.taken
      let size = 0
      for await (const piece of unlzma2(bytes, decoder)) {
        check.add(piece)
        size += piece.length
        yield piece
      }
      const packed = bytes.taken - from
      if ((block.packed ?? packed) !== packed || (block.size ?? size) !== size) {
        throw damaged('a block is not as long as it says')
      }
      await padding(bytes, packed)
      if (Buffer.compare(await bytes.exactly(check.size), check.digest()) !== 0) {
        throw damaged('the checksum of a block does not fit it')
      }
      blocks.push(4 * length + 4 + packed + check.size, size)
      if (blocks.length > 2 * MOST_BLOCKS) throw damaged('it has more blocks than any file')
    }
    await readEnd(bytes, blocks, flags)
  }
}

/** The two bytes that say what a stream has in it. `beginning` is the four in front of them. */
async function startOf(bytes: Incoming, beginning: number): Promise<Uint8Array> {
  const rest = await bytes.exactly(8)
  const flags = new Uint8Array(rest.subarray(2, 4))
  const isStream = beginning === BEGINNING && rest[0] === 0x5a && rest[1] === 0
  if (!isStream || crc32(flags) !== whole(rest, 4, 4) || flags[0] !== 0) {
    throw damaged('it does not begin, or go on, as an .xz file does')
  }
  return flags
}

/**
 * A number in a header. It has seven bits in each byte, the lowest first, and
 * every byte but the last has the highest bit set. The format stops at nine
 * bytes. One that went on for long would be no number in the end, and a block
 * of such a length would never be over.
 */
function variable(header: Header): number {
  let value = 0
  for (let scale = 1; scale < 2 ** 63; scale *= 128) {
    const byte = header.byte()
    value += (byte & 127) * scale
    if (byte < 128) return value
  }
  throw damaged('a number in a header is longer than any number')
}

/** The same number in as few bytes as it takes. */
function* asVariable(value: number): Generator<number> {
  let left = value
  for (; left >= 128; left = Math.floor(left / 128)) yield (left % 128) + 128
  yield left
}

interface BlockHeader {
  readonly dictionary: number
  readonly packed?: number
  readonly size?: number
}

/** Reads what is in front of a block: `length` is its first byte, and `rest` all the others. */
function readBlockHeader(length: number, rest: Uint8Array): BlockHeader {
  const end = rest.length - 4
  const sum = new Crc(32).add(Uint8Array.of(length)).add(rest.subarray(0, end)).sum
  if (sum !== whole(rest, end, 4)) throw damaged('the checksum of a header does not fit it')
  const header = new Header(rest.subarray(0, end))
  const flags = header.byte()
  const packed = flags & 0x40 ? variable(header) : undefined
  const size = flags & 0x80 ? variable(header) : undefined
  const filter = variable(header)
  if (filter !== LZMA2) {
    throw notRead(nameOfFilter(filter), 'LZMA2 alone')
  }
  const settings = header.take(variable(header))
  const isPadded = header.take(header.left).every((byte) => byte === 0)
  if ((flags & 0x3f) !== 0 || settings.length !== 1 || !isPadded) {
    throw damaged('a header does not say how its block is packed')
  }
  return { dictionary: lzma2Dictionary(settings[0]), packed, size }
}

/** Passes over the zeros that fill `length` bytes up to a multiple of four. */
async function padding(bytes: Incoming, length: number): Promise<void> {
  const zeros = await bytes.exactly(-length & 3)
  if (zeros.some((byte) => byte !== 0)) throw damaged('there is something between two blocks')
}

/** Reads the list of blocks, whose first byte was read, and the end of the stream. */
async function readEnd(bytes: Incoming, blocks: number[], flags: Uint8Array): Promise<void> {
  const list = [0, ...asVariable(blocks.length / 2)]
  for (const number of blocks) list.push(...asVariable(number))
  while (list.length % 4 !== 0) list.push(0)
  const seen = Uint8Array.from(list)
  const there = await bytes.exactly(seen.length - 1)
  if (Buffer.compare(there, seen.subarray(1)) !== 0) {
    throw damaged('its list of blocks is not that of the blocks in it')
  }
  if (whole(await bytes.exactly(4), 0, 4) !== crc32(seen)) {
    throw damaged('the checksum of its list of blocks does not fit it')
  }
  const end = await bytes.exactly(12)
  const isEnd =
    crc32(end.subarray(4, 10)) === whole(end, 0, 4) &&
    whole(end, 4, 4) === seen.length / 4 &&
    Buffer.compare(end.subarray(8, 10), flags) === 0 &&
    end[10] === 0x59 &&
    end[11] === 0x5a
  if (!isEnd) throw damaged('it does not end as an .xz file does')
}
