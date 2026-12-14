// One file of a person's, from its bytes to what a library keeps of it, or to
// its samples. This is the work of a thread: a long file takes a second or more
// to read.

import { type PlanarAudio } from '../core/render/encode'
import { decodeSound, readSoundHeader, SoundFileError, type SoundFileReason } from './decode'
import { soundId } from './entry'
import { hearSound } from './hear'
import { type DecodedSound, type HeardSound, type SoundHeader } from './types'

/**
 * The most samples of one file in memory, those of every channel counted: half
 * a gigabyte of them. Several threads hear at once, and a small file of
 * silence can hold hours of it.
 */
const MOST_SAMPLES = 2 ** 27

export interface SoundFile {
  readonly bytes: Uint8Array
  /** A longer sound is refused. */
  readonly maxSeconds: number
}

/** Why a file could not be read: in a word, and in a sentence. */
export interface RefusedFile {
  readonly unread: SoundFileReason
  readonly said: string
}

/** What was heard in a file. */
export interface HeardFile {
  readonly id: string
  readonly header: SoundHeader
  readonly heard: HeardSound
}

/** The samples of a file. By its id whoever asked knows whether it still is the sound it was. */
export interface OpenedFile {
  readonly id: string
  readonly audio: PlanarAudio
}

/** Reads a file and hears what is in it. */
export function hearFile(file: SoundFile): HeardFile | RefusedFile {
  return reading(file, ({ audio, ...header }) => ({
    id: soundId(audio, header.sampleRate),
    header,
    heard: hearSound(audio, header.sampleRate),
  }))
}

/** Reads a file for its samples. */
export function openFile(file: SoundFile): OpenedFile | RefusedFile {
  return reading(file, ({ audio, sampleRate }) => ({
    id: soundId(audio, sampleRate),
    audio: { channels: audio, sampleRate },
  }))
}

function reading<Found>(
  { bytes, maxSeconds }: SoundFile,
  found: (sound: DecodedSound) => Found,
): Found | RefusedFile {
  try {
    const { channels, sampleRate } = readSoundHeader(bytes)
    return found(
      decodeSound(bytes, {
        maxSeconds: Math.min(maxSeconds, MOST_SAMPLES / channels / sampleRate),
      }),
    )
  } catch (error) {
    if (error instanceof SoundFileError) return { unread: error.reason, said: error.message }
    throw error
  }
}
