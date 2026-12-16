// Reads tar archives: for each file a header of 512 bytes and what is in the
// file, filled up with zeros to a multiple of 512. A header of zeros ends it.
// It is read as it comes, so no more than a piece of it is ever in memory.
//
// The header has room for a name of 100 bytes. A longer one has its beginning
// in another field, or comes in an entry of its own before the file, of which
// there are two kinds.

import { isUtf8 } from 'node:buffer'

import { asText, Incoming, type Pieces } from './bytes'
import { damaged } from './error'
import { type Place } from './place'

const BLOCK = 512
/** The most that is read of an entry about the next one. No name is nearly as long. */
const LONGEST_SAYING = 2 ** 20

/** What has only a header, by the letter for its kind. */
const NO_FILE: Readonly<Record<string, string | undefined>> = {
  1: 'it is a hard link',
  2: 'it is a symbolic link',
  3: 'it is a device',
  4: 'it is a device',
  6: 'it is a pipe',
}
const HAS_HOLES = 'it is a file with holes in it'

/** What was said of the next entry before it came. */
interface Said {
  name?: string
  size?: number
  hasHoles?: boolean
}

/** Unpacks a tar archive. */
export async function untar(pieces: Pieces, place: Place): Promise<void> {
  const bytes = new Incoming(within(pieces, place))
  let said: Said = {}
  for (;;) {
    const header = await bytes.exactly(BLOCK)
    if (header.every((byte) => byte === 0)) break
    checkSum(header, bytes.taken === BLOCK)
    const type = String.fromCharCode(header[156])
    const name = said.name ?? nameIn(header)

    const noFile = NO_FILE[type]
    if (noFile !== undefined || type === '5') {
      if (noFile !== undefined) place.leave(name, noFile)
      else await place.folder(name)
      said = {}
      continue
    }
    const saysMore = 'LKxg'.includes(type)
    const size = (saysMore ? undefined : said.size) ?? sizeIn(header.subarray(124, 136))
    // Where the holes of a file are can go on in blocks of their own, which the size leaves out.
    let goesOn = type === 'S' && header[482] !== 0
    while (goesOn) goesOn = (await bytes.exactly(BLOCK))[504] !== 0
    const end = bytes.taken + size
    if (type === 'L') said.name = textIn(await saying(bytes, size))
    else if (type === 'x') said = { ...said, ...readPax(await saying(bytes, size)) }
    else if (!saysMore) {
      if (said.hasHoles || type === 'S') place.leave(name, HAS_HOLES)
      else if (!'07\0'.includes(type)) place.leave(name, 'it is of no kind that is read here')
      // Before there was a letter for folders, a folder was a file with this at its end.
      else if (name.endsWith('/')) await place.folder(name)
      else await place.file(name, bytes.part(size))
      said = {}
    }
    await bytes.skipTo(end + (-size & (BLOCK - 1)))
  }
  // What comes after the end is read too: what the archive is packed in has its checksum there.
  while ((await bytes.some(Infinity)).length > 0);
}

/**
 * Hands on the archive for as long as it is no longer than one with so many
 * files can be. What is left out of it is passed over and written nowhere, so
 * nothing else would find out that there is no end to it.
 */
async function* within(pieces: Pieces, place: Place): AsyncGenerator<Uint8Array> {
  // With each file come its header, two or three more for a long name, and zeros.
  let length = -(place.limits.mostFiles * 8 * BLOCK + LONGEST_SAYING)
  for await (const piece of pieces) {
    length += piece.length
    place.refuseOver(length)
    yield piece
  }
}

/** Holds a header against its checksum, for which its own field counts as eight spaces. */
function checkSum(header: Uint8Array, isFirst: boolean): void {
  let sum = 8 * 0x20
  for (let i = 0; i < BLOCK; i += 1) if (i < 148 || i >= 156) sum += header[i]
  if (sum === parseInt(asText(header.subarray(148, 156), 'latin1'), 8)) return
  if (!isFirst || markIn(header).startsWith('ustar')) {
    throw damaged('the checksum of a header does not fit it')
  }
  throw new Error(
    'What is packed in this file is not a tar archive, and nothing else is read out of such a ' +
      'file. Unpack it with another program, and name the folder that comes out of it.',
  )
}

const markIn = (header: Uint8Array): string => asText(header.subarray(257, 263), 'latin1')

function nameIn(header: Uint8Array): string {
  const name = textIn(header.subarray(0, 100))
  // In archives with another mark other things are in this field.
  const beginning = markIn(header) === 'ustar\0' ? textIn(header.subarray(345, 500)) : ''
  return beginning === '' ? name : `${beginning}/${name}`
}

/** A text up to its first null byte. Older programs wrote a byte for a letter. */
function textIn(field: Uint8Array): string {
  const end = field.indexOf(0)
  return asLetters(end < 0 ? field : field.subarray(0, end))
}

const asLetters = (bytes: Uint8Array): string => asText(bytes, isUtf8(bytes) ? 'utf8' : 'latin1')

/** A size in octal digits, or in base 256 where the highest bit is set. */
function sizeIn(field: Uint8Array): number {
  if (field[0] >= 0x80) {
    return field.subarray(1).reduce((value, byte) => value * 256 + byte, field[0] - 0x80)
  }
  const digits = textIn(field).trim()
  if (!/^[0-7]*$/.test(digits)) throw damaged('the size of a file in it is no number')
  return digits === '' ? 0 : parseInt(digits, 8)
}

/** What is in an entry that says something about the next. */
async function saying(bytes: Incoming, size: number): Promise<Uint8Array> {
  if (size > LONGEST_SAYING) throw damaged('a name in it is longer than any name')
  return bytes.exactly(size)
}

/** Reads lines such as "18 path=kick.wav", each with its whole length in front. */
function readPax(lines: Uint8Array): Said {
  const said: Said = {}
  for (let at = 0; at < lines.length;) {
    const space = lines.indexOf(0x20, at)
    const length = Number(asText(lines.subarray(at, space), 'latin1'))
    const line = lines.subarray(space + 1, at + length - 1)
    const equals = line.indexOf(0x3d)
    // One that has no space or says nothing can be as long as nothing, and would be read for ever.
    const isLine = space >= 0 && equals >= 0 && lines[at + length - 1] === 0x0a
    if (!isLine) throw damaged('what it says of a file is no list')
    at += length
    const key = asText(line.subarray(0, equals), 'latin1')
    const value = line.subarray(equals + 1)
    if (key === 'path') said.name = asLetters(value)
    else if (key === 'size') said.size = wholeOf(asText(value, 'latin1'))
    else if (key.startsWith('GNU.sparse.')) said.hasHoles = true
  }
  return said
}

function wholeOf(digits: string): number {
  if (!/^\d+$/.test(digits)) throw damaged('the size of a file in it is no number')
  return Number(digits)
}
