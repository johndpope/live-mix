// What is done to a stretch of a recording before it is a sound of its own.
// Nothing is written into the recording, so whatever has to be put right in the
// samples themselves is put right each time they are read: a right side that
// cancels the left one, and an end that was cut while it still sounded.

import { type SoundStretch } from '../types'

/** What is asked for, as a stretch has it. */
export type Treatment = Pick<SoundStretch, 'fade' | 'turned'>

/** The samples of a stretch with what is asked for done to them. The ones it is given stay as they are. */
export function treated(
  channels: readonly Float32Array[],
  sampleRate: number,
  { turned, fade = 0 }: Treatment,
): readonly Float32Array[] {
  if (turned === undefined && fade === 0) return channels
  return channels.map((channel, i) => {
    const made =
      i === 1 && turned !== undefined ? turnedOver(channel, turned / sampleRate) : channel
    return fade > 0 ? faded(made, fade) : made
  })
}

/**
 * A channel turned over, or only what of it lies above a frequency, given as a
 * share of the rate. For that it goes through a filter that lets everything by
 * as loud as it was and turns it round the more the higher it is, so that the
 * lows stay as they are.
 */
function turnedOver(channel: Float32Array, above: number): Float32Array {
  if (above <= 0) return channel.map((value) => -value)
  const slope = Math.tan(Math.PI * Math.min(0.49, above))
  const a = (slope - 1) / (slope + 1)
  let [before, made] = [0, 0]
  return channel.map((value) => {
    made = a * value + before - a * made
    before = value
    return made
  })
}

/** A channel whose last frames fade out along half a wave of a cosine. */
function faded(channel: Float32Array, frames: number): Float32Array {
  const made = channel.slice()
  const over = Math.min(frames, made.length)
  for (let i = 1; i <= over; i += 1) {
    made[made.length - over + i - 1] *= (1 + Math.cos((Math.PI * i) / over)) / 2
  }
  return made
}
