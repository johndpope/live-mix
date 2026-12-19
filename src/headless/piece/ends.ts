// How a sound begins and ends: eased, so that neither is a click, and with
// the silence after it taken off.

import { peakOf } from '../../dsp/patch-render'

/** Looked at in blocks of this many seconds, and cut with a fade of `CUT_SEC`. */
const LOOK_SEC = 0.01
const CUT_SEC = 0.05
/** One that still sounds where its time is up goes out over this much of it. */
export const GOES_SEC = 3

/** From 0 to 1 with no corner at either end. */
const eased = (along: number): number => 0.5 - 0.5 * Math.cos(Math.PI * along)

/** Eases both ends of a sound, where it lies. */
export function fade(channels: readonly Float32Array[], comes: number, goes: number): void {
  for (const channel of channels) {
    const length = channel.length
    const [rise, fall] = [Math.min(comes, length), Math.min(goes, length)]
    for (let i = 0; i < rise; i += 1) channel[i] *= eased((i + 0.5) / rise)
    for (let i = 0; i < fall; i += 1) channel[length - 1 - i] *= eased((i + 0.5) / fall)
  }
}

/** The frame from which on a sound stays `overDb` under the loudest it was, to within a look. */
export function overAt(
  channels: readonly Float32Array[],
  sampleRate: number,
  overDb: number,
): number {
  const block = Math.round(LOOK_SEC * sampleRate)
  const still = peakOf(channels) * 10 ** (-overDb / 20)
  let end = Math.ceil(channels[0].length / block)
  const loud = (index: number): boolean =>
    peakOf(channels.map((each) => each.subarray(index * block, (index + 1) * block))) > still
  while (end > 1 && !loud(end - 1)) end -= 1
  return end * block
}

/**
 * A copy of a sound up to where it stays `overDb` under the loudest it was. A
 * sound that has not come to that by its end goes out slowly there.
 */
export function rungOut(
  channels: readonly Float32Array[],
  sampleRate: number,
  overDb: number,
): Float32Array[] {
  const total = channels[0].length
  const cut = Math.round(CUT_SEC * sampleRate)
  const over = overAt(channels, sampleRate, overDb) + cut
  const kept = channels.map((channel) => channel.slice(0, over))
  fade(kept, 0, over <= total ? cut : Math.round(GOES_SEC * sampleRate))
  return kept
}
