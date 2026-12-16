// Samples that lie open in a file, one after another, as WAV and AIFF keep
// them: how many there really are, and how each is read.

import { type SoundHeader, type SoundStretch } from '../types'
import { SoundFileError } from './error'

/** How one sample is written. */
export interface SampleLayout {
  readonly kind: 'whole' | 'unsigned' | 'float' | 'a-law' | 'mu-law'
  readonly bytes: number
  readonly little: boolean
}

/** A file whose samples lie open: what it says, and where they are. */
export interface OpenFile {
  readonly header: SoundHeader
  readonly layout: SampleLayout
  /** The first byte of the samples. */
  readonly start: number
}

const MOST_CHANNELS = 32
// A copy that missed its last block is worth reading. One that missed more has lost its tail.
const MOST_MISSING = 0.005

export const inWords = (count: number): string => count.toLocaleString('en-US')

/**
 * How many frames to read of a file that claims `claimed` and has `present`:
 * a file that lacks one frame or half a percent is read as far as it goes, and
 * one that lacks more is refused.
 */
export function framesThere(format: string, claimed: number, present: number): number {
  const missing = claimed - present
  if (missing > 1 && missing > claimed * MOST_MISSING) {
    throw new SoundFileError(
      'cut-off',
      `This ${format} file says it holds ${inWords(claimed)} frames and has ${inWords(present)} of them. ` +
        'It was cut off: copy it or export it again.',
    )
  }
  const frames = Math.min(claimed, present)
  if (frames < 1) {
    throw new SoundFileError(
      'empty',
      `This ${format} file has a header and no samples after it, so there is nothing to hear.`,
    )
  }
  return frames
}

/** The frames of a stretch that a sound of so many has: one that goes on past its end stops there. */
export function partOf(
  frames: number,
  { from, to }: SoundStretch,
): { readonly from: number; readonly frames: number } {
  const end = Math.min(to, frames)
  if (!(from >= 0 && from < end)) {
    throw new SoundFileError(
      'broken',
      `The frames from ${inWords(from)} to ${inWords(to)} are asked for, and this file has ${inWords(frames)}.`,
    )
  }
  return { from, frames: end - from }
}

/** Where the bytes of a stretch of a file lie in it, and how they are read without the rest of the file. */
export function stretchOf(
  { header, layout, start }: OpenFile,
  stretch: SoundStretch,
): { readonly at: number; readonly bytes: number; readonly file: OpenFile } {
  const { from, frames } = partOf(header.frames, stretch)
  const frameBytes = header.channels * layout.bytes
  return {
    ...{ at: start + from * frameBytes, bytes: frames * frameBytes },
    // What the file says of itself it says of all that is in it.
    file: { header: { ...header, frames, facts: {} }, layout, start: 0 },
  }
}

/** Refuses a count of channels or a rate that no sound has. */
export function checkShape(format: string, channels: number, sampleRate: number): void {
  if (channels < 1) {
    throw new SoundFileError('broken', `This ${format} file says it has no channels.`)
  }
  if (channels > MOST_CHANNELS) {
    throw new SoundFileError(
      'unsupported',
      `This ${format} file has ${inWords(channels)} channels, and at most ${MOST_CHANNELS} are read.`,
    )
  }
  if (!(sampleRate >= 1000 && sampleRate < 2 ** 20)) {
    // Damage can leave what is no number at all, or is one of three hundred digits.
    const rate = Math.abs(sampleRate) < 2 ** 32 ? inWords(sampleRate) : 'no sensible number of'
    throw new SoundFileError(
      'broken',
      `This ${format} file says it runs at ${rate} frames a second, and from 1,000 to 1,048,575 are read.`,
    )
  }
}

// ITU-T G.711. Each code is a sign, three bits that say which of eight ranges
// the sample is in, and four that say where in that range.

function muLaw(code: number): number {
  const bits = ~code & 0xff
  const size = (((bits & 0x0f) * 8 + 132) << ((bits >> 4) & 7)) - 132
  return bits & 0x80 ? 0 - size : size
}

function aLaw(code: number): number {
  const bits = code ^ 0x55
  const range = (bits >> 4) & 7
  const step = (bits & 0x0f) * 16 + 8
  const size = range === 0 ? step : (step + 256) << (range - 1)
  return bits & 0x80 ? size : -size
}

/** Reads the samples of a file, one array for each channel. */
export function readSamples(data: Uint8Array, file: OpenFile): Float32Array[] {
  const { layout, start } = file
  const { channels, frames } = file.header
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const law =
    layout.kind === 'a-law' || layout.kind === 'mu-law'
      ? Float32Array.from({ length: 256 }, (_, code) =>
          layout.kind === 'a-law' ? aLaw(code) / 32768 : muLaw(code) / 32768,
        )
      : undefined
  return Array.from({ length: channels }, (_, channel) => {
    const out = new Float32Array(frames)
    const first = start + channel * layout.bytes
    const stride = channels * layout.bytes
    if (law) readLaw(data, first, stride, law, out)
    else if (layout.kind === 'float') readFloats(view, first, stride, layout, out)
    else readWhole(data, first, stride, layout, out)
    return out
  })
}

function readLaw(
  data: Uint8Array,
  first: number,
  stride: number,
  law: Float32Array,
  out: Float32Array,
): void {
  for (let i = 0, at = first; i < out.length; i += 1, at += stride) out[i] = law[data[at]]
}

function readFloats(
  view: DataView,
  first: number,
  stride: number,
  layout: SampleLayout,
  out: Float32Array,
): void {
  for (let i = 0, at = first; i < out.length; i += 1, at += stride) {
    const sample = Math.fround(
      layout.bytes === 4 ? view.getFloat32(at, layout.little) : view.getFloat64(at, layout.little),
    )
    // One sample that is no number would turn every sum over the sound into none.
    out[i] = Number.isFinite(sample) ? sample : 0
  }
}

function readWhole(
  data: Uint8Array,
  first: number,
  stride: number,
  layout: SampleLayout,
  out: Float32Array,
): void {
  const { bytes, little } = layout
  // Every depth is brought to the top of 32 bits, where full scale is the same
  // for all. That also puts right what lies at the top of a wider container,
  // such as twenty bits in three bytes.
  const top = little ? bytes - 1 : 0
  const down = little ? -1 : 1
  const flip = layout.kind === 'unsigned' ? 0x80000000 : 0
  for (let i = 0, at = first + top; i < out.length; i += 1, at += stride) {
    let sample = data[at] << 24
    if (bytes > 1) sample |= data[at + down] << 16
    if (bytes > 2) sample |= data[at + 2 * down] << 8
    if (bytes > 3) sample |= data[at + 3 * down]
    out[i] = (sample ^ flip) / 2 ** 31
  }
}
