// Reads zip archives. The list of what is in one stands at its end, with where
// each file lies, so it is read from there. Read from the front, it would give
// files too that were taken out of it later.

import { isUtf8 } from 'node:buffer'

import { asText, Incoming, whole } from './bytes'
import { checked } from './crc'
import { cutOff, damaged, locked, notRead } from './error'
import { type ArchiveFile } from './file'
import { inflated } from './inflate'
import { noFile, type Place } from './place'

// How long each part is, without the names and notes that some have behind them.
const IN_FRONT = 30
const IN_LIST = 46
const END = 22
const LONG_END = 56
const WHERE_THAT_IS = 20
// What each begins with.
const LISTED = 0x02014b50
const THE_END = 0x06054b50
const THE_LONG_END = 0x06064b50
const THE_LONG_END_IS_AT = 0x07064b50
/** What stands in a field that has no room for its number, which is in another place then. */
const FULL = 2 ** 32 - 1

const STORED = 0
const DEFLATED = 8
const OTHER_WAYS: Readonly<Record<number, string | undefined>> = {
  9: 'Deflate64',
  12: 'bzip2',
  14: 'LZMA',
  93: 'Zstandard',
  95: 'xz',
  98: 'PPMd',
}

/** The letters for the bytes from 128 on in the code page that the first zip programs ran with. */
const OLD_LETTERS =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀' +
  'αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ '

/** Where the list of files is, and how many it has. */
interface List {
  readonly at: number
  readonly size: number
  readonly isCount: (count: number) => boolean
}

/** What the list says of a file. */
interface Listed {
  readonly name: Uint8Array
  readonly flags: number
  readonly method: number
  readonly sum: number
  readonly packed: number
  readonly size: number
  /** Where it lies, with what stands in front of it. */
  readonly at: number
  readonly mode: number
}

/** Unpacks a zip archive. */
export async function unzip(archive: ArchiveFile, place: Place): Promise<void> {
  const list = await findList(archive)
  const bytes = new Incoming(archive.pieces(list.at, list.at + list.size), () =>
    damaged('its list of files ends before it should'),
  )
  let count = 0
  for (; bytes.taken < list.size; count += 1) {
    await takeOut(archive, await readListed(bytes), place)
  }
  if (!list.isCount(count)) throw damaged('its list of files is not as long as it says')
}

/** Looks for the end, which can have a note behind it, and reads where the list is. */
async function findList(archive: ArchiveFile): Promise<List> {
  const tailAt = Math.max(0, archive.size - END - 0xffff)
  const tail = await archive.read(tailAt, archive.size - tailAt)
  const at = endIn(tail)
  const long = await findLongEnd(archive, tailAt + at)
  const list = long
    ? { count: whole(long, 32, 8), size: whole(long, 40, 8), at: whole(long, 48, 8) }
    : { count: whole(tail, at + 10, 2), size: whole(tail, at + 12, 4), at: whole(tail, at + 16, 4) }
  // Some programs write no more of the count than its field has room for.
  const isCount = (count: number) => list.count === (long ? count : count % 0x10000)
  return { at: list.at, size: list.size, isCount }
}

/**
 * Where the end begins. Its note goes up to the end of the file, which tells it
 * from a note that looks like an end itself. When none does, something follows
 * the archive, such as a line break that a server added, and the last one counts.
 */
function endIn(tail: Uint8Array): number {
  let last = -1
  for (let at = tail.length - END; at >= 0; at -= 1) {
    if (whole(tail, at, 4) !== THE_END) continue
    const behind = tail.length - at - END - whole(tail, at + 20, 2)
    if (behind === 0) return at
    if (behind > 0 && last < 0) last = at
  }
  if (last < 0) throw cutOff()
  return last
}

/** The end for numbers that have no room in the one at `endAt`, when there is such an end. */
async function findLongEnd(archive: ArchiveFile, endAt: number): Promise<Uint8Array | undefined> {
  if (endAt < WHERE_THAT_IS) return undefined
  const where = await archive.read(endAt - WHERE_THAT_IS, WHERE_THAT_IS)
  if (whole(where, 0, 4) !== THE_LONG_END_IS_AT) return undefined
  const end = await archive.read(whole(where, 8, 8), LONG_END)
  if (whole(end, 0, 4) !== THE_LONG_END) throw damaged('its end is not where it says')
  return end
}

async function readListed(bytes: Incoming): Promise<Listed> {
  const fixed = await bytes.exactly(IN_LIST)
  if (whole(fixed, 0, 4) !== LISTED) throw damaged('its list of files is none')
  const [flags, method] = [whole(fixed, 8, 2), whole(fixed, 10, 2)]
  const [sum, mode] = [whole(fixed, 16, 4), whole(fixed, 40, 2)]
  const numbers = [whole(fixed, 24, 4), whole(fixed, 20, 4), whole(fixed, 42, 4)]
  const lengths = [whole(fixed, 28, 2), whole(fixed, 30, 2), whole(fixed, 32, 2)]
  const name = new Uint8Array(await bytes.exactly(lengths[0]))
  const [size, packed, at] = withLong(numbers, await bytes.exactly(lengths[1]))
  await bytes.exactly(lengths[2])
  return { name, flags, method, sum, packed, size, at, mode }
}

/** Numbers that have no room in their fields stand behind each other in a part of their own. */
function withLong(numbers: readonly number[], extra: Uint8Array): number[] {
  if (!numbers.includes(FULL)) return [...numbers]
  let at = 0
  while (at + 4 <= extra.length && whole(extra, at, 2) !== 1) at += 4 + whole(extra, at + 2, 2)
  at += 4
  return numbers.map((number) => {
    if (number !== FULL) return number
    if (at + 8 > extra.length) throw damaged('it does not say how long a file in it is')
    at += 8
    return whole(extra, at - 8, 8)
  })
}

/** Writes one file. */
async function takeOut(archive: ArchiveFile, listed: Listed, place: Place): Promise<void> {
  const name = nameFrom(listed.name)
  const why = noFile(listed.mode)
  if (why !== undefined) {
    place.leave(name, why)
    return
  }
  if (/[/\\]$/.test(name)) {
    await place.folder(name)
    return
  }
  if (listed.flags & 1) throw locked()
  if (listed.method !== STORED && listed.method !== DEFLATED) {
    const way = OTHER_WAYS[listed.method] ?? `method ${listed.method}`
    throw notRead(way, 'what is deflated or not packed at all')
  }
  const from = await startOf(archive, listed)
  const packed = archive.pieces(from, from + listed.packed)
  const pieces = listed.method === STORED ? packed : inflated(packed)
  await place.file(name, checked(archive.paced(pieces), listed.size, listed.sum))
}

/**
 * Where the content of a file begins. Its name stands in front of it once more
 * and has to be the same there: the list has no checksum of its own, so nothing
 * else would tell that a name in it is damaged.
 */
async function startOf(archive: ArchiveFile, { at, name }: Listed): Promise<number> {
  const front = await archive.read(at, IN_FRONT + name.length)
  if (Buffer.compare(front.subarray(IN_FRONT), name) !== 0) {
    throw damaged('its list of files does not fit the files in it')
  }
  return at + front.length + whole(front, 28, 2)
}

function nameFrom(bytes: Uint8Array): string {
  if (isUtf8(bytes)) return asText(bytes, 'utf8')
  return Array.from(bytes, (byte) =>
    byte < 128 ? String.fromCharCode(byte) : OLD_LETTERS[byte - 128],
  ).join('')
}
