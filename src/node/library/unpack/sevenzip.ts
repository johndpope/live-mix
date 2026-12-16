// Unpacks .7z archives. Their files lie behind each other in parts, often all
// of them in one, and a part can only be unpacked from its beginning on. So the
// files are written in the order they lie in, while their part is unpacked, and
// the memory that takes is the window that LZMA looks back into.

import { Incoming, whole, type Pieces } from './bytes'
import { checked, crc32 } from './crc'
import { damaged } from './error'
import { type ArchiveFile } from './file'
import { inflated } from './inflate'
import { lzma2Dictionary, LzmaDecoder, lzmaShape, unlzma, unlzma2 } from './lzma'
import { noFile, type Place } from './place'
import {
  List,
  PACKED_LIST,
  readList,
  readPackedList,
  START,
  type Listed,
  type Part,
  type Step,
} from './sevenzip-list'

/** The longest list that is read, unpacked or not. It has room for some hundred thousand files. */
const LONGEST_LIST = 2 ** 26

// What Windows says of a file. The last says that the upper half is the mode that Unix gives it.
const IS_LINK = 0x400
const HAS_MODE = 0x8000

const isShort = (): Error => damaged('a part of it ends before it should')

/** Unpacks a .7z archive. */
export async function un7z(archive: ArchiveFile, place: Place): Promise<void> {
  const parts = new Parts(archive)
  const files = await readFiles(archive, parts, place)
  // What is left out is unpacked too when something behind it is not, so it counts.
  const sizes = files.map(({ content }) => content?.size ?? 0)
  place.refuseOver(sizes.reduce((sum, size) => sum + size, 0))

  let open: { readonly part: Part; readonly bytes: Incoming } | undefined
  for (const file of files) {
    await archive.pause()
    const { name, content } = file
    const why = whyLeft(file)
    if (!content) {
      if (why !== undefined) place.leave(name, why)
      else if (file.isFolder) await place.folder(name)
      else await place.file(name, archive.pieces(0, 0))
      continue
    }
    if (open?.part !== content.part) {
      open = { part: content.part, bytes: new Incoming(parts.unpack(content.part), isShort) }
    }
    const { bytes } = open
    const { size, sum } = content
    const end = bytes.taken + size
    if (why === undefined) await place.file(name, checked(bytes.part(size), size, sum))
    else place.leave(name, why)
    await bytes.skipTo(end)
  }
}

/** Reads the list of files, for which the first bytes say where it is. It can be packed itself. */
async function readFiles(archive: ArchiveFile, parts: Parts, place: Place): Promise<Listed[]> {
  const start = await archive.read(0, START)
  if (start[6] !== 0 || whole(start, 8, 4) !== crc32(start.subarray(12))) {
    throw damaged('it does not begin as a .7z file does')
  }
  const size = whole(start, 20, 8)
  if (size === 0) return []
  refuseLong(size)
  const list = await archive.read(START + whole(start, 12, 8), size)
  if (crc32(list) !== whole(start, 28, 4)) throw damaged('the checksum of its list does not fit it')
  if (list[0] !== PACKED_LIST) return readList(new List(list, place, archive))

  const part = await readPackedList(new List(list.subarray(1), place, archive))
  refuseLong(part.size)
  const bytes = new Incoming(checked(parts.unpack(part), part.size, part.sum), isShort)
  // The list is taken out of the window, since the parts it tells of are unpacked in that one next.
  const unpacked = new Uint8Array(await bytes.exactly(part.size))
  // What is wrong with its checksum is said behind its end.
  if (!(await bytes.ended())) throw damaged('its list of files is longer than it says')
  return readList(new List(unpacked, place, archive))
}

function refuseLong(size: number): void {
  if (size > LONGEST_LIST) throw damaged('its list of files is longer than any list')
}

/** Why there is no file to be made of something. */
function whyLeft({ attributes }: Listed): string | undefined {
  if (attributes & IS_LINK) return 'it is a symbolic link'
  return attributes & HAS_MODE ? noFile(attributes >>> 16) : undefined
}

/** Unpacks the parts of an archive, one after another and in one window. */
class Parts {
  private decoder: LzmaDecoder | undefined

  constructor(private readonly archive: ArchiveFile) {}

  /** What is in a part. Only one can be unpacked at a time. */
  unpack({ at, packed, steps }: Part): Pieces {
    if (!(at + packed <= this.archive.size)) throw damaged('a part of it is not where it says')
    let pieces: Pieces = this.archive.pieces(at, at + packed)
    for (const step of steps) pieces = this.through(step, pieces)
    return this.archive.paced(pieces)
  }

  private through({ way, settings, size }: Step, pieces: Pieces): Pieces {
    switch (way) {
      case 'copy':
        return pieces
      case 'deflate':
        return inflated(pieces)
      case 'delta':
        return undelta(pieces, settings[0] + 1)
      case 'LZMA': {
        const decoder = this.lookingBack(whole(settings, 1, 4), size)
        return unlzma(new Incoming(pieces, isShort), decoder, lzmaShape(settings[0]), size)
      }
      case 'LZMA2': {
        const decoder = this.lookingBack(lzma2Dictionary(settings[0]), size)
        return unlzma2(new Incoming(pieces, isShort), decoder)
      }
    }
  }

  /** A decoder for `size` bytes. The last one is used again when it looks back far enough. */
  private lookingBack(dictionary: number, size: number): LzmaDecoder {
    const reach = Math.min(dictionary, size)
    if (!this.decoder || this.decoder.reach < reach) this.decoder = new LzmaDecoder(reach)
    return this.decoder
  }
}

/**
 * Adds each byte to the one `distance` before it. Sound packs better as what
 * changes from one frame to the next.
 */
async function* undelta(pieces: Pieces, distance: number): AsyncGenerator<Uint8Array> {
  let before = new Uint8Array(distance)
  for await (const piece of pieces) {
    // The last bytes that came out, and behind them those that come out next.
    const bytes = new Uint8Array(distance + piece.length)
    bytes.set(before)
    for (let i = 0; i < piece.length; i += 1) bytes[distance + i] = piece[i] + bytes[i]
    yield bytes.subarray(distance)
    before = bytes.subarray(piece.length)
  }
}
