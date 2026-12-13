// What the tests of the offline context share: one to render, sounds to put
// into it and ways to say how far apart two blocks of samples are.

import { HeadlessContext, type HeadlessContextOptions } from '../context'

export const RATE = 48000

/** A context to set up, two channels of `length` frames unless told otherwise. */
export function contextOf(
  length: number,
  options: Partial<HeadlessContextOptions> = {},
): HeadlessContext {
  return new HeadlessContext({ numberOfChannels: 2, length, sampleRate: RATE, ...options })
}

/** The channels a context renders. */
export async function rendered(context: HeadlessContext): Promise<Float32Array[]> {
  const made = await context.startRendering()
  return Array.from({ length: made.numberOfChannels }, (_, c) => made.getChannelData(c))
}

/** A source that plays `channels`, not yet started or connected. */
export function playing(
  context: HeadlessContext,
  channels: readonly Float32Array[],
  sampleRate = context.sampleRate,
) {
  const buffer = context.createBuffer(channels.length, channels[0].length, sampleRate)
  channels.forEach((samples, c) => buffer.copyToChannel(samples, c))
  const source = context.createBufferSource()
  source.buffer = buffer
  return source
}

/** Samples from -1 to 1 that look like chance and are the same for the same seed. */
export function noise(seed: number, length: number): Float32Array {
  let state = seed
  return Float32Array.from({ length }, () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 2 ** 31 - 1
  })
}

export function ones(length: number): Float32Array {
  return new Float32Array(length).fill(1)
}

/** The furthest any sample of `heard` is from the one of `wanted` at its place. */
export function apart(heard: ArrayLike<number>, wanted: ArrayLike<number>): number {
  if (heard.length !== wanted.length) return Infinity
  let most = 0
  for (let i = 0; i < heard.length; i += 1) {
    const away = Math.abs(heard[i] - wanted[i])
    // Not a number counts as as far as can be.
    if (!(away <= most)) most = Number.isNaN(away) ? Infinity : away
  }
  return most
}
