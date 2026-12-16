// Reads the frames of a FLAC stream, as RFC 9639 describes them. Each holds one
// block of every channel: a prediction of each sample from the ones before it,
// and what the prediction missed, written in as few bits as it takes.
//
// Samples are worked on as 64-bit floats. They hold every whole number the
// format can ask for exactly, 33 bits for a difference and the sums of a
// prediction, which 32-bit arithmetic does not.

import { SoundFileError } from './error'

/** What the frames of a stream have in common. */
export interface FlacShape {
  readonly channels: number
  readonly bits: number
}

/** The most samples a block can have. */
export const LONGEST_BLOCK = 65535
/** Bytes after the stream, so that reading a word at its end stays inside the memory. */
const PADDING = 8

// Codes of four bits in a frame's head that stand for a number of bytes after it.
const SIZE_IN_8_BITS = 6
const SIZE_IN_16_BITS = 7
/** What three bits say of the depth. Zero is the depth of the stream, and three is not used. */
const DEPTHS: readonly (number | undefined)[] = [0, 8, 12, undefined, 16, 20, 24, 32]

/** What is left of the checksum of a byte when `zeros` more bits follow it. */
const remainders = (zeros: number): Uint16Array =>
  Uint16Array.from({ length: 256 }, (_, byte) => {
    let rest = byte << 8
    for (let i = 0; i < 8 + zeros; i += 1) rest = rest & 0x8000 ? (rest << 1) ^ 0x8005 : rest << 1
    return rest
  })
// Two, so that a frame is gone over two bytes at a time.
const CRC = remainders(0)
const CRC_BEFORE = remainders(8)

const broken = (what: string): SoundFileError =>
  new SoundFileError('broken', `This FLAC file is damaged: ${what}. Copy it or download it again.`)

const endsInside = (): SoundFileError =>
  new SoundFileError('cut-off', 'This FLAC file ends in the middle of a frame.')

/**
 * Reads one frame after another: `next` reads it and holds it against its
 * checksum, and `write` puts it where it is wanted.
 */
export class FlacFrames {
  /** The channels of the last frame as they are coded, in whole numbers. */
  private samples: readonly Float64Array[] = []
  /** Four bits that say how the channels of the last frame belong together. */
  private assignment = 0
  private readonly data: Uint8Array
  private readonly view: DataView
  /** Where the bytes of the stream end, before the padding. */
  private readonly size: number
  /** The first byte of the frame being read. Bits are counted from there, so they stay small. */
  private base = 0
  private pos = 0
  private end = 0

  constructor(
    stream: Uint8Array,
    private readonly shape: FlacShape,
  ) {
    this.size = stream.length
    this.data = new Uint8Array(stream.length + PADDING)
    this.data.set(stream)
    this.view = new DataView(this.data.buffer)
  }

  /** Whether there are bytes left to read a frame from. */
  get more(): boolean {
    return this.base < this.size
  }

  /**
   * Reads the next frame and answers how many samples of each channel it holds.
   * It throws when the frame is damaged, and with the reason `cut-off` when the
   * bytes end inside it.
   */
  next(): number {
    const { channels, bits } = this.shape
    this.pos = 0
    // No frame comes near 128 MB, and up to there a count of its bits fits in 31 of them.
    this.end = 8 * Math.min(this.size - this.base, 2 ** 27)
    if (this.take(15) !== 0x7ffc) throw broken('a frame does not begin where the last one ended')
    this.take(1)
    const sizeCode = this.take(4)
    const rateCode = this.take(4)
    const assignment = this.take(4)
    const depth = DEPTHS[this.take(3)]
    this.take(1)
    this.skipNumber()
    const block = this.blockSize(sizeCode)
    if (rateCode === 15) throw broken('a frame has no rate')
    if (rateCode >= 12) this.take(rateCode === 12 ? 8 : 16)
    this.take(8)
    const count = assignment < 8 ? assignment + 1 : assignment < 11 ? 2 : 0
    if (count !== channels || depth === undefined || (depth !== 0 && depth !== bits)) {
      throw broken('a frame is of another shape than the file says')
    }
    if (this.samples.length === 0 || this.samples[0].length < block) {
      this.samples = Array.from({ length: channels }, () => new Float64Array(block))
    }
    for (let channel = 0; channel < channels; channel += 1) {
      // The difference of two channels needs a bit more than either of them.
      const isSide = assignment === 9 ? channel === 0 : assignment > 7 && channel === 1
      this.subframe(this.samples[channel], block, isSide ? bits + 1 : bits)
    }
    this.checkFrame()
    this.assignment = assignment
    return block
  }

  /**
   * Puts the first `count` samples of the last frame into `out` from `at` on,
   * full scale being one. A sample that its depth could not hold is refused.
   */
  write(out: readonly Float32Array[], at: number, count: number): void {
    const { assignment, samples } = this
    const full = 2 ** (this.shape.bits - 1)
    let fits = true
    const put = (to: Float32Array, i: number, sample: number): void => {
      if (!(sample >= -full && sample < full)) fits = false
      to[at + i] = sample / full
    }
    if (assignment < 8) {
      samples.forEach((from, channel) => {
        const to = out[channel]
        for (let i = 0; i < count; i += 1) put(to, i, from[i])
      })
    } else {
      const [first, second] = samples
      for (let i = 0; i < count; i += 1) {
        const a = first[i]
        const b = second[i]
        // Of left and right one is here as it is, or there is their middle without its last
        // bit, which is the same as the last bit of their difference.
        const left = assignment === 8 ? a : assignment === 9 ? a + b : a + Math.ceil(b / 2)
        put(out[0], i, left)
        put(out[1], i, assignment === 9 ? b : left - b)
      }
    }
    if (!fits) throw broken('a sample in it is louder than its depth allows')
  }

  /** Up to 32 bits as a whole number from zero up. */
  private take(count: number): number {
    if (count === 0) return 0
    const at = this.base + (this.pos >>> 3)
    const shift = this.pos & 7
    this.pos += count
    if (this.pos > this.end) throw endsInside()
    const word = (this.view.getUint32(at) << shift) >>> (32 - count)
    const missing = count + shift - 32
    return missing > 0 ? (word | (this.data[at + 4] >>> (8 - missing))) >>> 0 : word
  }

  /** Up to 33 bits as a whole number with a sign. */
  private signed(count: number): number {
    if (count > 32) return (this.take(1) ? -(2 ** 32) : 0) + this.take(32)
    const bits = this.take(count)
    return count > 0 && bits >= 2 ** (count - 1) ? bits - 2 ** count : bits
  }

  /** The zeros before the next one, which is taken too. */
  private zeros(most: number): number {
    let zeros = 0
    for (;;) {
      const word = this.view.getUint32(this.base + (this.pos >>> 3)) << (this.pos & 7)
      // The last bits of the word can be ones that were shifted in, so only 25 are looked at.
      const run = Math.min(25, Math.clz32(word))
      zeros += run
      this.pos += run
      if (zeros > most) throw broken('a number in it is larger than any sample can be')
      if (run < 25) break
      if (this.pos > this.end) throw endsInside()
    }
    this.take(1)
    return zeros
  }

  /** Passes over the number of the frame, which is written as a letter of UTF-8 is. */
  private skipNumber(): void {
    const ones = Math.clz32(~(this.take(8) << 24))
    if (ones === 1 || ones > 7) throw broken('a frame has no number')
    for (let i = 1; i < ones; i += 1) this.take(8)
  }

  private blockSize(code: number): number {
    if (code === 0) throw broken('a frame has no size')
    if (code === 1) return 192
    if (code < 6) return 576 << (code - 2)
    if (code > 7) return 256 << (code - 8)
    const size = this.take(code === SIZE_IN_8_BITS ? 8 : 16) + 1
    if (code === SIZE_IN_16_BITS && size > LONGEST_BLOCK) throw broken('a frame is too long')
    return size
  }

  private subframe(out: Float64Array, block: number, depth: number): void {
    if (this.take(1) !== 0) throw broken('a channel does not begin as it should')
    const kind = this.take(6)
    const wasted = this.take(1) ? this.zeros(depth) + 1 : 0
    const bits = depth - wasted
    if (bits < 1) throw broken('a channel has no bits')
    if (kind === 0) out.fill(this.signed(bits), 0, block)
    else if (kind === 1) for (let i = 0; i < block; i += 1) out[i] = this.signed(bits)
    else if (kind >= 8 && kind <= 12) this.fixed(out, block, bits, kind - 8)
    else if (kind >= 32) this.predicted(out, block, bits, kind - 31)
    else throw broken('a channel is written in a way the format does not have')
    if (wasted > 0) {
      const scale = 2 ** wasted
      for (let i = 0; i < block; i += 1) out[i] *= scale
    }
  }

  /** Samples predicted by a straight line or a curve through the ones before. */
  private fixed(out: Float64Array, block: number, bits: number, order: number): void {
    for (let i = 0; i < Math.min(order, block); i += 1) out[i] = this.signed(bits)
    this.residual(out, block, order)
    switch (order) {
      case 1:
        for (let i = 1; i < block; i += 1) out[i] += out[i - 1]
        break
      case 2:
        for (let i = 2; i < block; i += 1) out[i] += 2 * out[i - 1] - out[i - 2]
        break
      case 3:
        for (let i = 3; i < block; i += 1) out[i] += 3 * (out[i - 1] - out[i - 2]) + out[i - 3]
        break
      case 4:
        for (let i = 4; i < block; i += 1) {
          out[i] += 4 * (out[i - 1] + out[i - 3]) - 6 * out[i - 2] - out[i - 4]
        }
        break
      default:
        break
    }
  }

  /** Samples predicted by weights that the frame brings along. */
  private predicted(out: Float64Array, block: number, bits: number, order: number): void {
    for (let i = 0; i < Math.min(order, block); i += 1) out[i] = this.signed(bits)
    const precision = this.take(4) + 1
    const shift = this.signed(5)
    if (precision > 15 || shift < 0) throw broken('a prediction in it cannot be worked out')
    // The frame has the weight of the last sample first. They are turned round, so that
    // the sample that was only just worked out is the last to be waited for.
    const weights = Float64Array.from({ length: order }, () => this.signed(precision) * 2 ** -shift)
    weights.reverse()
    this.residual(out, block, order)
    const odd = order % 4
    for (let i = order, from = 0; i < block; i += 1, from += 1) {
      let sum = 0
      let j = 0
      for (; j < odd; j += 1) sum += weights[j] * out[from + j]
      // Four at a time takes two thirds of the time of one by one.
      for (; j < order; j += 4) {
        const at = from + j
        sum +=
          weights[j] * out[at] +
          weights[j + 1] * out[at + 1] +
          (weights[j + 2] * out[at + 2] + weights[j + 3] * out[at + 3])
      }
      out[i] += Math.floor(sum)
    }
  }

  /** What a prediction of `order` samples missed, in parts that each have a parameter. */
  private residual(out: Float64Array, block: number, order: number): void {
    const method = this.take(2)
    if (method > 1) throw broken('what a prediction missed is written in an unknown way')
    const width = method === 0 ? 4 : 5
    const parts = this.take(4)
    const size = block >>> parts
    if (size << parts !== block || size < order) throw broken('a block is cut into uneven parts')
    for (let part = 0, i = order, stop = size; part < 1 << parts; part += 1, stop += size) {
      const parameter = this.take(width)
      if (parameter === (1 << width) - 1) {
        const plain = this.take(5)
        for (; i < stop; i += 1) out[i] = this.signed(plain)
      } else this.rice(out, i, stop, parameter)
      i = stop
    }
  }

  /**
   * Numbers in Rice's code: zeros up to a one say how often two to the power of
   * `parameter` goes into each, and that many bits after it say what is left.
   * Most of the time of reading a file is spent here.
   */
  private rice(out: Float64Array, from: number, to: number, parameter: number): void {
    const { view, base, end } = this
    let pos = this.pos
    for (let i = from; i < to; i += 1) {
      const word = view.getInt32(base + (pos >>> 3)) << (pos & 7)
      const zeros = Math.clz32(word)
      const used = zeros + 1 + parameter
      let folded: number
      if (used <= 25) {
        // The one goes out at the top, and a zero comes in there, so that a shift by 31 leaves nothing.
        folded = (zeros << parameter) | ((((word << zeros) << 1) >>> 1) >>> (31 - parameter))
        pos += used
      } else {
        this.pos = pos
        // No more zeros than keep the number inside 32 bits.
        folded = this.zeros(2 ** (32 - parameter) - 1) * 2 ** parameter + this.take(parameter)
        pos = this.pos
      }
      if (pos > end) throw endsInside()
      // Even numbers stand for zero and up, odd ones for those under zero.
      out[i] = (folded >>> 1) ^ -(folded & 1)
    }
    this.pos = pos
  }

  /** Holds the frame that was read against the checksum behind it, and goes on to the next. */
  private checkFrame(): void {
    const { data } = this
    const stop = this.base + ((this.pos + 7) >>> 3)
    let rest = 0
    let at = this.base
    for (; at + 1 < stop; at += 2) {
      rest = CRC_BEFORE[(rest >>> 8) ^ data[at]] ^ CRC[(rest & 255) ^ data[at + 1]]
    }
    if (at < stop) rest = ((rest << 8) & 0xffff) ^ CRC[(rest >>> 8) ^ data[at]]
    this.pos = 8 * (stop - this.base)
    if (this.take(16) !== rest) throw broken('the checksum of a frame does not fit it')
    this.base = stop + 2
  }
}
