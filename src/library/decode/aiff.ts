// Finds the samples of an AIFF or AIFC file and reads what is said of them.
// Like WAV it is made of chunks in any order, with the high byte first
// everywhere except in the samples of one kind of AIFC.

import { type FileFacts } from '../types'
import { Bytes, chunksFrom } from './bytes'
import { SoundFileError } from './error'
import {
  type GatheredFacts,
  MOST_MARKERS,
  addFiling,
  addText,
  asBeats,
  asMeter,
  asNote,
  readText,
} from './facts'
import { type OpenFile, type SampleLayout, checkShape, framesThere } from './pcm'

const ONCE: ReadonlySet<string> = new Set(['COMM', 'MARK', 'INST', 'basc', 'cate', 'trns'])

/** How a kind of AIFC writes its samples. A plain AIFF is of the kind NONE. */
function layoutOf(kind: string, width: number): SampleLayout | undefined {
  const whole = (bytes: number, little = false): SampleLayout => ({ kind: 'whole', bytes, little })
  const fits = width >= 8 && width <= 32
  switch (kind) {
    case 'NONE':
    case 'twos':
      return fits ? whole(Math.ceil(width / 8)) : undefined
    case 'sowt':
      return fits ? whole(Math.ceil(width / 8), true) : undefined
    case 'in24':
      return whole(3)
    case 'in32':
      return whole(4)
    case 'fl32':
    case 'FL32':
      return { kind: 'float', bytes: 4, little: false }
    case 'fl64':
    case 'FL64':
      return { kind: 'float', bytes: 8, little: false }
    default:
      return undefined
  }
}

/** A number of 80 bits: a sign, a power of two, and 64 bits from the leading one down. */
function readLongFloat(chunk: Bytes): number {
  const power = chunk.u16() - 16383
  const high = chunk.u32()
  const low = chunk.u32()
  return high * 2 ** (power - 31) + low * 2 ** (power - 63)
}

/**
 * Reads an AIFF or AIFC file up to its samples and past them. `bytes` can be
 * only its start, with the size of the whole as `fileSize`.
 */
export function openAiff(bytes: Uint8Array, fileSize: number): OpenFile {
  const packed = bytes[11] === 'C'.charCodeAt(0)
  const chunks = new Map<string, Uint8Array>()
  const facts: GatheredFacts = {}
  let sound: { start: number; size: number; body: Uint8Array } | undefined
  for (const chunk of chunksFrom(bytes, 12, false)) {
    if (chunk.id === 'SSND') sound ??= chunk
    else if (chunk.id === 'NAME' || chunk.id === 'ANNO') addText(facts, readText(chunk.body))
    else if (ONCE.has(chunk.id) && !chunks.has(chunk.id)) chunks.set(chunk.id, chunk.body)
  }
  const common = chunks.get('COMM')
  if (!common || !sound) {
    const missing = common ? 'samples' : 'format'
    throw bytes.length < fileSize
      ? new SoundFileError(
          'cut-off',
          `The first ${bytes.length} bytes of this AIFF file do not reach its ${missing}: read more of it.`,
        )
      : new SoundFileError(
          'broken',
          `This AIFF file has no chunk that holds its ${missing}. Export it again.`,
        )
  }
  const head = new Bytes(common, false)
  const channels = head.u16()
  const claimed = head.u32()
  const width = head.u16()
  // Machines of the time ran at rates with a fraction. A whole number is a thousandth of a cent off.
  const sampleRate = Math.round(readLongFloat(head))
  const kind = packed ? head.tag() : 'NONE'
  checkShape('AIFF', channels, sampleRate)
  const layout = layoutOf(kind, width)
  if (!layout) {
    throw new SoundFileError(
      'unsupported',
      `This AIFF file writes its samples as ${JSON.stringify(kind)} with ${width} bits. ` +
        'Whole numbers of 8 to 32 bits and floats of 32 and 64 are read: export it as one of these.',
    )
  }
  const start = sound.start + 8 + new Bytes(sound.body, false).u32()
  const end = Math.min(fileSize, sound.start + sound.size)
  const present = Math.max(0, Math.floor((end - start) / (channels * layout.bytes)))
  const frames = framesThere('AIFF', claimed, present)
  return {
    header: {
      format: 'aiff',
      sampleRate,
      channels,
      frames,
      bits: layout.kind === 'float' ? 8 * layout.bytes : Math.min(width, 8 * layout.bytes),
      facts: aiffFacts(chunks, frames, facts),
    },
    layout,
    start,
  }
}

function aiffFacts(
  chunks: ReadonlyMap<string, Uint8Array>,
  frames: number,
  facts: GatheredFacts,
): FileFacts {
  const open = (id: string, least: number): Bytes | undefined => {
    const body = chunks.get(id)
    return body && body.length >= least ? new Bytes(body, false) : undefined
  }
  const loop = open('basc', 18)
  if (loop) readLoop(loop, facts)
  const marks = open('MARK', 2)
  const places = marks ? readMarks(marks, frames, facts) : new Map<number, number>()
  const instrument = open('INST', 14)
  if (instrument) readInstrument(instrument, places, facts)
  const filing = open('cate', 222)
  if (filing) readFiling(filing, facts)
  const hits = open('trns', 76)
  if (hits) readHits(hits, frames, facts)
  return facts
}

/** Reads the marks of a file, and answers where each is by its number. */
function readMarks(chunk: Bytes, frames: number, facts: GatheredFacts): Map<number, number> {
  const places = new Map<number, number>()
  const markers: { frame: number; name?: string }[] = []
  const count = Math.min(chunk.u16(), MOST_MARKERS)
  for (let i = 0; i < count && chunk.left >= 7; i += 1) {
    const id = chunk.u16()
    const frame = chunk.u32()
    const length = chunk.u8()
    if (chunk.left < length) break
    const name = readText(chunk.bytes(length))
    // The length and the name together take an even number of bytes.
    if (length % 2 === 0 && chunk.left > 0) chunk.skip(1)
    if (frame > frames) continue
    places.set(id, frame)
    markers.push(name ? { frame, name } : { frame })
  }
  if (markers.length > 0) facts.markers = markers.sort((a, b) => a.frame - b.frame)
  return places
}

function readInstrument(
  chunk: Bytes,
  places: ReadonlyMap<number, number>,
  facts: GatheredFacts,
): void {
  const note = asNote(chunk.u8())
  // It says how far a player has to bend the sound, which is how far it lies off its note the other way.
  const detune = chunk.i8()
  if (note !== undefined) {
    facts.rootNote = note
    if (detune !== 0) facts.fineCents = -detune
  }
  chunk.skip(6)
  const mode = chunk.u16()
  const startFrame = places.get(chunk.u16())
  const endFrame = places.get(chunk.u16())
  if (mode === 0 || startFrame === undefined || endFrame === undefined) return
  if (startFrame < endFrame) facts.loop = { startFrame, endFrame }
}

/**
 * What a loop of a music program says. Its last field says whether it is played
 * once, and is left alone: two readers of it disagree on what its values mean.
 */
function readLoop(chunk: Bytes, facts: GatheredFacts): void {
  chunk.skip(4)
  const beats = asBeats(chunk.u32())
  const root = asNote(chunk.u16())
  const scale = chunk.u16()
  const meter = asMeter(chunk.u16(), chunk.u16())
  if (beats !== undefined) facts.beats = beats
  if (meter) facts.meter = meter
  if (root === undefined) return
  facts.rootNote = root
  // Three and four stand for a sound that fits neither scale, or both.
  if (scale === 1 || scale === 2) {
    facts.key = { root: root % 12, mode: scale === 1 ? 'minor' : 'major' }
  }
}

// How the next two are laid out is known from a single file, the only one that
// was ever looked at. The words in it are those of newer loops, and its hits
// lay on an even grid over its whole length.

/** What a loop is filed under, each text in fifty bytes. The fourth one was empty. */
function readFiling(chunk: Bytes, facts: GatheredFacts): void {
  const text = (): string => readText(chunk.bytes(50))
  chunk.skip(4)
  const [category, subcategory, genre] = [text(), text(), text()]
  chunk.skip(66)
  const descriptors: string[] = []
  for (let left = chunk.u16(); left > 0 && chunk.left >= 50; left -= 1) descriptors.push(text())
  addFiling(facts, { category, subcategory, genre, descriptors })
}

/** Where a loop is hit. They join the marks of the file, if it has some. */
function readHits(chunk: Bytes, frames: number, facts: GatheredFacts): void {
  chunk.skip(72)
  const hits: { frame: number }[] = []
  const count = Math.min(chunk.u32(), MOST_MARKERS)
  for (let i = 0; i < count && chunk.left >= 24; i += 1) {
    const isHit = chunk.u16() === 1
    chunk.skip(2)
    const frame = chunk.u32()
    chunk.skip(16)
    if (isHit && frame <= frames) hits.push({ frame })
  }
  if (hits.length === 0) return
  facts.markers = [...(facts.markers ?? []), ...hits].sort((a, b) => a.frame - b.frame)
}
