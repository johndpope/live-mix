// Reads a sound file, with no host and no disk: bytes in, samples and what the
// file says of itself out. The files are whatever a stranger put in a folder,
// so every length in one is taken as a claim and held against the bytes that
// are there before any room is made for it.

import { type DecodedSound, type SoundFormat, type SoundHeader } from '../types'
import { openAiff } from './aiff'
import { openCaf, type PackedSound } from './caf'
import { SoundFileError } from './error'
import { flacStart, openFlac, readFlac } from './flac'
import { inWords, type OpenFile, readSamples } from './pcm'
import { openWav } from './wav'

export { type PackedSound } from './caf'
export { SoundFileError, type SoundFileReason } from './error'
export { type OpenFile, stretchOf } from './pcm'

// An hour and a half in stereo, and two gigabytes once it is read.
const MOST_SAMPLES = 2 ** 29

/**
 * The most samples of one sound that a library takes, those of every channel
 * counted: half a gigabyte of them. Several threads hear at once, and a small
 * file of silence can hold hours of it.
 */
export const MOST_OF_A_SOUND = 2 ** 27

const tagAt = (bytes: Uint8Array, at: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + 4))

/** What kind of sound file begins with these bytes, or undefined when it is none read here. */
export function sniffSound(bytes: Uint8Array): SoundFormat | undefined {
  const first = tagAt(bytes, 0)
  const form = tagAt(bytes, 8)
  if (['RIFF', 'RIFX', 'RF64', 'BW64'].includes(first) && form === 'WAVE') return 'wav'
  if (first === 'FORM' && (form === 'AIFF' || form === 'AIFC')) return 'aiff'
  // Its version follows. A text about coffee begins with the same four letters.
  if (first === 'caff' && bytes[4] === 0) return 'caf'
  const start = flacStart(bytes)
  return start !== undefined && tagAt(bytes, start) === 'fLaC' ? 'flac' : undefined
}

/** A file whose header was read, and how to read the rest of it. */
interface Opened {
  readonly header: SoundHeader
  /** Where its samples are, for one that has them lie open. */
  readonly lies?: OpenFile
  readonly samples: (mostFrames: number) => Float32Array[]
}

const lyingOpen = (bytes: Uint8Array, lies: OpenFile): Opened => ({
  ...{ header: lies.header, lies },
  samples: () => readSamples(bytes, lies),
})

function open(bytes: Uint8Array, fileSize: number): Opened {
  if (bytes.length === 0) throw new SoundFileError('empty', 'This file has nothing in it.')
  switch (sniffSound(bytes)) {
    case 'wav':
      return lyingOpen(bytes, openWav(bytes, fileSize))
    case 'aiff':
      return lyingOpen(bytes, openAiff(bytes, fileSize))
    case 'flac': {
      const file = openFlac(bytes, fileSize)
      return { header: file.header, samples: (most) => readFlac(bytes, file, most) }
    }
    case 'caf': {
      const file = openCaf(bytes, fileSize)
      if ('lies' in file) return lyingOpen(bytes, file.lies)
      const { header, kind } = file
      return {
        header,
        samples: () => {
          throw new SoundFileError(
            'unsupported',
            `This CAF file has its samples packed as ${JSON.stringify(kind)}, and only those that lie open are read here. Export it as WAV.`,
          )
        },
      }
    }
    case undefined:
      throw bytes.length < fileSize && flacStart(bytes) === undefined
        ? new SoundFileError(
            'cut-off',
            `The first ${bytes.length} bytes of this file are a tag and end inside it: read more of it.`,
          )
        : new SoundFileError(
            'not-sound',
            'This file is not a WAV, AIFF, FLAC or CAF file, whatever its name says.',
          )
  }
}

/**
 * What the start of a file says of it. `bytes` can be only the first part, with
 * the size of the whole file as `fileSize`: facts that stand after the samples
 * are not in that part. `frames` is 0 where they do not say how long it is: for
 * a FLAC stream that was never finished, and for packed samples whose table of
 * frames is not in that part or is missing.
 */
export function readSoundHeader(bytes: Uint8Array, fileSize = bytes.length): SoundHeader {
  return open(bytes, fileSize).header
}

/**
 * Where the samples of a file are, told from its start as `readSoundHeader`
 * tells what it says of itself. Of one whose samples lie open a part can be read
 * without the rest. Undefined for one that has them packed.
 */
export function openSamples(bytes: Uint8Array, fileSize: number): OpenFile | undefined {
  return open(bytes, fileSize).lies
}

/**
 * What a file says of itself whose samples another program has to unpack. From
 * all the bytes of it: what makes it a loop lies behind its samples. Undefined
 * for a file that says nothing of the kind.
 */
export function packedSound(bytes: Uint8Array): PackedSound | undefined {
  if (sniffSound(bytes) !== 'caf') return undefined
  try {
    const file = openCaf(bytes, bytes.length)
    return 'packed' in file ? file.packed : undefined
  } catch (error) {
    // What is wrong with it is said by whoever is to unpack it.
    if (error instanceof SoundFileError) return undefined
    throw error
  }
}

/**
 * Reads a whole file. A sound longer than `maxSeconds` is refused and not cut
 * short, since nobody could tell half of a sound from the whole of it.
 */
export function decodeSound(
  bytes: Uint8Array,
  options: { maxSeconds?: number } = {},
): DecodedSound {
  const { header, samples } = open(bytes, bytes.length)
  const { frames, sampleRate, channels } = header
  const mostFrames = Math.floor(
    Math.min((options.maxSeconds ?? Infinity) * sampleRate, MOST_SAMPLES / channels),
  )
  if (frames > mostFrames) {
    // To the next thousandth, so that a sound a frame too long is not said to be as long as is read.
    const seconds = Math.ceil((1000 * frames) / sampleRate) / 1000
    throw new SoundFileError(
      'too-long',
      `This sound is ${inWords(seconds)} seconds long, and ` +
        `${inWords(Math.floor(mostFrames / sampleRate))} is the most that is read.`,
    )
  }
  const audio = samples(mostFrames)
  return { ...header, frames: audio[0].length, audio }
}
