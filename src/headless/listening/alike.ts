// Whether two sounds are one to an ear. By that a file is known for what was
// made here, wherever it lies, and a piece that is made once more for what it
// was: what it plays can have changed since then.

import { type PlanarAudio } from '../../core/render/encode'
import { HOP_SEC } from '../piece/series'

/** What is left of two that are one, once one is taken from the other, is this far under them at the least, in dB. What 16 bits leave out lies lower. */
const APART = 60

/** Whether two sounds are one: as long as each other, and next to nothing is left in any tenth of a second once one is taken from the other. */
export function isAlike(one: PlanarAudio, other: PlanarAudio): boolean {
  const { channels, sampleRate } = one
  const [{ length }] = channels
  const isShaped =
    sampleRate === other.sampleRate &&
    channels.length === other.channels.length &&
    length === other.channels[0].length
  if (!isShaped) return false
  const least = meanSquare(channels, 0, length) * 10 ** (-APART / 10)
  const hop = Math.round(HOP_SEC * sampleRate)
  for (let from = 0; from < length; from += hop) {
    if (meanSquare(channels, from, Math.min(length, from + hop), other.channels) > least) {
      return false
    }
  }
  return true
}

/** The mean square of some channels over some frames, once others are taken from them where there are any. */
function meanSquare(
  channels: readonly Float32Array[],
  from: number,
  to: number,
  others?: readonly Float32Array[],
): number {
  let sum = 0
  channels.forEach((channel, side) => {
    const other = others?.[side]
    for (let i = from; i < to; i += 1) sum += (channel[i] - (other ? other[i] : 0)) ** 2
  })
  return sum / (to - from)
}
