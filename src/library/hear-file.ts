// One file of a person's, from its bytes to what a library keeps of it, or to
// its samples. This is the work of a thread: a long file takes a second or more
// to read.

import { type PlanarAudio } from '../core/render/encode'
import {
  decodeSound,
  type OpenFile,
  type PackedSound,
  readSoundHeader,
  SoundFileError,
  type SoundFileReason,
} from './decode'
import { type GatheredFacts } from './decode/facts'
import { partOf, readSamples } from './decode/pcm'
import { soundId } from './entry'
import { hearSound } from './hear'
import { treated } from './instruments/treated'
import { type DecodedSound, type HeardSound, type SoundHeader, type SoundStretch } from './types'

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
  /** The part of the file that is to be a sound of its own. */
  readonly stretch?: SoundStretch
  /**
   * How the samples are read where `bytes` are those of a stretch alone, as they
   * lie in its file. `stretchOf` gives it, and says which bytes those are. Of
   * `stretch` only what is done to it counts then.
   */
  readonly samples?: OpenFile
  /** What the file said before it was unpacked elsewhere. `bytes` are then what came of that. */
  readonly packed?: PackedSound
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
  file: SoundFile,
  found: (sound: DecodedSound) => Found,
): Found | RefusedFile {
  try {
    return found(decoded(file))
  } catch (error) {
    if (error instanceof SoundFileError) return { unread: error.reason, said: error.message }
    throw error
  }
}

function decoded({ bytes, maxSeconds, stretch, samples, packed }: SoundFile): DecodedSound {
  if (samples) {
    const audio = readSamples(bytes, samples)
    return { ...samples.header, audio: treated(audio, samples.header.sampleRate, stretch ?? {}) }
  }
  const { channels, sampleRate } = readSoundHeader(bytes)
  const given = decodeSound(bytes, {
    maxSeconds: Math.min(maxSeconds, MOST_SAMPLES / channels / sampleRate),
  })
  const whole = packed ? asPacked(given, packed) : given
  if (!stretch) return whole
  const { from, frames } = partOf(whole.frames, stretch)
  const audio = whole.audio.map((channel) => channel.slice(from, from + frames))
  // What the file says of itself it says of all that is in it.
  return { ...whole, facts: {}, frames, audio: treated(audio, whole.sampleRate, stretch) }
}

/**
 * What a decoder gave back, as the file says it is that it was packed in. Some
 * decoders give the frames before and behind the sound as well, and others cut
 * them off. One that gives another number did neither, or something else, and
 * then nobody knows where in the sound a place is that the file names.
 */
function asPacked(given: DecodedSound, packed: PackedSound): DecodedSound {
  const { format, frames, before, behind } = packed
  const said = { ...given, format, facts: packed.facts }
  if (given.frames === frames) return said
  if (given.frames === before + frames + behind) {
    const audio = given.audio.map((channel) => channel.slice(before, before + frames))
    return { ...said, frames, audio }
  }
  const facts: GatheredFacts = { ...packed.facts }
  delete facts.markers
  delete facts.loop
  return { ...said, facts }
}
