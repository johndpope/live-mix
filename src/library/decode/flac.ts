// Opens a FLAC file: what it says of its sound and of itself, and then its
// samples. A few bytes of FLAC can stand for hours of silence, so room is made
// as frames are read, and never for what the header says is to come.

import { type SoundHeader } from '../types'
import { Bytes } from './bytes'
import { SoundFileError } from './error'
import { type GatheredFacts, addText, readKey, readTempo, readText } from './facts'
import { FlacFrames, LONGEST_BLOCK } from './flac-frame'
import { checkShape, framesThere, inWords } from './pcm'

export interface FlacFile {
  readonly header: SoundHeader
  /** The first byte of the frames, or undefined when the part that was given ends before. */
  readonly start: number | undefined
}

const STREAM_INFO = 0
const COMMENTS = 4
/** No name of a comment that is read here is longer, so what is longer is not looked at. */
const LONGEST_NAME = 16

/**
 * Where the file itself begins: behind a tag of the kind that belongs to
 * another format, when a program has put one in front. Undefined when the tag
 * is longer than the bytes given.
 */
export function flacStart(bytes: Uint8Array): number | undefined {
  if (bytes.length < 10 || String.fromCharCode(...bytes.subarray(0, 3)) !== 'ID3') return 0
  // Its length has seven bits in each byte, and leaves out ten bytes at the front and at the back.
  const [flags, a, b, c, d] = bytes.subarray(5, 10)
  const start = 10 + ((a & 127) * 2 ** 21 + (b & 127) * 2 ** 14 + (c & 127) * 2 ** 7 + (d & 127))
  const end = start + (flags & 16 ? 10 : 0)
  return end + 4 <= bytes.length ? end : undefined
}

/**
 * Reads everything before the first frame. `bytes` can be only the start of the
 * file, with the size of the whole as `fileSize`. A stream that was never
 * finished does not say how long it is, and has 0 frames here.
 */
export function openFlac(bytes: Uint8Array, fileSize: number): FlacFile {
  const reader = new Bytes(bytes, false)
  reader.skip((flacStart(bytes) ?? 0) + 4)
  const facts: GatheredFacts = {}
  let info: Omit<SoundHeader, 'facts'> | undefined
  let start: number | undefined
  while (start === undefined && reader.left >= 4) {
    const head = reader.u32()
    const kind = (head >>> 24) & 127
    const body = reader.bytes(Math.min(head & 0xffffff, reader.left))
    const whole = body.length === (head & 0xffffff)
    if (kind === STREAM_INFO && whole) info ??= readInfo(body)
    else if (kind === COMMENTS) readComments(body, facts)
    if (head >>> 31 && whole) start = reader.at
  }
  if (!info) {
    throw new SoundFileError(
      bytes.length < fileSize ? 'cut-off' : 'broken',
      'This FLAC file does not say how its sound is written. Copy it or export it again.',
    )
  }
  refuseClaims(info, fileSize - reader.at)
  return { header: { ...info, facts }, start }
}

function readInfo(body: Uint8Array): Omit<SoundHeader, 'facts'> {
  const info = new Bytes(body, false)
  info.skip(10)
  const shape = info.u32()
  const sampleRate = shape >>> 12
  const channels = ((shape >>> 9) & 7) + 1
  const bits = ((shape >>> 4) & 31) + 1
  checkShape('FLAC', channels, sampleRate)
  if (bits < 4) {
    throw new SoundFileError(
      'broken',
      `This FLAC file says its samples have ${bits} bits, and they have at least 4.`,
    )
  }
  return {
    format: 'flac',
    sampleRate,
    channels,
    frames: (shape & 15) * 2 ** 32 + info.u32(),
    bits,
  }
}

/** Refuses a length that `size` bytes could not hold if every block were the longest and the smallest. */
function refuseClaims({ frames, channels, bits }: Omit<SoundHeader, 'facts'>, size: number): void {
  // A channel takes a byte and one sample, or 23 bits that say nothing was missed. The
  // frame takes eight bytes more.
  const smallest = 8 + Math.ceil((channels * Math.min(8 + bits, 23)) / 8)
  const most = Math.ceil(Math.max(0, size) / smallest) * LONGEST_BLOCK
  if (frames > most) {
    throw new SoundFileError(
      'cut-off',
      `This FLAC file says it holds ${inWords(frames)} frames, and the ${inWords(Math.max(0, size))} bytes ` +
        'after its header could not hold them. It was cut off: copy it or download it again.',
    )
  }
}

function readComments(body: Uint8Array, facts: GatheredFacts): void {
  const reader = new Bytes(body, true)
  if (reader.left < 4) return
  reader.skip(Math.min(reader.u32(), reader.left))
  if (reader.left < 4) return
  const count = reader.u32()
  for (let i = 0; i < count && reader.left >= 4; i += 1) {
    const length = reader.u32()
    if (length > reader.left) return
    const comment = reader.bytes(length)
    const equals = comment.subarray(0, LONGEST_NAME).indexOf('='.charCodeAt(0))
    if (equals < 1) continue
    const name = String.fromCharCode(...comment.subarray(0, equals)).toUpperCase()
    readComment(name, comment.subarray(equals + 1), facts)
  }
}

function readComment(name: string, value: Uint8Array, facts: GatheredFacts): void {
  switch (name) {
    case 'TITLE':
    case 'GENRE':
    case 'DESCRIPTION':
    case 'COMMENT':
      addText(facts, readText(value))
      break
    case 'BPM':
    case 'TEMPO': {
      const tempo = readTempo(readText(value))
      if (tempo !== undefined) facts.tempo ??= tempo
      break
    }
    case 'KEY':
    case 'INITIALKEY': {
      const key = readKey(readText(value))
      if (key) facts.key ??= key
      break
    }
    default:
      break
  }
}

/**
 * Reads the samples of a file, and refuses one that turns out to be longer than
 * `mostFrames`.
 */
export function readFlac(bytes: Uint8Array, file: FlacFile, mostFrames: number): Float32Array[] {
  const { channels, bits, frames: total, sampleRate } = file.header
  const stream = bytes.subarray(file.start ?? bytes.length)
  // Four times what the bytes would be as plain samples, which is more than music needs.
  const likely = Math.ceil((32 * stream.length) / (channels * bits))
  const room = Math.min(likely, total || mostFrames)
  let audio: Float32Array[] = Array.from({ length: channels }, () => new Float32Array(room))
  const reader = new FlacFrames(stream, { channels, bits })
  let frames = 0
  while (reader.more && (total === 0 || frames < total)) {
    let block: number
    try {
      block = reader.next()
    } catch (error) {
      // What is there counts up to the last whole frame, and whether that is enough is asked below.
      if (error instanceof SoundFileError && error.reason === 'cut-off') break
      throw error
    }
    const count = total === 0 ? block : Math.min(block, total - frames)
    const end = frames + count
    if (end > mostFrames) {
      throw new SoundFileError(
        'too-long',
        `This sound is longer than ${inWords(Math.floor(mostFrames / sampleRate))} seconds, which is the most that is read.`,
      )
    }
    if (end > audio[0].length) {
      const wanted = Math.min(mostFrames, Math.max(end, 2 * audio[0].length))
      audio = audio.map((channel) => withRoom(channel, wanted))
    }
    reader.write(audio, frames, count)
    frames = end
  }
  framesThere('FLAC', total === 0 ? frames : total, frames)
  // A copy where there is room left over, so that nobody keeps what was not needed.
  return audio.map((channel) => (channel.length === frames ? channel : channel.slice(0, frames)))
}

function withRoom(channel: Float32Array, frames: number): Float32Array {
  const wider = new Float32Array(frames)
  wider.set(channel)
  return wider
}
