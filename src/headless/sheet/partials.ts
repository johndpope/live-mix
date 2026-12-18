// The partials of a stretch of a sound: at which frequencies it rings, how
// loud each of them is to the ear, and what is left of it where left and right
// are added. The two sides are never added before they are looked at. A tone
// that is turned over on one side is heard by whoever wears headphones and is
// gone in the sum, and nobody would know that it was there.

import { PairedFft } from '../../core/devices/native/cleanup/paired-fft'
import { type PlanarAudio } from '../../core/render/encode'

/** A stretch of a sound that is looked at as one, in seconds. The longer it is, the finer it parts what rings. */
export interface Look {
  readonly from: number
  readonly lasts: number
}

/** A partial: its frequency, how loud it is to the ear on both sides, and how loud in the sum of the two. */
export interface Partial {
  readonly hz: number
  readonly power: number
  /** The same as `power` for one that both sides have alike. */
  readonly summed: number
}

/** The lowest and the highest partial that is looked for, in Hz. */
export const LOWEST_HZ = 25
const HIGHEST_HZ = 12_000
/** Under this a tone is heard as softer and softer, in Hz. */
const EAR_HZ = 200
/** A partial is softer than the loudest by no more than this, in dB, and stands out of what is around it by so much. */
const SOFTEST_DB = 40
const STANDS_OUT_DB = 15
/** What is nearer to a partial than this is one with it, as strings are that beat. */
const ONE = { hz: 8, cents: 75 } as const
/** So is what lies further off where no gap parts them, as with a hand that shakes: up to this, in cents. */
const WAVERS_CENTS = 250
/**
 * A gap is this wide, in Hz, and softer than the partial by this, in dB. A hand
 * that shakes six times a second leaves gaps of up to 11 Hz in its own partial.
 */
const GAP = { hz: 12, db: 20 } as const
/** The least that is transformed at once, in seconds: less gives too few frequencies to find a top among them. */
const LEAST_SEC = 0.6

export const dB = (value: number): number => 10 ** (value / 10)
export const centsBetween = (hz: number, other: number): number => 1200 * Math.log2(hz / other)
export const powerIn = (partials: readonly Partial[]): number =>
  partials.reduce((sum, { power }) => sum + power, 0)

/** What is nearer to each other than this is not parted in a look, in Hz. */
export const partedBy = ({ lasts }: Look): number => 2 / lasts

/** The partials of a stretch, and how much of all that is heard in it they are, 0 to 1. */
export function partialsOf(
  { channels, sampleRate }: PlanarAudio,
  look: Look,
): { readonly partials: readonly Partial[]; readonly share: number } {
  const spectrum = spectrumOf(channels, sampleRate, look)
  const { powers, sums, binHz } = spectrum
  const ear = (bin: number): number => earAt(bin * binHz)
  const first = Math.max(1, Math.floor(LOWEST_HZ / binHz))
  const last = Math.min(powers.length - 2, Math.floor(HIGHEST_HZ / binHz))
  const { most, all } = heardIn(spectrum, first, last)
  if (most === 0) return { partials: [], share: 0 }

  const tops = topsIn(spectrum, first, last, most)
  // What a partial has taken, the loudest first, is no other's.
  const taken = new Uint8Array(powers.length)
  const partials: Partial[] = []
  for (const { bin } of tops) {
    if (taken[bin]) continue
    const from = Math.max(first, bin - reachOf(spectrum, bin, -1))
    const to = Math.min(last, bin + reachOf(spectrum, bin, 1))
    let [power, summed, along] = [0, 0, 0]
    for (let at = from; at <= to; at += 1) {
      if (taken[at]) continue
      taken[at] = 1
      power += powers[at] * ear(at)
      summed += sums[at] * ear(at)
      along += at * powers[at] * ear(at)
    }
    partials.push({ hz: (along / power) * binHz, power, summed })
  }
  return { partials, share: Math.min(1, powerIn(partials) / all) }
}

/** What is heard of the power of a frequency. */
const earAt = (hz: number): number => hz ** 2 / (hz ** 2 + EAR_HZ ** 2)

/** How loud the loudest of some frequencies is to the ear, and all of them together. */
function heardIn(
  { powers, binHz }: Spectrum,
  first: number,
  last: number,
): { readonly most: number; readonly all: number } {
  let most = 0
  let all = 0
  for (let bin = first; bin <= last; bin += 1) {
    const power = powers[bin] * earAt(bin * binHz)
    most = Math.max(most, power)
    all += power
  }
  return { most, all }
}

/** The tops among them that may be partials, the loudest first. `most` is how loud the loudest is. */
function topsIn(
  spectrum: Spectrum,
  first: number,
  last: number,
  most: number,
): { readonly bin: number; readonly power: number }[] {
  const { powers, binHz } = spectrum
  const tops: { bin: number; power: number }[] = []
  const softest = dB(SOFTEST_DB)
  for (let bin = first; bin <= last; bin += 1) {
    if (!(powers[bin] > powers[bin - 1] && powers[bin] >= powers[bin + 1])) continue
    const power = powers[bin] * earAt(bin * binHz)
    if (power * softest >= most && standsOut(spectrum, bin)) tops.push({ bin, power })
  }
  return tops.sort((a, b) => b.power - a.power)
}

interface Widths {
  readonly binHz: number
  /** What is nearer than this is one, however low it lies. */
  readonly leastHz: number
}

/** The power of each frequency: that of left and right together, and that of their sum. Both stand until the next look. */
interface Spectrum extends Widths {
  readonly powers: Float64Array
  readonly sums: Float64Array
}

/** A width at a bin, in bins: so many cents there, and no less than the least. */
const widthAt = ({ binHz, leastHz }: Widths, bin: number, cents: number): number =>
  Math.round(Math.max(leastHz, bin * binHz * (2 ** (cents / 1200) - 1)) / binHz)

/** How many bins a partial reaches to one side: all that is near, and on to where a gap parts it from the next. */
function reachOf(spectrum: Spectrum, bin: number, side: 1 | -1): number {
  const { powers, binHz } = spectrum
  const soft = powers[bin] / dB(GAP.db)
  const near = widthAt(spectrum, bin, ONE.cents)
  const far = widthAt(spectrum, bin, WAVERS_CENTS)
  // Counted from the last that is loud, since a gap may begin among what is near.
  let loud = 0
  for (let away = 1; away <= far; away += 1) {
    if (away > near && (away - loud) * binHz >= GAP.hz) break
    if (powers[bin + side * away] >= soft) loud = away
  }
  return Math.max(near, loud)
}

/** From where to where a partial is held against what lies around it, in bins to either side. */
function aroundIt(widths: Widths, bin: number): { readonly near: number; readonly far: number } {
  const near = widthAt(widths, bin, ONE.cents)
  return { near, far: Math.max(5 * near, near + 200) }
}

/** Whether a partial is louder by enough than more than half of what lies around it. */
function standsOut(spectrum: Spectrum, bin: number): boolean {
  const { powers } = spectrum
  const { near, far } = aroundIt(spectrum, bin)
  const step = Math.max(1, Math.floor((far - near) / 64))
  const by = dB(STANDS_OUT_DB)
  let around = 0
  let softer = 0
  for (let away = near; away < far; away += step) {
    if (bin - away > 0) {
      around += 1
      if (powers[bin] >= by * powers[bin - away]) softer += 1
    }
    if (bin + away < powers.length) {
      around += 1
      if (powers[bin] >= by * powers[bin + away]) softer += 1
    }
  }
  return softer > around >> 1
}

/** A transform that is kept, as making its tables takes as long as a look does, how many samples its window has, and what was made of it. */
interface Kept extends Pick<Spectrum, 'powers' | 'sums'> {
  readonly fft: PairedFft
  length: number
}

/**
 * The transforms of a thread, by their size, until something else needs their
 * memory. There are few of them: a look lasts a second at the most.
 */
const kept = new Map<number, WeakRef<Kept>>()

/** A transform of so many points, for a stretch of so many samples that comes in and goes out softly. */
function lookedThrough(size: number, length: number): Kept {
  const known = kept.get(size)?.deref()
  if (known?.length === length) return known
  const window = Float64Array.from(
    { length },
    (_, i) => Math.sin((Math.PI * (i + 0.5)) / length) ** 2,
  )
  if (known) {
    known.fft.lookThrough(window)
    known.length = length
    return known
  }
  const [powers, sums] = [new Float64Array(size / 2 + 1), new Float64Array(size / 2 + 1)]
  const made = { fft: new PairedFft(size, window), length, powers, sums }
  kept.set(size, new WeakRef(made))
  return made
}

/** The spectrum of a stretch, as far up as a partial that is looked for can reach: what lies over that is not worked out. */
function spectrumOf(channels: readonly Float32Array[], sampleRate: number, look: Look): Spectrum {
  const { from: begins, lasts } = look
  const from = Math.round(begins * sampleRate)
  const length = Math.max(0, Math.min(Math.round(lasts * sampleRate), channels[0].length - from))
  const size = 2 ** Math.ceil(Math.log2(Math.max(2 * lasts, LEAST_SEC) * sampleRate))
  const { fft, powers, sums } = lookedThrough(size, length)
  const isOne = channels.length < 2
  const widths = { binHz: sampleRate / 2 / (size / 2), leastHz: Math.max(ONE.hz, partedBy(look)) }
  const highest = Math.ceil(HIGHEST_HZ / widths.binHz)
  const reach = Math.max(aroundIt(widths, highest).far, widthAt(widths, highest, WAVERS_CENTS))
  const end = Math.min(powers.length, highest + reach + 1)
  // Two channels go through one transform, the left as its real part and the right as the other.
  fft.take(0, channels[0], from)
  fft.take(1, channels.at(1) ?? NOTHING, from)
  fft.forward()
  parted(fft, end, powers, sums)
  return { ...widths, powers, sums: isOne ? powers : sums }
}

/** Parts what two channels came to in one transform: the power of both in each of the bins up to `end`, and that of their sum. */
function parted(
  { size, re, im }: PairedFft,
  end: number,
  powers: Float64Array,
  sums: Float64Array,
): void {
  for (let bin = 0; bin < end; bin += 1) {
    const other = (size - bin) % size
    // What the left makes of it is even around the middle, and what the right makes is odd.
    const leftRe = re[bin] + re[other]
    const leftIm = im[bin] - im[other]
    const rightRe = im[bin] + im[other]
    const rightIm = re[other] - re[bin]
    powers[bin] = leftRe ** 2 + leftIm ** 2 + rightRe ** 2 + rightIm ** 2
    // Half of it, so that what is the same on both sides is as loud as it is there.
    sums[bin] = ((leftRe + rightRe) ** 2 + (leftIm + rightIm) ** 2) / 2
  }
}

const NOTHING = new Float32Array(0)
