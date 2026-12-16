// Writes files byte by byte, so a decoder is tested on bytes whose meaning was
// decided here and not by any writer of the package.

/** Bytes one after another, numbers in one byte order. */
export class ByteWriter {
  private readonly bytes: number[] = []

  constructor(private readonly little: boolean) {}

  get length(): number {
    return this.bytes.length
  }

  text(text: string): this {
    for (const letter of text) this.bytes.push(letter.charCodeAt(0))
    return this
  }

  raw(bytes: Iterable<number>): this {
    for (const byte of bytes) this.bytes.push(byte & 0xff)
    return this
  }

  zeros(count: number): this {
    for (let i = 0; i < count; i += 1) this.bytes.push(0)
    return this
  }

  /** A whole number of `width` bytes, negative ones as two's complement. */
  whole(value: number, width: number): this {
    let left = value < 0 ? value + 2 ** (8 * width) : value
    const bytes: number[] = []
    for (let i = 0; i < width; i += 1) {
      bytes.push(left % 256)
      left = Math.floor(left / 256)
    }
    this.bytes.push(...(this.little ? bytes : bytes.reverse()))
    return this
  }

  u16(value: number): this {
    return this.whole(value, 2)
  }

  u32(value: number): this {
    return this.whole(value, 4)
  }

  float(value: number, width: 4 | 8): this {
    const view = new DataView(new ArrayBuffer(width))
    if (width === 4) view.setFloat32(0, value, this.little)
    else view.setFloat64(0, value, this.little)
    return this.raw(new Uint8Array(view.buffer))
  }

  /** A chunk: its four letters, its length, its body, and a byte of padding after an odd one. */
  chunk(id: string, body: Uint8Array): this {
    this.text(id).u32(body.length).raw(body)
    if (body.length % 2 === 1) this.bytes.push(0)
    return this
  }

  done(): Uint8Array {
    return Uint8Array.from(this.bytes)
  }
}

export const little = (): ByteWriter => new ByteWriter(true)
export const big = (): ByteWriter => new ByteWriter(false)

/** Files put together from parts that are bytes already. */
export function joinBytes(...parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((length, part) => length + part.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

/** A sine, 0.8 at its crests, and for a second channel another one at another pitch. */
export function sines(frames: number, channels: number): Float64Array[] {
  return Array.from({ length: channels }, (_, channel) =>
    Float64Array.from(
      { length: frames },
      (_unused, i) => 0.8 * Math.sin((2 * Math.PI * (channel + 1) * 3.1 * i) / frames + channel),
    ),
  )
}

/** A sample from -1 to 1 as the nearest whole number `bits` can hold. */
export function toWhole(sample: number, bits: number): number {
  const steps = 2 ** (bits - 1)
  // Adding zero makes the negative zero that rounding can give a plain one.
  return Math.max(-steps, Math.min(steps - 1, Math.round(sample * steps))) + 0
}

/** Channels as one run of frames, each sample written by `write`. */
export function interleaved(
  writer: ByteWriter,
  channels: readonly ArrayLike<number>[],
  write: (writer: ByteWriter, sample: number) => void,
): Uint8Array {
  for (let i = 0; i < channels[0].length; i += 1) {
    for (const channel of channels) write(writer, channel[i])
  }
  return writer.done()
}
