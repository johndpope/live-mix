// Takes numbers and letters out of a file's bytes. Every read checks the end
// first, so a file that stops early is refused in words, and never by an error
// from the runtime deep inside a decoder.

import { SoundFileError } from './error'

/** Reads one value after another, in the byte order of its file. */
export class Bytes {
  at = 0
  private readonly view: DataView

  constructor(
    private readonly data: Uint8Array,
    private readonly little: boolean,
  ) {
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  }

  get left(): number {
    return this.data.length - this.at
  }

  private take(count: number): number {
    const at = this.at
    if (count > this.data.length - at) {
      throw new SoundFileError(
        'cut-off',
        'This sound file has a header that stops short, so its samples cannot be found. ' +
          'It was cut off or never finished: copy it or export it again.',
      )
    }
    this.at = at + count
    return at
  }

  skip(count: number): void {
    this.take(count)
  }

  u8(): number {
    return this.view.getUint8(this.take(1))
  }

  i8(): number {
    return this.view.getInt8(this.take(1))
  }

  u16(): number {
    return this.view.getUint16(this.take(2), this.little)
  }

  u32(): number {
    return this.view.getUint32(this.take(4), this.little)
  }

  f32(): number {
    return this.view.getFloat32(this.take(4), this.little)
  }

  /** 64 bits as one number, which is exact up to 2^53: longer than any file. */
  u64(): number {
    const first = this.u32()
    const second = this.u32()
    return this.little ? second * 2 ** 32 + first : first * 2 ** 32 + second
  }

  /** Four letters, as chunks and kinds are named. */
  tag(): string {
    const at = this.take(4)
    return String.fromCharCode(...this.data.subarray(at, at + 4))
  }

  bytes(count: number): Uint8Array {
    const at = this.take(count)
    return this.data.subarray(at, at + count)
  }
}

/** One of the pieces WAV and AIFF files are made of. */
export interface Chunk {
  readonly id: string
  /** Where its body begins in the file. */
  readonly start: number
  /** How long its body is, by its own word. */
  readonly size: number
  /** Its body, as far as it is there. */
  readonly body: Uint8Array
}

/**
 * The chunks of a file from `from` on, one by one, so that a file made of
 * millions of them takes no room. `sizeOf` can put right a size that the file
 * left open. The walk ends at the end of the bytes, or at an id that is not
 * four printable letters, since what follows that is no chunk.
 */
export function* chunksFrom(
  data: Uint8Array,
  from: number,
  little: boolean,
  sizeOf: (id: string, size: number, start: number) => number = (_id, size) => size,
): Generator<Chunk> {
  const bytes = new Bytes(data, little)
  bytes.at = from
  while (bytes.left >= 8) {
    const id = bytes.tag()
    if (!/^[ -~]{4}$/.test(id)) return
    const start = bytes.at + 4
    const size = sizeOf(id, bytes.u32(), start)
    yield { id, start, size, body: data.subarray(start, start + size) }
    // An odd body has a byte of padding after it that its size leaves out.
    bytes.at = Math.min(data.length, start + size + (size % 2))
  }
}
