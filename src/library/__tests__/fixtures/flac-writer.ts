// Builds FLAC streams bit by bit from the definitions in RFC 9639, so that a
// test can ask for what an encoder never chooses: a prediction of 32 samples, a
// partition without a code, a block of one sample, or a checksum that is wrong.

import { big, joinBytes, little } from './byte-writer'

/** Bits one after another, the highest of each number first. */
class BitWriter {
  private readonly bytes: number[] = []
  private used = 0

  /** A whole number of up to 36 bits, negative ones as two's complement. */
  bits(value: number, count: number): this {
    const bits = value < 0 ? value + 2 ** count : value
    for (let i = count - 1; i >= 0; i -= 1) {
      if (this.used % 8 === 0) this.bytes.push(0)
      const bit = Math.floor(bits / 2 ** i) % 2
      this.bytes[this.bytes.length - 1] |= bit << (7 - (this.used % 8))
      this.used += 1
    }
    return this
  }

  /** Zeros, and the one that ends them. */
  unary(zeros: number): this {
    for (let left = zeros; left > 0; left -= 32) this.bits(0, Math.min(32, left))
    return this.bits(1, 1)
  }

  fill(): this {
    this.used = 8 * this.bytes.length
    return this
  }

  done(): Uint8Array {
    return Uint8Array.from(this.bytes)
  }
}

/** The remainder of a message over a polynomial, one bit at a time. */
function checksum(bytes: Uint8Array, polynomial: number, width: 8 | 16): number {
  let rest = 0
  for (const byte of bytes) {
    rest ^= byte << (width - 8)
    for (let i = 0; i < 8; i += 1) {
      rest = rest & (1 << (width - 1)) ? (rest << 1) ^ polynomial : rest << 1
    }
    rest &= 2 ** width - 1
  }
  return rest
}

/** How a part of what a prediction missed is written: by a Rice parameter, or plainly in so many bits. */
export type Partition = number | { readonly plain: number }

/** What a prediction missed, in two to the power of `order` parts. */
export interface Residual {
  /** 0 for parameters of four bits, 1 for parameters of five. */
  readonly method: 0 | 1
  readonly order: number
  /** One for each part, the last of them for all that follow. */
  readonly parts: readonly Partition[]
}

/** How one channel of a block is written. */
export type Coding =
  | { readonly kind: 'constant' | 'verbatim'; readonly wasted?: number }
  | {
      readonly kind: 'fixed'
      readonly order: number
      readonly residual: Residual
      readonly wasted?: number
    }
  | {
      readonly kind: 'lpc'
      readonly coefficients: readonly number[]
      readonly precision: number
      readonly shift: number
      readonly residual: Residual
      readonly wasted?: number
    }

const FIXED: readonly (readonly number[])[] = [[], [1], [2, -1], [3, -3, 1], [4, -6, 4, -1]]

function writeResidual(
  out: BitWriter,
  samples: readonly number[],
  coefficients: readonly number[],
  shift: number,
  { method, order, parts }: Residual,
): void {
  const missed = samples.map((sample, i) => {
    let sum = 0
    if (i >= coefficients.length) {
      coefficients.forEach((weight, j) => (sum += weight * samples[i - 1 - j]))
    }
    return sample - Math.floor(sum / 2 ** shift)
  })
  out.bits(method, 2).bits(order, 4)
  const size = samples.length / 2 ** order
  for (let part = 0; part < 2 ** order; part += 1) {
    const how = parts[Math.min(part, parts.length - 1)]
    const values = missed.slice(part === 0 ? coefficients.length : part * size, (part + 1) * size)
    if (typeof how === 'object') {
      out.bits(method === 0 ? 15 : 31, method === 0 ? 4 : 5).bits(how.plain, 5)
      for (const value of values) if (how.plain > 0) out.bits(value, how.plain)
    } else {
      out.bits(how, method === 0 ? 4 : 5)
      for (const value of values) {
        const folded = value < 0 ? -2 * value - 1 : 2 * value
        out.unary(Math.floor(folded / 2 ** how)).bits(folded % 2 ** how, how)
      }
    }
  }
}

function writeSubframe(
  out: BitWriter,
  coded: readonly number[],
  depth: number,
  coding: Coding,
): void {
  const wasted = coding.wasted ?? 0
  const samples = coded.map((sample) => sample / 2 ** wasted)
  const bits = depth - wasted
  const kinds = { constant: 0, verbatim: 1, fixed: 8, lpc: 31 }
  const order =
    coding.kind === 'fixed' ? coding.order : coding.kind === 'lpc' ? coding.coefficients.length : 0
  out.bits(0, 1).bits(kinds[coding.kind] + order, 6)
  if (wasted === 0) out.bits(0, 1)
  else out.bits(1, 1).unary(wasted - 1)
  if (coding.kind === 'constant') {
    out.bits(samples[0], bits)
    return
  }
  const plain = coding.kind === 'verbatim' ? samples : samples.slice(0, order)
  for (const sample of plain) out.bits(sample, bits)
  if (coding.kind === 'fixed') {
    writeResidual(out, samples, FIXED[order], 0, coding.residual)
  } else if (coding.kind === 'lpc') {
    out.bits(coding.precision - 1, 4).bits(coding.shift, 5)
    for (const weight of coding.coefficients) out.bits(weight, coding.precision)
    writeResidual(out, samples, coding.coefficients, coding.shift, coding.residual)
  }
}

/** A frame number or a sample number, in one to seven bytes. */
function writeNumber(out: BitWriter, value: number): void {
  if (value < 128) {
    out.bits(value, 8)
    return
  }
  let more = 1
  while (value >= 2 ** (6 * more + (6 - more))) more += 1
  const top = 2 ** 8 - 2 ** (7 - more)
  out.bits(top + Math.floor(value / 2 ** (6 * more)), 8)
  for (let i = more - 1; i >= 0; i -= 1) out.bits(128 + (Math.floor(value / 2 ** (6 * i)) % 64), 8)
}

/** Which two channels a stereo block holds, when they are not left and right. */
export type Pairing = 'left-side' | 'side-right' | 'mid-side'

export interface Block {
  /** The samples of each channel, left and right even where others are written. */
  readonly channels: readonly (readonly number[])[]
  /** One for each channel, the last of them for all that follow. */
  readonly codings: readonly Coding[]
  readonly pairing?: Pairing
  /** The four bits that give the size and the rate, where a test asks for some. */
  readonly sizeCode?: number
  readonly rateCode?: number
}

function writeFrame(block: Block, bits: number, number: number, variable: boolean): Uint8Array {
  const { channels, codings, pairing, sizeCode = 7, rateCode = 0 } = block
  const size = channels[0].length
  const [left, right] = channels
  const side = (): number[] => left.map((sample, i) => sample - right[i])
  const mid = (): number[] => left.map((sample, i) => Math.floor((sample + right[i]) / 2))
  const coded =
    pairing === 'left-side'
      ? [left, side()]
      : pairing === 'side-right'
        ? [side(), right]
        : pairing === 'mid-side'
          ? [mid(), side()]
          : channels
  const assignment = pairing
    ? 8 + ['left-side', 'side-right', 'mid-side'].indexOf(pairing)
    : channels.length - 1
  const sizes: Readonly<Record<number, number>> = { 8: 1, 12: 2, 16: 4, 20: 5, 24: 6, 32: 7 }
  const out = new BitWriter()
  out
    .bits(0x3ffe, 14)
    .bits(0, 1)
    .bits(variable ? 1 : 0, 1)
  out
    .bits(sizeCode, 4)
    .bits(rateCode, 4)
    .bits(assignment, 4)
    .bits(sizes[bits] ?? 0, 3)
    .bits(0, 1)
  writeNumber(out, number)
  if (sizeCode === 6) out.bits(size - 1, 8)
  if (sizeCode === 7) out.bits(size - 1, 16)
  if (rateCode === 12) out.bits(44, 8)
  if (rateCode === 13) out.bits(44100, 16)
  if (rateCode === 14) out.bits(4410, 16)
  out.bits(checksum(out.done(), 0x07, 8), 8)
  coded.forEach((samples, channel) => {
    const isSide =
      (pairing === 'side-right' && channel === 0) ||
      ((pairing === 'left-side' || pairing === 'mid-side') && channel === 1)
    const coding = codings[Math.min(channel, codings.length - 1)]
    writeSubframe(out, samples, isSide ? bits + 1 : bits, coding)
  })
  const body = out.fill().done()
  return joinBytes(
    body,
    big()
      .u16(checksum(body, 0x8005, 16))
      .done(),
  )
}

/** A block of metadata: its kind, its length, its body. */
export function metadata(kind: number, body: Uint8Array, last = false): Uint8Array {
  return joinBytes(
    big()
      .whole((last ? 128 : 0) + kind, 1)
      .whole(body.length, 3)
      .done(),
    body,
  )
}

/** The comments of a file, each "NAME=value". */
export function comments(...texts: readonly string[]): Uint8Array {
  const out = little().u32(4).text('test').u32(texts.length)
  for (const text of texts) {
    const bytes = new TextEncoder().encode(text)
    out.u32(bytes.length).raw(bytes)
  }
  return metadata(4, out.done())
}

export interface FlacParts {
  readonly bits: number
  readonly blocks: readonly Block[]
  readonly rate?: number
  readonly channels?: number
  /** How many frames the header claims, where that is not what there is. */
  readonly total?: number
  readonly variable?: boolean
  readonly more?: readonly Uint8Array[]
}

/** A whole file: the marker, what is said of the stream, and its blocks. */
export function flacFile(parts: FlacParts): Uint8Array {
  const { bits, blocks, rate = 44100, variable = false, more = [] } = parts
  const channels = parts.channels ?? blocks[0].channels.length
  const sizes = blocks.map((block) => block.channels[0].length)
  const total = parts.total ?? sizes.reduce((sum, size) => sum + size, 0)
  const info = new BitWriter()
  info.bits(Math.max(16, Math.min(65535, ...sizes)), 16).bits(Math.max(16, ...sizes), 16)
  info
    .bits(0, 24)
    .bits(0, 24)
    .bits(rate, 20)
    .bits(channels - 1, 3)
    .bits(bits - 1, 5)
  info.bits(total, 36)
  for (let i = 0; i < 16; i += 1) info.bits(0, 8)
  let first = 0
  const frames = blocks.map((block, i) => {
    const frame = writeFrame(block, bits, variable ? first : i, variable)
    first += sizes[i]
    return frame
  })
  return joinBytes(
    big().text('fLaC').done(),
    metadata(0, info.done(), more.length === 0),
    ...more.map((block, i) =>
      i === more.length - 1 ? Uint8Array.of(block[0] | 128, ...block.subarray(1)) : block,
    ),
    ...frames,
  )
}
