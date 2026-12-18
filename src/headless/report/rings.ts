// Strokes up high that are one short tone. An ear takes such a one for a tick
// that nobody wrote: it has a pitch where hearing is keen, and it is over
// before it could be a note. They come with recordings, where a stroke was
// cut off or a drum rings at one height, and nothing that is measured in
// tenths of a second has a trace of them. So each place where something is
// struck up high is looked at closely.

import { type PlanarAudio } from '../../core/render/encode'
import { highsOf, LOOKS, passes } from './highs'
import { Spectrum } from './spectrum'

/** A stroke that is one short tone. */
export interface Ring {
  /** The middle of it, in seconds. */
  readonly atSec: number
  readonly hz: number
  /** How far it stands over the mean of all that sounds in the seconds around it, in dB. */
  readonly over: number
}

/** Where the ear is keen and nothing is played as a note any more, in Hz. */
const FROM = 4000
const TO = 14_000
/** How long one look lasts, in seconds. */
const LOOK_SEC = 0.0107
/** Such a tone fills five of the heights a look tells apart. */
const BESIDE = 2
/** What a stroke has up high is one tone when more than this share of it lies there. In noise it is a twentieth, in a hat with a ring to it a third. */
const ONE_TONE = 0.6
/** From so far under the mean of what sounds in so many seconds to each side it is heard as a tick, in dB. What is as strong in the middle of a piece is covered from about ten under. */
export const RING_HEARD = -3
/** What stays within ten decibels of its top for longer than this is heard as a tone with a pitch, or as one that trembles. */
const TICK_SEC = 0.06
const TEN_DB = 0.1
/** How long before its top and after it that is looked for, in seconds. */
const REACH_SEC = 0.2
/** The sum of samples is no close look: what it finds a little under a limit is looked at too. */
const ABOUT = 0.7

/** What looks at a sound as closely as such a tone is short. */
export const lookAt = (sampleRate: number): Spectrum =>
  new Spectrum(2 ** Math.round(Math.log2(LOOK_SEC * sampleRate)))

/** Every stroke of a sound that is one short tone up high. `rows` is the same sound as `bandsOf` has it. */
export function ringsIn(audio: PlanarAudio, rows: Float32Array): Ring[] {
  const { sampleRate } = audio
  const seen = lookAt(sampleRate)
  const hop = seen.size / LOOKS
  const { power: high, around, strokes } = highsOf(audio, rows, hop)
  const hops = (sec: number): number => Math.round((sec * sampleRate) / hop)
  const from = Math.round((FROM * seen.size) / sampleRate)
  const to = Math.min(Math.round((TO * seen.size) / sampleRate), seen.size / 2 - 1 - BESIDE)
  const least = ABOUT * 10 ** (RING_HEARD / 10) * passes(FROM, sampleRate)
  /** The strongest line up high from a hop on: where it is, how strong, and which share of the highs it is. */
  const lineAt = (n: number): { bin: number; power: number; share: number } => {
    const powers = seen.look(audio, n * hop)
    let bin = from
    let sum = 0
    for (let at = from - BESIDE; at <= to + BESIDE; at += 1) {
      sum += powers[at]
      if (at > from && at <= to && powers[at] > powers[bin]) bin = at
    }
    const power = powerAt(powers, bin)
    // What gets stronger past the edge is the shoulder of something that lies there.
    const isLine = powers[bin] >= Math.max(powers[bin - 1], powers[bin + 1])
    return { bin, power, share: isLine ? power / sum : 0 }
  }
  /** Whether what is strongest here is over before it could be a note. */
  const isShort = (n: number, bin: number, power: number): boolean => {
    const some = ABOUT * TEN_DB * power * passes((bin * sampleRate) / seen.size, sampleRate)
    let left = hops(TICK_SEC)
    const last = Math.min(high.length, n + hops(REACH_SEC))
    for (let at = Math.max(0, n - hops(REACH_SEC)); at < last && left >= 0; at += 1) {
      if (high[at] > some && powerAt(seen.look(audio, at * hop), bin) > power * TEN_DB) left -= 1
    }
    return left >= 0
  }
  const rings: Ring[] = []
  for (const n of strokes(least)) {
    // The strongest of the three looks around it. Most strokes are done with after one of them.
    let [at, line] = [n, lineAt(n)]
    if (line.share < ONE_TONE * ABOUT) continue
    for (const next of [n - 1, n + 1]) {
      const other = next >= 0 && next < high.length ? lineAt(next) : line
      if (other.power > line.power) [at, line] = [next, other]
    }
    const over = 10 * Math.log10(line.power / around(n))
    if (line.share <= ONE_TONE || over <= RING_HEARD) continue
    if (!isShort(at, line.bin, line.power)) continue
    const hz = (middleOf(seen.look(audio, at * hop), line.bin) * sampleRate) / seen.size
    rings.push({ atSec: ((at + LOOKS / 2) * hop) / sampleRate, hz, over })
  }
  return rings
}

/** The power of a line whose middle is here. */
export function powerAt(powers: Float64Array, bin: number): number {
  let sum = 0
  for (let at = bin - BESIDE; at <= bin + BESIDE; at += 1) sum += powers[at]
  return sum
}

/** Where between two heights the middle of a line lies. */
function middleOf(powers: Float64Array, bin: number): number {
  let sum = 0
  for (let at = bin - BESIDE; at <= bin + BESIDE; at += 1) sum += at * powers[at]
  return sum / powerAt(powers, bin)
}
