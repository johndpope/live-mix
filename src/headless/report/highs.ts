// What a sound has up high from moment to moment, and where something is
// struck there. A close look at every moment of a piece would cost as much as
// all that is measured of it. So it goes through a sum of four samples, which
// holds back what is low, and only where that is strong is it worth a look.

import { type PlanarAudio } from '../../core/render/encode'
import { BANDS } from '../piece/bands'
import { HOP_SEC } from '../piece/series'

/** How many looks begin in the time that one lasts. From one to the next is a hop. */
export const LOOKS = 4
/** What is strong is so beside all that sounds in so many seconds to each side. */
const AROUND_SEC = 5
/** What sounds this far under the mean of the whole is next to silence, and nothing in it is strong. */
const NEXT_TO_NOTHING = 1e-3
/** Where something is struck nothing is as strong within this time to each side. */
const ALONE_SEC = 0.048

export interface Highs {
  /** How strong a look from each hop on is, behind the sum of four samples. */
  readonly power: Float64Array
  /** The mean of all that sounds around a hop, low or high. 0 in what is next to silence. */
  readonly around: (hop: number) => number
  /** The hops at which something can be struck that comes to more than such a share of that. */
  readonly strokes: (share: number) => number[]
}

/** What is left of a tone behind the sum of four samples, as power. */
export const passes = (hz: number, sampleRate: number): number => {
  const turn = (2 * Math.PI * hz) / sampleRate
  return (Math.cos(turn) - Math.cos(2 * turn)) ** 2
}

/** The highs of a sound, `hop` frames at a time. `rows` is the same sound as `bandsOf` has it. */
export function highsOf(audio: PlanarAudio, rows: Float32Array, hop: number): Highs {
  const power = sieved(audio, hop)
  const means = meansAround(rows)
  const inRow = (HOP_SEC * audio.sampleRate) / hop
  const alone = Math.round((ALONE_SEC * audio.sampleRate) / hop)
  return {
    power,
    around: (n) => means[Math.floor(n / inRow)],
    strokes: (share) =>
      strongIn(power, means, inRow, share).filter((n) => isStrongest(power, n, alone)),
  }
}

/** How strong a sound is in a look from each hop on, behind the sum of four samples. */
function sieved({ channels }: PlanarAudio, hop: number): Float64Array {
  const count = Math.max(0, Math.floor(channels[0].length / hop) - LOOKS + 1)
  const sum = new Float64Array(count + LOOKS - 1)
  for (const x of channels) {
    // The three samples before those it is at. Four in one go take half as long as one by one.
    let a = 0
    let b = 0
    let c = 0
    for (let n = 0; n < sum.length; n += 1) {
      let left = 0
      for (let i = n * hop; i < (n + 1) * hop; i += 4) {
        const d = x[i]
        const e = x[i + 1]
        const f = x[i + 2]
        const g = x[i + 3]
        left += (b + c - a - d) ** 2 + (c + d - b - e) ** 2
        left += (d + e - c - f) ** 2 + (e + f - d - g) ** 2
        a = e
        b = f
        c = g
      }
      sum[n] += left
    }
  }
  const high = new Float64Array(count)
  for (let n = 0; n < count; n += 1) {
    // As much of each quarter as a look has of it, and the sum gives a tone back twice as high.
    high[n] = (0.0378 * (sum[n] + sum[n + 3]) + 0.4622 * (sum[n + 1] + sum[n + 2])) / hop / 4
  }
  return high
}

/** The mean of what sounds in the seconds around each row. 0 where that is next to nothing beside the whole. */
function meansAround(rows: Float32Array): Float64Array {
  const count = rows.length / BANDS
  /** What sounds up to each row, all together. */
  const sums = new Float64Array(count + 1)
  for (let at = 0; at < rows.length; at += 1) sums[Math.floor(at / BANDS) + 1] += rows[at]
  for (let row = 0; row < count; row += 1) sums[row + 1] += sums[row]
  const side = Math.round(AROUND_SEC / HOP_SEC)
  return Float64Array.from({ length: count }, (_, row) => {
    const [from, to] = [Math.max(0, row - side), Math.min(count, row + side + 1)]
    const mean = (sums[to] - sums[from]) / (to - from)
    return mean > (sums[count] / count) * NEXT_TO_NOTHING ? mean : 0
  })
}

/** The hops at which there is more than such a share up high of all that sounds around. A row is so many hops long. */
function strongIn(
  high: Float64Array,
  around: Float64Array,
  inRow: number,
  share: number,
): number[] {
  const strong: number[] = []
  for (let n = 0; n < high.length; n += 1) {
    const all = around[Math.floor(n / inRow)]
    if (all > 0 && high[n] > share * all) strong.push(n)
  }
  return strong
}

/** Whether nothing within reach is as strong. */
function isStrongest(high: Float64Array, n: number, alone: number): boolean {
  const last = Math.min(high.length - 1, n + alone)
  for (let at = Math.max(0, n - alone); at <= last; at += 1) {
    if (high[at] > high[n] || (high[at] === high[n] && at < n)) return false
  }
  return true
}
