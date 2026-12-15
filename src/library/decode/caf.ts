// Finds the samples of a CAF file and reads what is said of them. Its chunks
// are like those of an AIFF file with longer sizes and no padding, as Apple's
// page on the format has them. The samples lie open or are packed. Of packed
// ones the file says how many frames are the sound's own, and that is all that
// is read of them here.
//
// Apple's loops are packed ones, and what makes them loops is in two chunks
// behind the samples that the page does not describe: what each is filed under,
// and where it is hit. How those are laid out was learned by looking at loops.

import { type FileFacts, type SoundFormat, type SoundHeader } from '../types'
import { Bytes, type Chunk } from './bytes'
import { SoundFileError } from './error'
import {
  type GatheredFacts,
  MOST_MARKERS,
  addFiling,
  asBeats,
  asMeter,
  readKey,
  readText,
} from './facts'
import { type OpenFile, type SampleLayout, checkShape, framesThere } from './pcm'

/** What a file says of itself whose samples are packed in a way that is not unpacked here. */
export interface PackedSound {
  readonly format: SoundFormat
  readonly channels: number
  readonly sampleRate: number
  /** The frames of the sound itself. A decoder can give others before and behind them. */
  readonly frames: number
  readonly before: number
  readonly behind: number
  readonly facts: FileFacts
}

/** A CAF file: where its samples lie open, or what it says of them where they are packed. */
export type CafFile =
  | { readonly header: SoundHeader; readonly lies: OpenFile }
  | { readonly header: SoundHeader; readonly packed: PackedSound; readonly kind: string }

/** The kind of samples that lie open, and what its flags say of them. */
const LYING_OPEN = 'lpcm'
const FLOAT = 1
const LITTLE = 2
/** Either half of a size that was never set. */
const OPEN = 0xffffffff

/** The ids in front of the two chunks of a loop. */
const LOOP_TAGS = '29819273b5bf4aefb78d62d1ef90bb2c'
const LOOP_HITS = '0352811b9d5d42e1882d6af61a6b330c'

// A loop has eight of these. A file made to be large has no more of them read.
const MOST_TAGS = 100

interface CafFormat {
  readonly sampleRate: number
  readonly kind: string
  readonly flags: number
  readonly packetBytes: number
  readonly packetFrames: number
  readonly channels: number
  readonly bits: number
}

/** The chunks of a file, one by one, as `chunksFrom` gives those with short sizes. */
function* cafChunks(data: Uint8Array, fileSize: number): Generator<Chunk> {
  const bytes = new Bytes(data, false)
  bytes.skip(8)
  while (bytes.left >= 12) {
    const id = bytes.tag()
    const [high, low] = [bytes.u32(), bytes.u32()]
    if (!/^[ -~]{4}$/.test(id)) return
    const start = bytes.at
    // Samples whose size was never set go on to the end of the file.
    const isOpen = high === OPEN && low === OPEN
    const size = isOpen ? Math.max(0, fileSize - start) : high * 2 ** 32 + low
    yield { id, start, size, body: data.subarray(start, start + size) }
    bytes.at = Math.min(data.length, start + size)
  }
}

function readFormat(body: Uint8Array): CafFormat {
  const chunk = new Bytes(body, false)
  chunk.skip(8)
  const format = {
    sampleRate: Math.round(new DataView(body.buffer, body.byteOffset).getFloat64(0)),
    kind: chunk.tag(),
    flags: chunk.u32(),
    packetBytes: chunk.u32(),
    packetFrames: chunk.u32(),
    channels: chunk.u32(),
    bits: chunk.u32(),
  }
  checkShape('CAF', format.channels, format.sampleRate)
  return format
}

/** How samples that lie open are written. Fewer bits than their bytes hold are the top ones of those. */
function layoutOf({ flags, packetBytes, packetFrames, channels, bits }: CafFormat): SampleLayout {
  const bytes = packetBytes / channels
  const little = (flags & LITTLE) !== 0
  if (packetFrames === 1 && Number.isInteger(bytes) && bits <= 8 * bytes) {
    if ((flags & FLOAT) !== 0) {
      if (bits === 8 * bytes && (bits === 32 || bits === 64))
        return { kind: 'float', bytes, little }
    } else if (bits >= 8 && bytes <= 4) return { kind: 'whole', bytes, little }
  }
  throw new SoundFileError(
    'unsupported',
    `This CAF file writes its samples as ${(flags & FLOAT) !== 0 ? 'floats' : 'whole numbers'} of ${bits} bits ` +
      `with ${packetBytes} bytes for ${packetFrames} frames of ${channels} channels. ` +
      'Whole numbers of 8 to 32 bits and floats of 32 and 64 are read: export it as one of these.',
  )
}

/**
 * Reads a CAF file up to its samples and past them. `bytes` can be only its
 * start, with the size of the whole as `fileSize`.
 */
export function openCaf(bytes: Uint8Array, fileSize: number): CafFile {
  const head = new Bytes(bytes, false)
  head.skip(4)
  const version = head.u16()
  if (version !== 1) {
    throw new SoundFileError(
      'unsupported',
      `This CAF file is of version ${version} of its format, and 1 is the one that is read.`,
    )
  }
  let description: Uint8Array | undefined
  let table: Uint8Array | undefined
  let data: Chunk | undefined
  const own = new Map<string, Uint8Array>()
  for (const chunk of cafChunks(bytes, fileSize)) {
    const { id, body } = chunk
    if (id === 'desc' && body.length >= 32) description ??= body
    else if (id === 'pakt' && body.length >= 24) table ??= body
    else if (id === 'data') data ??= chunk
    else if (id === 'uuid') {
      const whose = Array.from(body.subarray(0, 16), (each) => each.toString(16).padStart(2, '0'))
      const name = whose.join('')
      const isRead = name === LOOP_TAGS || name === LOOP_HITS
      if (isRead && !own.has(name)) own.set(name, body.subarray(16))
    }
  }
  if (!description) throw without('format', bytes.length, fileSize)
  const format = readFormat(description)
  const { sampleRate, channels, kind } = format
  if (kind !== LYING_OPEN) {
    const { frames, before, behind } = framesOf(format, table, data)
    const facts = loopFacts(own, frames)
    const header: SoundHeader = { format: 'caf', sampleRate, channels, frames, bits: 0, facts }
    const packed: PackedSound = {
      format: 'caf',
      channels,
      sampleRate,
      frames,
      before,
      behind,
      facts,
    }
    return { header, packed, kind }
  }
  if (!data) throw without('samples', bytes.length, fileSize)
  const layout = layoutOf(format)
  const frameBytes = channels * layout.bytes
  // In front of the samples is a count of how often they were changed.
  const start = data.start + 4
  const end = Math.min(fileSize, data.start + data.size)
  const framesIn = (length: number) => Math.max(0, Math.floor(length / frameBytes))
  const frames = framesThere('CAF', framesIn(data.size - 4), framesIn(end - start))
  const facts = loopFacts(own, frames)
  const { bits } = format
  const header: SoundHeader = { format: 'caf', sampleRate, channels, frames, bits, facts }
  return { header, lies: { header, layout, start } }
}

function without(missing: string, length: number, fileSize: number): SoundFileError {
  return length < fileSize
    ? new SoundFileError(
        'cut-off',
        `The first ${length} bytes of this CAF file do not reach its ${missing}: read more of it.`,
      )
    : new SoundFileError(
        'broken',
        `This CAF file has no chunk that holds its ${missing}. Export it again.`,
      )
}

/**
 * How many frames packed samples hold, and how many more come out of them. A
 * table says it, or the size of the samples where every packet takes the same.
 * 0 where neither was found.
 */
function framesOf(
  { packetBytes, packetFrames }: CafFormat,
  table: Uint8Array | undefined,
  data: Chunk | undefined,
): Pick<PackedSound, 'frames' | 'before' | 'behind'> {
  if (table) {
    const chunk = new Bytes(table, false)
    chunk.skip(8)
    const [frames, before, behind] = [chunk.u64(), chunk.u32(), chunk.u32()]
    // All three have a sign, and none of them can be under nothing.
    if (frames < 2 ** 63 && before < 2 ** 31 && behind < 2 ** 31) return { frames, before, behind }
  }
  const packets =
    data && packetBytes > 0 ? Math.max(0, Math.floor((data.size - 4) / packetBytes)) : 0
  return { frames: packets * packetFrames, before: 0, behind: 0 }
}

// --- What makes it a loop -----------------------------------------------------------------------

function loopFacts(own: ReadonlyMap<string, Uint8Array>, frames: number): FileFacts {
  const facts: GatheredFacts = {}
  const tags = own.get(LOOP_TAGS)
  if (tags) readTags(tags, facts)
  const hits = own.get(LOOP_HITS)
  if (hits) readHits(hits, frames, facts)
  return facts
}

/** The pairs of a name and a text in a list, each text with a zero byte behind it, as far as they are whole. */
function pairsOf(body: Uint8Array): ReadonlyMap<string, string> {
  const pairs = new Map<string, string>()
  if (body.length < 4) return pairs
  const count = Math.min(new Bytes(body, false).u32(), MOST_TAGS)
  let at = 4
  const next = (): string | undefined => {
    const end = body.indexOf(0, at)
    if (end < 0) return undefined
    const text = readText(body.subarray(at, end))
    at = end + 1
    return text
  }
  for (let i = 0; i < count; i += 1) {
    const name = next()
    const text = next()
    if (name === undefined || text === undefined) break
    pairs.set(name, text)
  }
  return pairs
}

/**
 * What a loop is filed under. Its tempo is not there: it follows from its beats
 * and its length. Nor is it said outright that it goes round, and each of those
 * that were seen with its beats counted does.
 */
function readTags(body: Uint8Array, facts: GatheredFacts): void {
  const tags = pairsOf(body)
  const read = (name: string): string => tags.get(name) ?? ''
  addFiling(facts, {
    category: read('category'),
    subcategory: read('subcategory'),
    genre: read('genre'),
    descriptors: read('descriptors')
      .split(',')
      .map((word) => word.trim()),
  })
  const count = /^\d+$/.exec(read('beat count'))
  const beats = count ? asBeats(Number(count[0])) : undefined
  const [, upper, lower] = /^(\d+)\/(\d+)$/.exec(read('time signature')) ?? []
  const meter = asMeter(Number(upper), Number(lower))
  // The note alone is there as well where a loop fits both, or neither.
  const mode = read('key type')
  const isSaid = mode === 'major' || mode === 'minor'
  const key = isSaid ? readKey(`${read('key signature')} ${mode}`) : undefined
  if (beats !== undefined) {
    facts.beats = beats
    facts.oneShot = false
  }
  if (meter) facts.meter = meter
  if (key) facts.key = key
}

/**
 * Where a loop is hit, in frames from the first of its own: those that a decoder
 * gives before that are left out already. In order, and the last one can stand
 * at the very end.
 */
function readHits(body: Uint8Array, frames: number, facts: GatheredFacts): void {
  const chunk = new Bytes(body, false)
  if (chunk.left < 20) return
  chunk.skip(16)
  const markers: { frame: number }[] = []
  const count = Math.min(chunk.u32(), MOST_MARKERS)
  for (let i = 0; i < count && chunk.left >= 12; i += 1) {
    // Each that was seen has a one here, and what another number means nobody knows.
    const isHit = chunk.u16() === 1
    chunk.skip(2)
    const frame = chunk.u64()
    if (isHit && frame <= frames) markers.push({ frame })
  }
  if (markers.length > 0) facts.markers = markers.sort((a, b) => a.frame - b.frame)
}
