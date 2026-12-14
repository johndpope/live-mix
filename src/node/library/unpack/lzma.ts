// Unpacks LZMA, which most .7z files are packed with, and LZMA2, which is LZMA
// cut into chunks and is what .xz holds. Written from the published format.
//
// The packed stream is one long number. Each bit is told from it by the chance
// that the bit is zero, and every chance learns from the bits it was asked for.
// The bits spell symbols: one byte, or "the same as so many bytes, so far back".
// What was unpacked is kept in a window for as far as a stream may look back.
// The window is the output itself where all of it fits, and goes round where not.

import { type Incoming } from './bytes'
import { damaged } from './error'

/** What the chances of a byte go by. */
export interface LzmaShape {
  /** How many of the highest bits of the byte before it. */
  readonly lc: number
  /** How many of the lowest bits of its place. */
  readonly lp: number
  /** The same for the place of a symbol. */
  readonly pb: number
}

// The most a window may take, and the least that is made.
const MOST_WINDOW = 2 ** 28
const LEAST_WINDOW = 2 ** 12
/** How much is unpacked before it is handed on. Where nothing repeats, that takes some 3 ms. */
const PIECE = 2 ** 16
/**
 * The most bytes that one symbol can take from the packed stream: it has at most
 * 22 bits by chances, which are never under 31 in 2,048, and 26 even ones.
 */
const LONGEST_SYMBOL = 20

// Where each kind of chance lies among all of them.
const IS_MATCH = 0
const IS_REPEAT = IS_MATCH + 12 * 16
const IS_NOT_LAST = IS_REPEAT + 12
const IS_NOT_SECOND = IS_NOT_LAST + 12
const IS_FOURTH = IS_NOT_SECOND + 12
const IS_LONG = IS_FOURTH + 12
const SLOTS = IS_LONG + 12 * 16
const NEAR_BITS = SLOTS + 4 * 64
const FAR_BITS = NEAR_BITS + 128
const MATCH_LENGTH = FAR_BITS + 16
const REPEAT_LENGTH = MATCH_LENGTH + 2 + 2 * 16 * 8 + 256
const LITERALS = REPEAT_LENGTH + 2 + 2 * 16 * 8 + 256
/** How many chances each surrounding of a byte has. */
const LITERAL = 0x300

/** A chance is out of this many. All begin at a half. */
const WHOLE = 2 ** 11

/** The settings that a byte in front of a stream stands for. */
export function lzmaShape(byte: number): LzmaShape {
  if (byte >= 9 * 5 * 5) throw damaged('it has settings that no stream can have')
  return { lc: byte % 9, lp: Math.floor(byte / 9) % 5, pb: Math.floor(byte / 45) }
}

/** How far back an LZMA2 stream may look, by the byte that says it. */
export const lzma2Dictionary = (byte: number): number => (2 + (byte & 1)) * 2 ** ((byte >> 1) + 11)

/**
 * Unpacks symbol by symbol into its window. It can be used for one stream after
 * another, each of which begins with `begin`.
 */
export class LzmaDecoder {
  private readonly window: Uint8Array
  /** Where the next byte goes. */
  private at = 0
  /** Where what was not handed on yet begins. */
  private from = 0
  /**
   * Where what can be looked back to begins. It moves back by a whole window each
   * time that goes round, so `at - began` is how much was unpacked since.
   */
  private began = 0
  /** The byte before the next one. */
  private last = 0
  /** How much of a match is still to be copied, when a piece ended inside it. */
  private owed = 0

  private shape: LzmaShape = { lc: 0, lp: 0, pb: 0 }
  private chances = new Uint16Array(0)
  /** What the last symbols were, from 0 to 11: under 7 after a byte, from 7 on after a match. */
  private state = 0
  // How far back the last four matches were, less one.
  private back = 0
  private second = 0
  private third = 0
  private fourth = 0

  private input: Uint8Array = new Uint8Array(0)
  private next = 0
  private range = 0
  private code = 0

  /** Makes room to look back by `dictionary` bytes, and refuses to make more than is sensible. */
  constructor(dictionary: number) {
    if (dictionary > MOST_WINDOW) {
      throw new Error(
        `This archive asks for ${Math.round(dictionary / 2 ** 20)} MB of memory to be unpacked, ` +
          `and ${MOST_WINDOW / 2 ** 20} MB is the most it is given. ` +
          'Unpack it with another program, and name the folder that comes out of it.',
      )
    }
    this.window = new Uint8Array(Math.max(dictionary, LEAST_WINDOW))
  }

  /** How far back it can look. */
  get reach(): number {
    return this.window.length
  }

  /** How much can be unpacked before it has to be handed on. */
  get room(): number {
    return Math.min(this.window.length, this.from + PIECE) - this.at
  }

  /** Hands on what was unpacked. It holds until more is. */
  takePiece(): Uint8Array {
    const piece = this.window.subarray(this.from, this.at)
    if (this.at === this.window.length) {
      this.at = 0
      this.began -= this.window.length
    }
    this.from = this.at
    return piece
  }

  /** Begins anew: what comes next cannot look back to what was unpacked until here. */
  forget(): void {
    this.began = this.at
    this.last = 0
  }

  /** Goes by other settings from here on. */
  setShape(shape: LzmaShape): void {
    this.shape = shape
    const count = LITERALS + LITERAL * 2 ** (shape.lc + shape.lp)
    if (this.chances.length !== count) this.chances = new Uint16Array(count)
  }

  /** Forgets what was learnt. */
  unlearn(): void {
    this.chances.fill(WHOLE / 2)
    this.state = 0
    this.back = 0
    this.second = 0
    this.third = 0
    this.fourth = 0
    this.owed = 0
  }

  /** Begins to read `input`, whose first five bytes are the start of the long number. */
  begin(input: Uint8Array): void {
    if (input[0] !== 0) throw damaged('a packed part does not begin as it should')
    this.input = input
    this.range = -1
    this.code = (input[1] << 24) | (input[2] << 16) | (input[3] << 8) | input[4]
    this.next = 5
  }

  /** Puts bytes that were not packed into the window, which has to have room for them. */
  store(bytes: Uint8Array): void {
    this.window.set(bytes, this.at)
    this.at += bytes.length
    this.last = bytes[bytes.length - 1]
  }

  /**
   * Unpacks `count` bytes, or fewer when the next symbol would begin after
   * `stop` in the input. It answers with how many.
   */
  unpack(count: number, stop: number): number {
    const { at: start, began } = this
    const end = start + count
    if (this.owed > 0) this.copy(this.owed, end)
    const { lc, lp, pb } = this.shape
    const placeMask = 2 ** pb - 1
    const literalMask = 2 ** lp - 1
    while (this.at < end && this.next <= stop) {
      const { state } = this
      const place = (this.at - began) & placeMask
      if (this.bit(IS_MATCH + state * 16 + place) === 0) {
        const around = (((this.at - began) & literalMask) << lc) + (this.last >> (8 - lc))
        const chances = LITERALS + LITERAL * around
        this.put(state < 7 ? this.literal(chances) : this.literalAfterMatch(chances))
        this.state = state < 4 ? 0 : state < 10 ? state - 3 : state - 6
      } else if (this.bit(IS_REPEAT + state) === 0) this.match(place, end)
      else this.repeat(place, end)
    }
    return this.at - start
  }

  /** Reads what is left of a packed part, and answers whether that was all there is of it. */
  finish(): boolean {
    if (this.range >>> 24 === 0) this.code = (this.code << 8) | this.input[this.next++]
    return this.next === this.input.length && this.code === 0 && this.owed === 0
  }

  /** Where in the input the next byte is read. */
  get read(): number {
    return this.next
  }

  /** Goes on reading in other memory: `input` begins with what the last one had left. */
  goOn(input: Uint8Array): void {
    this.input = input
    this.next = 0
  }

  // --- Bits ------------------------------------------------------------------------------

  /** The next bit, by the chance at `i`. */
  private bit(i: number): number {
    let { range, code } = this
    if (range >>> 24 === 0) {
      range <<= 8
      code = (code << 8) | this.input[this.next++]
    }
    const chance = this.chances[i]
    const bound = Math.imul(range >>> 11, chance)
    if (code >>> 0 < bound >>> 0) {
      this.range = bound
      this.code = code
      this.chances[i] = chance + ((WHOLE - chance) >> 5)
      return 0
    }
    this.range = (range - bound) | 0
    this.code = (code - bound) | 0
    this.chances[i] = chance - (chance >> 5)
    return 1
  }

  /** A number of `bits` bits, the highest first, each by a chance that goes by the ones before. */
  private number(chances: number, bits: number): number {
    let found = 1
    for (let i = 0; i < bits; i += 1) found = (found << 1) | this.bit(chances + found)
    return found - (1 << bits)
  }

  /** The same with the lowest first. */
  private numberFromLowest(chances: number, bits: number): number {
    let found = 1
    let number = 0
    for (let i = 0; i < bits; i += 1) {
      const bit = this.bit(chances + found)
      found = (found << 1) | bit
      number |= bit << i
    }
    return number
  }

  /** A number whose bits are as likely one as zero. */
  private evenNumber(bits: number): number {
    let number = 0
    for (let i = 0; i < bits; i += 1) {
      if (this.range >>> 24 === 0) {
        this.range <<= 8
        this.code = (this.code << 8) | this.input[this.next++]
      }
      this.range >>>= 1
      number <<= 1
      if (this.code >>> 0 >= this.range >>> 0) {
        this.code = (this.code - this.range) | 0
        number |= 1
      }
    }
    return number
  }

  // --- Symbols ---------------------------------------------------------------------------

  private put(byte: number): void {
    this.window[this.at++] = byte
    this.last = byte
  }

  /**
   * One byte. Sound hardly ever repeats, so most of the time goes by here, and
   * its bits are a coin toss: a branch on each would be foreseen wrongly every
   * other time. `zero` is all ones for a zero, and takes the place of the branch.
   */
  private literal(chances: number): number {
    const { input, chances: all } = this
    let { range, code, next } = this
    let found = 1
    do {
      if (range >>> 24 === 0) {
        range <<= 8
        code = (code << 8) | input[next++]
      }
      const i = chances + found
      const chance = all[i]
      const bound = Math.imul(range >>> 11, chance)
      const rest = (code - bound) | 0
      // The carry of the subtraction: whether `code` is under `bound`, as numbers without a sign.
      const zero = ((~code & bound) | ((~code | bound) & rest)) >> 31
      code = (rest + (bound & zero)) | 0
      range = ((range - bound) & ~zero) | (bound & zero)
      // With 31 added before the shift it rounds the other way, as `WHOLE - chance` does.
      all[i] = chance - ((chance - ((WHOLE - 31) & zero)) >> 5)
      found = (found << 1) + 1 + zero
    } while (found < 0x100)
    this.range = range
    this.code = code
    this.next = next
    return found & 0xff
  }

  /**
   * One byte after a match. It is not the one that the match would have gone on
   * with, so its chances go by that one for as long as the bits are the same.
   */
  private literalAfterMatch(chances: number): number {
    const { input, chances: all, window } = this
    let { range, code, next } = this
    let other = window[this.behind()]
    let found = 1
    let same = 0x100
    do {
      if (range >>> 24 === 0) {
        range <<= 8
        code = (code << 8) | input[next++]
      }
      other <<= 1
      const otherBit = other & same
      const i = chances + same + otherBit + found
      const chance = all[i]
      const bound = Math.imul(range >>> 11, chance)
      const rest = (code - bound) | 0
      const zero = ((~code & bound) | ((~code | bound) & rest)) >> 31
      code = (rest + (bound & zero)) | 0
      range = ((range - bound) & ~zero) | (bound & zero)
      all[i] = chance - ((chance - ((WHOLE - 31) & zero)) >> 5)
      found = (found << 1) + 1 + zero
      same &= otherBit ^ zero
    } while (found < 0x100)
    this.range = range
    this.code = code
    this.next = next
    return found & 0xff
  }

  /** A match at a new distance. */
  private match(place: number, end: number): void {
    this.fourth = this.third
    this.third = this.second
    this.second = this.back
    const length = this.length(MATCH_LENGTH, place)
    this.state = this.state < 7 ? 7 : 10
    this.back = this.distance(length)
    this.copy(length, end)
  }

  /** A match as far back as one of the last four, or one byte from as far back as the last. */
  private repeat(place: number, end: number): void {
    const { state } = this
    if (this.bit(IS_NOT_LAST + state) === 0) {
      if (this.bit(IS_LONG + state * 16 + place) === 0) {
        this.state = state < 7 ? 9 : 11
        this.copy(1, end)
        return
      }
    } else {
      let back = this.second
      if (this.bit(IS_NOT_SECOND + state) === 1) {
        back = this.third
        if (this.bit(IS_FOURTH + state) === 1) {
          back = this.fourth
          this.fourth = this.third
        }
        this.third = this.second
      }
      this.second = this.back
      this.back = back
    }
    this.state = state < 7 ? 8 : 11
    this.copy(this.length(REPEAT_LENGTH, place), end)
  }

  /** How long a match is: 2 to 273. */
  private length(chances: number, place: number): number {
    if (this.bit(chances) === 0) return 2 + this.number(chances + 2 + 8 * place, 3)
    if (this.bit(chances + 1) === 0) return 10 + this.number(chances + 130 + 8 * place, 3)
    return 18 + this.number(chances + 258, 8)
  }

  /**
   * How far back a match is, less one. A slot says its two highest bits and how
   * many are to come. The largest number there is stands for the end of a
   * stream, and is refused as any other that is too far: what a stream holds is
   * known from elsewhere, so it is never read to that mark.
   */
  private distance(length: number): number {
    const slot = this.number(SLOTS + 64 * Math.min(length - 2, 3), 6)
    if (slot < 4) return slot
    const bits = (slot >> 1) - 1
    const high = (2 | (slot & 1)) << bits
    if (slot < 14) return high + this.numberFromLowest(NEAR_BITS + high - slot, bits)
    return (high + (this.evenNumber(bits - 4) << 4) + this.numberFromLowest(FAR_BITS, 4)) | 0
  }

  /** Where in the window the byte lies that the last match looks back to. */
  private behind(): number {
    const { back, at, window } = this
    if (back >>> 0 >= Math.min(at - this.began, window.length)) {
      throw damaged('it looks back further than there is anything')
    }
    return back < at ? at - back - 1 : at - back - 1 + window.length
  }

  /** Repeats `length` bytes from where the last match looks back to, but none behind `end`. */
  private copy(length: number, end: number): void {
    const { window } = this
    let from = this.behind()
    let to = this.at
    const stop = Math.min(end, to + length)
    this.owed = length - (stop - to)
    while (to < stop) {
      window[to++] = window[from++]
      if (from === window.length) from = 0
    }
    this.at = to
    this.last = window[to - 1]
  }
}

/** The LZMA stream that `bytes` goes on with, unpacked as far as `size` bytes. */
export async function* unlzma(
  bytes: Incoming,
  decoder: LzmaDecoder,
  shape: LzmaShape,
  size: number,
): AsyncGenerator<Uint8Array> {
  decoder.forget()
  decoder.setShape(shape)
  decoder.unlearn()
  decoder.begin(await bytes.exactly(5))
  const input = new Uint8Array(PIECE)
  let filled = 0
  let more = true
  decoder.goOn(input)
  for (let left = size; left > 0;) {
    // A symbol is only begun when all of it is there.
    while (more && decoder.read > filled - LONGEST_SYMBOL) {
      input.copyWithin(0, decoder.read, filled)
      filled -= decoder.read
      decoder.goOn(input)
      const piece = await bytes.some(input.length - filled)
      more = piece.length > 0
      input.set(piece, filled)
      filled += piece.length
    }
    left -= decoder.unpack(Math.min(left, decoder.room), more ? filled - LONGEST_SYMBOL : filled)
    // Past the end it has read what is not there, and nothing it made of that is handed on.
    if (decoder.read > filled) throw bytes.isShort()
    if (left === 0 || decoder.room === 0) yield decoder.takePiece()
  }
}

/** The LZMA2 stream that `bytes` goes on with. It says where it ends, and no more is taken. */
export async function* unlzma2(bytes: Incoming, decoder: LzmaDecoder): AsyncGenerator<Uint8Array> {
  let begun = false
  let shaped = false
  for (;;) {
    const [kind] = await bytes.exactly(1)
    if (kind === 0) break
    const packed = kind >= 0x80
    if (kind === 1 || kind >= 0xe0) {
      decoder.forget()
      begun = true
      shaped = false
    }
    if (!begun || (!packed && kind > 2)) throw damaged('a part of it is of no kind that there is')
    const [a, b] = await bytes.exactly(2)
    let left = 1 + (a << 8) + b
    if (!packed) {
      for await (const piece of bytes.part(left)) {
        for (let at = 0; at < piece.length;) {
          const part = piece.subarray(at, at + decoder.room)
          decoder.store(part)
          at += part.length
          if (decoder.room === 0) yield decoder.takePiece()
        }
      }
      continue
    }
    left += (kind & 31) << 16
    const [c, d] = await bytes.exactly(2)
    if (kind >= 0xc0) {
      const shape = lzmaShape((await bytes.exactly(1))[0])
      if (shape.lc + shape.lp > 4) throw damaged('it has settings that no stream can have')
      decoder.setShape(shape)
      shaped = true
    }
    if (!shaped) throw damaged('a part of it does not say how it is packed')
    if (kind >= 0xa0) decoder.unlearn()
    const input = await bytes.exactly(1 + (c << 8) + d)
    decoder.begin(input)
    while (left > 0) {
      left -= decoder.unpack(Math.min(left, decoder.room), input.length)
      if (decoder.read > input.length) throw damaged('a part of it is longer than it says')
      if (decoder.room === 0) yield decoder.takePiece()
    }
    if (!decoder.finish()) throw damaged('a part of it does not end where it says')
  }
  yield decoder.takePiece()
}
