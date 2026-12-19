// A sound as the file that a game ships. A short effect is a WAV file, which
// is small all the same and begins with its sound. All that is longer is
// packed, where something here packs it.
//
// What comes back from a packed file is not clean at its ends, since a coder
// works in blocks, and a sound that goes round would click where they meet.
// So a sound is packed with a little more around it: silence, or its own end
// before it and its own beginning after it where it goes round. The bank says
// where in the file the sound lies, and the game takes that out of it.
//
// What goes round has that in a WAV file as well. Where a player's sound runs at
// another rate, each frame is worked out from those beside it, and at the very
// end of a file there are none.

import { encodeWav } from '../../core/render/encode'
import { type Encode, type PackedFormat } from './games'
import { GAME_RATE, type MadeSound, type ThingKind } from './thing'

/** What the longer sounds of a game are written as. */
export type GameFormat = PackedFormat | 'wav'

/** What a bake writes. */
export interface Packing {
  readonly format: GameFormat
  readonly encode?: Encode
  /** Why it is WAV, where something else was asked for. */
  readonly why?: string
}

/** Everything as WAV files, for whoever asks for that. */
export const WAV: Packing = { format: 'wav' }

/** A sound as a file. */
export interface PackedSound {
  readonly bytes: Uint8Array
  /** What the name of the file ends with. */
  readonly ending: string
  /** Where in the file the sound begins once it is decoded, in frames. */
  readonly start: number
  readonly frames: number
  readonly sampleRate: number
  readonly channels: number
}

/** An effect up to so long is not packed, in seconds. */
export const SHORT_SEC = 5
/** What is put around a sound, in seconds. A block of the coders here is a quarter of that at most. */
const AROUND_SEC = 0.1
const ENDINGS: Readonly<Record<GameFormat, string>> = {
  wav: '.wav',
  // Opus in WebM, and not in Ogg: one large browser reads the second only since a short time ago.
  opus: '.webm',
  mp3: '.mp3',
}
/** The kilobits a second of sound takes, in one channel and in two. */
const KBPS: Readonly<Record<PackedFormat, readonly [one: number, two: number]>> = {
  opus: [96, 160],
  mp3: [96, 192],
}
/**
 * How many frames too many some browsers leave out at the front. In WebM the
 * times are whole milliseconds, and there they round up what a coder of Opus
 * puts before the sound. With the others this much of what is around a sound
 * is heard before it, which is half a millisecond.
 */
const EARLY: Readonly<Record<PackedFormat, number>> = { opus: 24, mp3: 0 }
/** What the dither of every WAV file is drawn from: the same sound is the same file. */
const DITHER = 1

/**
 * What can be written here of what is asked for. Whether a program can pack it
 * is not told by its name or its version, so a moment of silence is packed.
 */
export async function packingOf(
  asked: GameFormat,
  encode: Encode | undefined,
  signal?: AbortSignal,
): Promise<Packing> {
  if (asked === 'wav') return WAV
  if (!encode) return { ...WAV, why: 'Nothing here packs sound.' }
  const packing: Packing = { format: asked, encode }
  const silence = { channels: [new Float32Array(GAME_RATE / 10)], sampleRate: GAME_RATE }
  try {
    await packed({ audio: silence, round: false }, 'music', packing, signal)
    return packing
  } catch (error) {
    signal?.throwIfAborted()
    return { ...WAV, why: error instanceof Error ? error.message : String(error) }
  }
}

/** Makes a sound the file it is shipped as. */
export async function packed(
  { audio, round }: Pick<MadeSound, 'audio' | 'round'>,
  kind: ThingKind,
  { format, encode }: Packing,
  signal?: AbortSignal,
): Promise<PackedSound> {
  const { sampleRate } = audio
  const channels = isOne(audio.channels) ? audio.channels.slice(0, 1) : audio.channels
  const frames = channels[0].length
  const its = { frames, sampleRate, channels: channels.length }
  const isShort = kind === 'sound' && frames <= SHORT_SEC * sampleRate
  const isPlain = format === 'wav' || !encode || isShort
  const more = isPlain && !round ? 0 : Math.round(AROUND_SEC * sampleRate)
  const wider = { channels: channels.map((each) => withMore(each, more, round)), sampleRate }
  if (isPlain) {
    const wav = encodeWav(wider, { bitDepth: 16, dither: { seed: DITHER } })
    return { ...its, bytes: new Uint8Array(wav), ending: ENDINGS.wav, start: more }
  }
  const wav = encodeWav(wider, { bitDepth: 32 })
  const kbps = KBPS[format][channels.length === 1 ? 0 : 1]
  return {
    ...{ ...its, ending: ENDINGS[format], start: more - EARLY[format] },
    bytes: await encode(new Uint8Array(wav), { format, kbps, signal }),
  }
}

/** Whether all that is in two channels is in the first. */
const isOne = ([first, second]: readonly Float32Array[]): boolean =>
  second === undefined || first.every((x, i) => x === second[i])

/** A channel with so many frames more at each end: its own from the other end where it goes round. */
function withMore(channel: Float32Array, more: number, round: boolean): Float32Array {
  const { length } = channel
  const wider = new Float32Array(length + 2 * more)
  wider.set(channel, more)
  if (!round) return wider
  for (let i = 1; i <= more; i += 1) {
    wider[more - i] = channel[length - 1 - ((i - 1) % length)]
    wider[more + length + i - 1] = channel[(i - 1) % length]
  }
  return wider
}
