// One file of a person's, from its bytes to what a library keeps of it. This
// is the work of a thread: the samples are read and listened to there, and
// what comes back has none of them.

import { decodeSound, readSoundHeader, SoundFileError, type SoundFileReason } from './decode'
import { soundId } from './entry'
import { hearSound } from './hear'
import { type HeardSound, type SoundHeader } from './types'

/**
 * The most samples of one file in memory, those of every channel counted: half
 * a gigabyte of them. Several threads hear at once, and a small file of
 * silence can hold hours of it.
 */
const MOST_SAMPLES = 2 ** 27

export interface FileToHear {
  readonly bytes: Uint8Array
  /** A longer sound is refused. */
  readonly maxSeconds: number
}

/** What was found in a file, or why it could not be read: in a word, and in a sentence. */
export type HeardFile =
  | { readonly id: string; readonly header: SoundHeader; readonly heard: HeardSound }
  | { readonly unread: SoundFileReason; readonly said: string }

/** Reads a file and hears what is in it. */
export function hearFile({ bytes, maxSeconds }: FileToHear): HeardFile {
  try {
    const { channels, sampleRate } = readSoundHeader(bytes)
    const { audio, ...header } = decodeSound(bytes, {
      maxSeconds: Math.min(maxSeconds, MOST_SAMPLES / channels / sampleRate),
    })
    return { id: soundId(audio, sampleRate), header, heard: hearSound(audio, sampleRate) }
  } catch (error) {
    if (error instanceof SoundFileError) return { unread: error.reason, said: error.message }
    throw error
  }
}
