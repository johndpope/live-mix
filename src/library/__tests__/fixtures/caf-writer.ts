// Writes CAF files: samples that lie open in every way they can, and packed
// ones with a table of how many frames belong to the sound, with the tags and
// the hits of a loop behind them.

import { type ByteWriter, big } from './byte-writer'

/** The ids that stand before a loop's tags and before its hits. */
const TAGS = [0x29819273, 0xb5bf4aef, 0xb78d62d1, 0xef90bb2c]
const HITS = [0x0352811b, 0x9d5d42e1, 0x882d6af6, 0x1a6b330c]

type Chunk = readonly [id: string, body: Uint8Array]

export interface CafParts {
  readonly data: Uint8Array
  readonly rate?: number
  readonly channels?: number
  /** `lpcm` for samples that lie open, with 1 for floats and 2 for the low byte first. */
  readonly kind?: string
  readonly flags?: number
  readonly packetBytes?: number
  readonly packetFrames?: number
  readonly bits?: number
  /** Frames of the sound, and those a decoder gives before and behind them. */
  readonly table?: readonly [frames: number, before: number, behind: number]
  /** Leaves the length of the samples open, as a recording that goes on does. */
  readonly open?: boolean
  readonly before?: readonly Chunk[]
  readonly after?: readonly Chunk[]
}

function put(file: ByteWriter, id: string, size: number | null, body: Uint8Array): void {
  file.text(id)
  if (size === null) file.raw([255, 255, 255, 255, 255, 255, 255, 255])
  else file.whole(size, 8)
  file.raw(body)
}

/** Sixteen bits in stereo at 44,100, unless told otherwise. */
export function cafFile(parts: CafParts): Uint8Array {
  const { data, rate = 44100, channels = 2, kind = 'lpcm', flags = 0 } = parts
  const { packetBytes = 2 * channels, packetFrames = 1, bits = 16, table } = parts
  const file = big().text('caff').u16(1).u16(0)
  const head = big().float(rate, 8).text(kind).u32(flags).u32(packetBytes).u32(packetFrames)
  put(file, 'desc', 32, head.u32(channels).u32(bits).done())
  for (const [id, body] of parts.before ?? []) put(file, id, body.length, body)
  if (table) {
    const [frames, before, behind] = table
    const packets = packetFrames === 0 ? 0 : (frames + before + behind) / packetFrames
    const head = big().whole(packets, 8).whole(frames, 8).whole(before, 4).whole(behind, 4)
    put(file, 'pakt', 24, head.done())
  }
  put(file, 'data', parts.open ? null : 4 + data.length, big().u32(1).raw(data).done())
  for (const [id, body] of parts.after ?? []) put(file, id, body.length, body)
  return file.done()
}

export type LoopTag = readonly [name: string, text: string]

/** What a loop is filed under. */
export function loopTags(...pairs: readonly LoopTag[]): Chunk {
  const body = big()
  for (const part of TAGS) body.u32(part)
  body.u32(pairs.length)
  for (const pair of pairs) for (const text of pair) body.text(text).zeros(1)
  return ['uuid', body.done()]
}

/** Where a loop is hit, in frames from the first of its own. */
export function loopHits(...frames: readonly number[]): Chunk {
  const body = big()
  for (const part of HITS) body.u32(part)
  body.u32(0).u16(1).u16(0).u16(50).u16(16).u32(0).u32(frames.length)
  for (const frame of frames) body.u16(1).u16(0).whole(frame, 8)
  return ['uuid', body.done()]
}
