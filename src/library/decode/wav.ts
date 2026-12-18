// Finds the samples of a WAV file and what is said of them. The chunks of one
// can come in any order, and a stream or a file over 4 GB leaves its lengths
// open, so nothing is decided before every chunk has been looked at.

import { Bytes, chunksFrom } from './bytes'
import { SoundFileError } from './error'
import { type OpenFile, type SampleLayout, checkShape, framesThere } from './pcm'
import { wavFacts } from './wav-facts'

const WHOLE = 1
const FLOAT = 3
const A_LAW = 6
const MU_LAW = 7
const EXTENSIBLE = 0xfffe
/** A length that a stream could not know, or that another chunk gives. */
const OPEN = 0xffffffff

/** The chunks that facts are read from. Of a LIST the first four letters say what it lists. */
const FACTS: ReadonlySet<string> = new Set([
  'smpl',
  'acid',
  'inst',
  'cue ',
  'bext',
  'LIST adtl',
  'LIST INFO',
])

interface WavFormat {
  channels: number
  sampleRate: number
  bits: number
  layout: SampleLayout
}

function readFormat(body: Uint8Array, little: boolean): WavFormat {
  const chunk = new Bytes(body, little)
  let tag = chunk.u16()
  const channels = chunk.u16()
  const sampleRate = chunk.u32()
  chunk.skip(4)
  const frameBytes = chunk.u16()
  const width = chunk.u16()
  let bits = width
  if (tag === EXTENSIBLE) {
    chunk.skip(2)
    // How many bits of each sample are used, which some writers leave at zero.
    bits = chunk.u16() || width
    chunk.skip(4)
    tag = chunk.u32()
  }
  checkShape('WAV', channels, sampleRate)
  const bytes = Math.ceil(width / 8)
  const layout = layoutOf(tag, width, bytes, little)
  if (!layout || bits > width) {
    throw new SoundFileError(
      'unsupported',
      `This WAV file writes its samples as format 0x${tag.toString(16).padStart(4, '0')} with ${width} bits. ` +
        'Whole numbers of 8 to 32 bits, floats of 32 and 64, A-law and mu-law are read: export it as one of these.',
    )
  }
  if (frameBytes > channels * layout.bytes) {
    throw new SoundFileError(
      'unsupported',
      `This WAV file says a sample has ${width} bits and takes ${frameBytes / channels} bytes, ` +
        'so what it holds cannot be told. Export it again as 16 or 24 bit.',
    )
  }
  return { channels, sampleRate, bits: tag === A_LAW || tag === MU_LAW ? 8 : bits, layout }
}

function layoutOf(
  tag: number,
  width: number,
  bytes: number,
  little: boolean,
): SampleLayout | undefined {
  if (tag === WHOLE && width >= 8 && width <= 32) {
    return { kind: bytes === 1 ? 'unsigned' : 'whole', bytes, little }
  }
  if (tag === FLOAT && (width === 32 || width === 64)) return { kind: 'float', bytes, little }
  if (tag === A_LAW) return { kind: 'a-law', bytes: 1, little }
  if (tag === MU_LAW) return { kind: 'mu-law', bytes: 1, little }
  return undefined
}

/**
 * Whether a chunk begins here that ends in the file. A recording that nobody
 * closed says that it has no samples, and so does one of nothing. Behind the
 * second come the chunks that say what it is of, and they are no sound.
 */
function isChunkAt(bytes: Uint8Array, at: number, fileSize: number, little: boolean): boolean {
  const next = chunksFrom(bytes, at, little).next()
  return !next.done && next.value.start + next.value.size <= fileSize
}

/**
 * Reads a WAV file up to its samples and past them. `bytes` can be only its
 * start, with the size of the whole as `fileSize`.
 */
export function openWav(bytes: Uint8Array, fileSize: number): OpenFile {
  const little = bytes[3] !== 'X'.charCodeAt(0)
  const head = new Bytes(bytes, little)
  head.skip(4)
  const isClosed = 8 + head.u32() === fileSize
  let longSize: number | undefined
  let format: Uint8Array | undefined
  let data: { start: number; size: number } | undefined
  const chunks = new Map<string, Uint8Array>()
  const sizeOf = (id: string, size: number, start: number): number => {
    if (id !== 'data') return size
    // A stream leaves the long size at nothing as well.
    if (size === OPEN && longSize) return longSize
    const isOpen =
      size === OPEN || (size === 0 && !(isClosed && isChunkAt(bytes, start, fileSize, little)))
    return isOpen ? Math.max(0, fileSize - start) : size
  }
  for (const { id, start, size, body } of chunksFrom(bytes, 12, little, sizeOf)) {
    if (id === 'ds64' && body.length >= 16) {
      const sizes = new Bytes(body, little)
      sizes.skip(8)
      longSize = sizes.u64()
    } else if (id === 'fmt ') format ??= body
    else if (id === 'data') data ??= { start, size }
    else {
      const isList = id === 'LIST'
      const kind = isList ? `LIST ${String.fromCharCode(...body.subarray(0, 4))}` : id
      if (FACTS.has(kind) && !chunks.has(kind)) chunks.set(kind, isList ? body.subarray(4) : body)
    }
  }
  if (!format || !data) {
    const missing = format ? 'samples' : 'format'
    throw bytes.length < fileSize
      ? new SoundFileError(
          'cut-off',
          `The first ${bytes.length} bytes of this WAV file do not reach its ${missing}: read more of it.`,
        )
      : new SoundFileError(
          'broken',
          `This WAV file has no chunk that holds its ${missing}. Export it again.`,
        )
  }
  const { channels, sampleRate, bits, layout } = readFormat(format, little)
  const frameBytes = channels * layout.bytes
  const frames = framesThere(
    'WAV',
    Math.floor(data.size / frameBytes),
    Math.max(0, Math.floor((fileSize - data.start) / frameBytes)),
  )
  return {
    header: {
      format: 'wav',
      sampleRate,
      channels,
      frames,
      bits,
      facts: wavFacts(chunks, frames, little),
    },
    layout,
    start: data.start,
  }
}
