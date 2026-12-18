// Places in a sound looked at closely: a fifth of a second each, long enough
// to part the harmonics of the lowest notes, and few enough that a long
// recording costs no more than a short one.
//
// One transform of each gives two things that are heard by different means:
// how well the wave repeats itself after every length of time, and the peaks
// of its spectrum. What a note is (./pitch.ts) is believed when the two agree.
// The first takes the transform back again, and that is half of the work. So
// whoever asks for the peaks alone, as the key does, is spared it.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Levels } from './level'

/** How long a place is, before it is brought to a power of two of samples. */
const PLACE_SEC = 0.19
/** A place this far under the loudest moment is not looked at, as a power. */
const QUIET = 10 ** -3.2
/** A peak is at least this many times what lies about it. */
const STANDS_OUT = 8
/** A peak this far under the largest of its place is not counted, as a power. */
const FAINT = 10 ** -5
/** How far to each side what lies about a peak is taken from, in Hz. */
const ABOUT_HZ = 65
/** Half the width of a peak, in bins of the padded spectrum: the window's main lobe. */
const LOBE = 4

export interface Peak {
  readonly hz: number
  /** Power, against the other peaks of the same place. */
  readonly power: number
}

/** What the spectrum of a place holds. */
export interface Peaks {
  /** Its mean power. */
  readonly power: number
  /** The peaks of its spectrum, low to high. */
  readonly peaks: readonly Peak[]
  /** How much of its power lies in those peaks, 0 to 1. */
  readonly inPeaks: number
}

export interface Place extends Peaks {
  /** How well it repeats itself after each number of samples: 1 is wholly, 0 not at all. */
  readonly repeats: Float64Array
}

/** The samples of a place: a power of two. */
const placeSize = (rate: number): number =>
  2 ** Math.max(4, Math.round(Math.log2(PLACE_SEC * rate)))

/**
 * Up to `most` places between two moments, evenly spread and no closer than
 * half a place, but for those too quiet to hear anything in.
 */
export function placesIn(
  samples: Float32Array,
  rate: number,
  levels: Levels,
  fromSec: number,
  toSec: number,
  most: number,
): Place[] {
  const places: Place[] = []
  lookAt([samples, rate, levels, fromSec, toSec, most], (seen, repeats) => {
    const each = repeats()
    seen.forEach((peaks, n) => places.push({ ...peaks, repeats: each[n] }))
  })
  return places
}

/** The same places for the peaks in them alone, in half the time. */
export function peaksIn(...where: Parameters<typeof placesIn>): Peaks[] {
  const places: Peaks[] = []
  lookAt(where, (seen) => places.push(...seen))
  return places
}

/**
 * Looks at the places, transformed two at a time: one in the real part, one in the imaginary.
 * `take` is handed what was seen in the two, and what works out how each of them repeats itself.
 * That is to be asked at once: the next two are transformed where these were.
 */
function lookAt(
  [samples, rate, levels, fromSec, toSec, most]: Parameters<typeof placesIn>,
  take: (seen: readonly Peaks[], repeats: () => Float64Array[]) => void,
): void {
  const size = placeSize(rate)
  const from = Math.max(0, Math.min(Math.round(fromSec * rate), samples.length - 1))
  const span = Math.max(0, Math.round(toSec * rate) - from - size)
  const count = Math.min(most, 1 + Math.floor(span / (size / 2)))
  const starts: number[] = []
  for (let n = 0; n < count; n += 1) {
    const start = from + (count > 1 ? Math.round((n * span) / (count - 1)) : 0)
    const first = Math.floor(start / rate / levels.stepSec)
    const last = Math.ceil((start + size) / rate / levels.stepSec)
    let loudest = 0
    for (let m = first; m < Math.min(last, levels.smooth.length); m += 1) {
      if (levels.smooth[m] > loudest) loudest = levels.smooth[m]
    }
    if (loudest > QUIET * levels.loudest) starts.push(start)
  }

  const padded = 2 * size
  const fft = new Fft(padded)
  const re = new Float64Array(padded)
  const im = new Float64Array(padded)
  for (let pair = 0; pair < starts.length; pair += 2) {
    const two = starts.slice(pair, pair + 2)
    const parts = [re, im]
    const powers = two.map((start, n) => fill(samples, start, size, parts[n]))
    if (two.length === 1) im.fill(0)
    re.fill(0, size)
    im.fill(0, size)
    const energies = two.map((_, n) => runningEnergy(parts[n], size))
    fft.forward(re, im)
    const seen = powers.map((power, n) => ({
      power,
      ...peaksOf(windowed(re, im, n), rate / padded),
    }))
    take(seen, () => {
      plainPowers(re, im)
      fft.inverse(re, im)
      return energies.map((energy, n) => repeatsOf(parts[n], energy, size))
    })
  }
}

/**
 * One place, its mean taken out and its dying away evened out, so that a
 * struck note repeats itself as a held one does. Gives its mean power as it was.
 */
function fill(samples: Float32Array, start: number, size: number, out: Float64Array): number {
  const count = Math.min(size, samples.length - start)
  let mean = 0
  for (let i = 0; i < count; i += 1) mean += samples[start + i]
  mean /= count
  let early = 0
  let late = 0
  for (let i = 0; i < count; i += 1) {
    const value = samples[start + i] - mean
    out[i] = value
    if (2 * i < count) early += value * value
    else late += value * value
  }
  for (let i = count; i < size; i += 1) out[i] = 0
  if (early > late && late > 0) {
    // Half the place apart, the two halves differ by this much: the same gain in every sample.
    const each = Math.min(early / late, 1e4) ** (1 / count)
    let gain = 1
    for (let i = 0; i < count; i += 1) {
      out[i] *= gain
      gain *= each
    }
  }
  return (early + late) / size
}

/** The energy of the first `i` samples, for every `i`. */
function runningEnergy(samples: Float64Array, size: number): Float64Array {
  const sums = new Float64Array(size + 1)
  for (let i = 0; i < size; i += 1) sums[i + 1] = sums[i] + samples[i] * samples[i]
  return sums
}

/**
 * The power spectrum of one of two real frames transformed together, as a
 * raised cosine over the frame would have it: with the frame padded to twice
 * its length, that window is three bins, two apart.
 */
function windowed(re: Float64Array, im: Float64Array, which: number): Float64Array {
  const n = re.length
  const half = n / 2
  const sign = which === 0 ? 1 : -1
  const real = new Float64Array(half + 3)
  const imag = new Float64Array(half + 3)
  for (let k = 0; k < half + 3; k += 1) {
    const other = (n - k) % n
    // The even part of the transform is the real frame's, the odd part the imaginary one's.
    const a = 0.5 * (re[k] + sign * re[other])
    const b = 0.5 * (im[k] - sign * im[other])
    real[k] = which === 0 ? a : b
    imag[k] = which === 0 ? b : -a
  }
  const power = new Float64Array(half)
  for (let k = 0; k < half; k += 1) {
    const below = Math.abs(k - 2)
    const flip = k < 2 ? -1 : 1
    const x = 0.5 * real[k] - 0.25 * (real[below] + real[k + 2])
    const y = 0.5 * imag[k] - 0.25 * (flip * imag[below] + imag[k + 2])
    power[k] = x * x + y * y
  }
  return power
}

/** Both frames' plain powers, one in each part: transformed back, each is its frame against itself. */
function plainPowers(re: Float64Array, im: Float64Array): void {
  const n = re.length
  for (let k = 0; k <= n / 2; k += 1) {
    const other = (n - k) % n
    const ar = 0.5 * (re[k] + re[other])
    const ai = 0.5 * (im[k] - im[other])
    const br = 0.5 * (im[k] + im[other])
    const bi = 0.5 * (re[other] - re[k])
    const a = ar * ar + ai * ai
    const b = br * br + bi * bi
    re[k] = a
    re[other] = a
    im[k] = b
    im[other] = b
  }
}

/**
 * How well a frame repeats itself after each lag up to half its length: twice
 * what the frame and its shifted self have in common, over the energy of both.
 */
function repeatsOf(own: Float64Array, energy: Float64Array, size: number): Float64Array {
  const out = new Float64Array(size / 2 + 2)
  const all = energy[size]
  for (let lag = 0; lag < out.length; lag += 1) {
    const both = energy[size - lag] + all - energy[lag]
    out[lag] = both > 0 ? (2 * own[lag]) / both : 0
  }
  return out
}

/** The peaks that stand out of what lies about them, and how much of the power they hold. */
function peaksOf(
  power: Float64Array,
  hzPerBin: number,
): { readonly peaks: Peak[]; readonly inPeaks: number } {
  const bins = power.length
  let largest = 0
  let total = 0
  for (let k = 1; k < bins; k += 1) {
    total += power[k]
    if (power[k] > largest) largest = power[k]
  }
  if (!(largest > 0)) return { peaks: [], inPeaks: 0 }
  const floor = largest * 1e-12
  const about = Math.max(3 * LOBE, Math.round(ABOUT_HZ / hzPerBin))
  // Running sums of the logarithm give its mean about any bin: a mean that one peak hardly lifts.
  const logs = new Float64Array(bins + 1)
  for (let k = 0; k < bins; k += 1) logs[k + 1] = logs[k] + Math.log(power[k] + floor)
  const peaks: Peak[] = []
  let held = 0
  let counted = 0
  for (let k = 2; k < bins - 2; k += 1) {
    const here = power[k]
    if (here < FAINT * largest || here < power[k - 1] || here <= power[k + 1]) continue
    if (here < power[k - 2] || here <= power[k + 2]) continue
    const low = Math.max(0, k - about)
    const high = Math.min(bins, k + about + 1)
    const around = (logs[high] - logs[low]) / (high - low)
    if (Math.log(here + floor) - around < Math.log(STANDS_OUT)) continue
    const a = Math.log(power[k - 1] + floor)
    const b = Math.log(here + floor)
    const c = Math.log(power[k + 1] + floor)
    const shift = (0.5 * (a - c)) / (a - 2 * b + c)
    peaks.push({ hz: (k + shift) * hzPerBin, power: here })
    for (let m = Math.max(counted + 1, k - LOBE); m <= Math.min(bins - 1, k + LOBE); m += 1) {
      held += power[m]
      counted = m
    }
  }
  return { peaks, inPeaks: total > 0 ? held / total : 0 }
}
