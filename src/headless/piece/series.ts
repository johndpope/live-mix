// How loud something is over time, in one number for every tenth of a
// second. The parts of a piece are heard once, where they are rendered. From
// here on their levels, their places in the mix and what the report says of
// them are sums over these numbers, so nothing is heard twice.

import {
  ABSOLUTE_GATE_LUFS,
  Biquad,
  GATING_HOP_SECONDS,
  kWeightingCoefficients,
  LOUDNESS_OFFSET_LU,
  RELATIVE_GATE_LU,
} from '../../core/analysis/loudness'
import { type PlanarAudio } from '../../core/render/encode'

/** Seconds from one number to the next. */
export const HOP_SEC = GATING_HOP_SECONDS
/** Loudness is heard over this many of them: 400 ms. */
const WINDOW = 4
/** And the lift of a piece over this many: two seconds. */
const LONG_WINDOW = 20
/** What has this little of the power of the loudest is not heard beside it: 30 dB under it. */
const HARDLY_HEARD = 0.001

export const gainOf = (db: number): number => 10 ** (db / 20)
/** A gain in dB: -Infinity for none. */
export const dbOf = (gain: number): number => 20 * Math.log10(gain)

/** How strong a sound is in each tenth of a second, as the ear weighs it. */
export interface Heard {
  /** Its mean square, both channels together. */
  readonly power: Float32Array
  /** The mean of one channel times the other: how much of it they have in common. */
  readonly common: Float32Array
}

/** Hears a sound in two channels. */
export function hear({ channels, sampleRate }: PlanarAudio): Heard {
  const hop = Math.round(HOP_SEC * sampleRate)
  const { length } = channels[0]
  const power = new Float32Array(Math.ceil(length / hop))
  const common = new Float32Array(power.length)
  const weighting = kWeightingCoefficients(sampleRate)
  const ear = (): ((x: number) => number) => {
    const [first, second] = [new Biquad(weighting.shelf), new Biquad(weighting.highpass)]
    return (x) => second.process(first.process(x))
  }
  const [onLeft, onRight] = [ear(), ear()]
  const [left, right] = channels
  for (let n = 0; n < power.length; n += 1) {
    const end = Math.min(length, (n + 1) * hop)
    let sum = 0
    let both = 0
    for (let i = n * hop; i < end; i += 1) {
      const l = onLeft(left[i])
      const r = onRight(right[i])
      sum += l * l + r * r
      both += l * r
    }
    // The last may be a shorter one, with silence after it.
    power[n] = sum / hop
    common[n] = both / hop
  }
  return { power, common }
}

/**
 * The power of a sound once it is panned. A strip hands what is taken from
 * one side to the other, where what they have in common adds up.
 */
export const pannedPower = (power: number, common: number, pan: number): number =>
  Math.max(0, power + 2 * common * Math.sin((Math.abs(pan) * Math.PI) / 2))

/**
 * The highest sample of a sound in two channels once it is panned. At a side
 * what both of them have comes out of one.
 */
export function pannedPeak({ channels: [left, right] }: PlanarAudio, pan: number): number {
  const turned = (Math.abs(pan) * Math.PI) / 2
  const [stays, goes] = [Math.cos(turned), Math.sin(turned)]
  const [from, to] = pan < 0 ? [right, left] : [left, right]
  let peak = 0
  for (let n = 0, count = to.length; n < count; n += 1) {
    peak = Math.max(peak, Math.abs(from[n] * stays), Math.abs(to[n] + from[n] * goes))
  }
  return peak
}

const loudnessFrom = (meanSquare: number): number =>
  LOUDNESS_OFFSET_LU + 10 * Math.log10(meanSquare)
const meanSquareAt = (lufs: number): number => 10 ** ((lufs - LOUDNESS_OFFSET_LU) / 10)

/**
 * The loudness of such a row in LUFS, with its quiet stretches left out as
 * BS.1770 leaves them out, so a sound that comes once a minute is as loud as
 * it is when it comes. -Infinity where nothing is heard.
 */
export function loudnessOf(power: ArrayLike<number>, from = 0, to = power.length): number {
  const count = Math.max(0, to - from)
  const width = Math.min(WINDOW, count)
  const windows = new Float64Array(count === 0 ? 0 : count - width + 1)
  for (let n = 0; n < windows.length; n += 1) {
    let sum = 0
    for (let i = 0; i < width; i += 1) sum += power[from + n + i]
    windows[n] = sum / width
  }
  const meanOver = (gate: number): number => {
    let sum = 0
    let heard = 0
    for (const each of windows) {
      if (each <= gate) continue
      sum += each
      heard += 1
    }
    return heard === 0 ? 0 : sum / heard
  }
  const ungated = meanOver(meanSquareAt(ABSOLUTE_GATE_LUFS))
  if (ungated === 0) return -Infinity
  const relative = meanSquareAt(loudnessFrom(ungated) + RELATIVE_GATE_LU)
  return loudnessFrom(meanOver(Math.max(relative, meanSquareAt(ABSOLUTE_GATE_LUFS))))
}

/**
 * The same of what is heard by itself, turned up. What was recorded so softly
 * that loudness counts all of it as silence has one too. -Infinity where nothing
 * is in it.
 */
export function ownLoudness(power: Float32Array | Float64Array): number {
  const loudness = loudnessOf(power)
  let most = 0
  for (const each of power) most = Math.max(most, each)
  if (Number.isFinite(loudness) || most === 0) return loudness
  return loudnessOf(Float64Array.from(power, (each) => each / most)) + 10 * Math.log10(most)
}

/**
 * How far the loudest two seconds of such a row stand over the softer half of
 * what is heard in it, in dB: what a big section lifts by. 0 when nothing is
 * heard, and in a row that is not longer than that.
 */
export function liftOf(power: ArrayLike<number>): number {
  const width = Math.min(LONG_WINDOW, power.length)
  const windows = new Float64Array(power.length - width + 1)
  for (let n = 0; n < windows.length; n += 1) {
    for (let i = 0; i < width; i += 1) windows[n] += power[n + i]
  }
  windows.sort()
  const loudest = windows[windows.length - 1]
  if (loudest === 0) return 0
  const heard = windows.filter((each) => each > loudest * HARDLY_HEARD)
  const softer = heard.subarray(0, Math.ceil(heard.length / 2))
  return softer.reduce((sum, each) => sum + 10 * Math.log10(loudest / each), 0) / softer.length
}

/** Adds `power`, which begins at `atSec`, to a row of a whole piece. One that goes round takes what is past its end at its start. */
export function addTo(
  row: Float64Array,
  power: ArrayLike<number>,
  atSec: number,
  gain: number,
  round: boolean,
): void {
  const start = Math.round(atSec / HOP_SEC)
  for (let n = 0; n < power.length; n += 1) {
    const at = round ? (start + n) % row.length : start + n
    if (at >= row.length) return
    row[at] += power[n] * gain * gain
  }
}
