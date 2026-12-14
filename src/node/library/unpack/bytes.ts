// Takes bytes out of a stream in the lengths that a format asks for, whatever
// the lengths they come in. Nothing here keeps what it has handed on, so an
// archive can be longer than the memory there is.

import { cutOff, damaged } from './error'

const NOTHING = new Uint8Array(0)

/**
 * Bytes that come in pieces. A piece holds until the next one is asked for:
 * the memory it is in may be written over then.
 */
export type Pieces = AsyncIterable<Uint8Array>

/** Bytes as the text they stand for. */
export const asText = (bytes: Uint8Array, as: 'utf8' | 'latin1' | 'utf16le'): string =>
  Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length).toString(as)

/** A number of `width` bytes, the smallest first. It is exact to 2^53, and no file is as long. */
export function whole(bytes: Uint8Array, at: number, width: number): number {
  let value = 0
  for (let i = at + width - 1; i >= at; i -= 1) value = value * 256 + bytes[i]
  return value
}

/** The front part of an archive, or its list of files, read in order and never past its end. */
export class Header {
  private at = 0

  constructor(private readonly bytes: Uint8Array) {}

  get left(): number {
    return this.bytes.length - this.at
  }

  take(count: number): Uint8Array {
    // The count can be any number that eight bytes hold.
    if (!(count <= this.left)) throw damaged('a list in it ends before it should')
    this.at += count
    return this.bytes.subarray(this.at - count, this.at)
  }

  byte(): number {
    return this.take(1)[0]
  }
}

/** A stream that is read in order. What it gives holds until it is asked again, as a piece does. */
export class Incoming {
  /** How many bytes were taken. */
  taken = 0
  private readonly pieces: AsyncIterator<Uint8Array>
  private piece: Uint8Array = NOTHING
  private at = 0

  /** `isShort` says what it means when the stream ends before what is in it. */
  constructor(
    pieces: Pieces,
    readonly isShort: () => Error = cutOff,
  ) {
    this.pieces = pieces[Symbol.asyncIterator]()
  }

  /** Whether nothing is left. */
  async ended(): Promise<boolean> {
    while (this.at === this.piece.length) {
      const next = await this.pieces.next()
      if (next.done) return true
      this.piece = next.value
      this.at = 0
    }
    return false
  }

  /** The next bytes, as many as are at hand and no more than `most`. There are none at the end. */
  async some(most: number): Promise<Uint8Array> {
    if (await this.ended()) return NOTHING
    const part = this.piece.subarray(this.at, this.at + most)
    this.at += part.length
    this.taken += part.length
    return part
  }

  /** The next `count` bytes in one piece. A stream that ends before them is refused. */
  async exactly(count: number): Promise<Uint8Array> {
    const first = await this.some(count)
    if (first.length === count) return first
    const all = new Uint8Array(count)
    let filled = 0
    for (let part = first; ; part = await this.some(count - filled)) {
      if (part.length === 0) throw this.isShort()
      all.set(part, filled)
      filled += part.length
      if (filled === count) return all
    }
  }

  /** The next `count` bytes as they come. */
  async *part(count: number): AsyncGenerator<Uint8Array> {
    for (let left = count; left > 0;) {
      const piece = await this.some(left)
      if (piece.length === 0) throw this.isShort()
      left -= piece.length
      yield piece
    }
  }

  /** Passes over bytes until `count` of them were taken in all. */
  async skipTo(count: number): Promise<void> {
    while (this.taken < count) {
      if ((await this.some(count - this.taken)).length === 0) throw this.isShort()
    }
  }
}
