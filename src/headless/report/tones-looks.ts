// One part of a piece, looked at moment by moment: what stands out of its
// spectrum, and how loud it is to the ear. A tone is told by its first
// partials, so nothing over 5.2 kHz is asked, and a quarter of the samples do.
//
// Left and right are looked at by themselves and their powers are added. A
// tone that is turned over on one side is heard by whoever wears headphones,
// and in the sum of both sides nobody would know that it was there.

import { type BiquadCoefficients, kWeightingCoefficients } from '../../core/analysis/loudness'
import { PairedFft } from '../../core/devices/native/cleanup/paired-fft'
import { type PlanarAudio } from '../../core/render/encode'
import { resample, resampledLength } from '../../separation/resample'
import { Bins } from './tones-bins'
import { maxOf, middle, Row } from './tones-figures'
import { thinned } from './tones-thinned'

/** The rate that a part is looked at in, and how many of its samples lie from one look to the next. */
export const TONES_RATE = 12_000
export const HOP = 300
/** Seconds from one look to the next. */
export const TONE_FRAME = HOP / TONES_RATE
/** How many samples one look takes in, 171 ms of them, and how many it is transformed with. */
export const SIZE = 2048
export const PAD = 4096
/** The frequencies that are looked at, in Hz. */
const LOWEST_HZ = 28
export const HIGHEST_HZ = 5200
/** The highest bin that is asked for, and one more. */
export const BINS = Math.trunc(HIGHEST_HZ / (TONES_RATE / PAD)) + 2
/** Of a look in which no sample is louder than this nothing is left over the floor of a line. */
const QUIET = 1e-5
/** The floor: nothing is a line that is softer than this, or than the strongest of its look by so much. */
const FLOOR = 1e-9
const UNDER_STRONGEST = 1e-6

// --- At the rate of the looks -------------------------------------------------------

/** The sides of a render at `TONES_RATE`. */
export function thinnedTo({ channels, sampleRate }: PlanarAudio): Float32Array[] {
  const by = sampleRate / TONES_RATE
  if (Number.isInteger(by)) return thinned(channels, by)
  return channels.map((side) => {
    const length = resampledLength(side.length, sampleRate, TONES_RATE)
    return resample(side, sampleRate, TONES_RATE, length)
  })
}

// --- What an ear makes of a frequency -----------------------------------------------

/** How much of the power of a frequency a filter lets through, at `turn` radians a sample. */
function throughput({ b0, b1, b2, a1, a2 }: BiquadCoefficients, turn: number): number {
  const [c1, s1] = [Math.cos(turn), -Math.sin(turn)]
  const [c2, s2] = [Math.cos(2 * turn), -Math.sin(2 * turn)]
  const over = (b0 + b1 * c1 + b2 * c2) ** 2 + (b1 * s1 + b2 * s2) ** 2
  return over / ((1 + a1 * c1 + a2 * c2) ** 2 + (a1 * s1 + a2 * s2) ** 2)
}

const WEIGHED_AT = 48_000
const weighting = kWeightingCoefficients(WEIGHED_AT)

/** How much of the power of a line at `hz` counts to the ear, as BS.1770 weighs it. */
export function earAt(hz: number): number {
  const turn = (2 * Math.PI * hz) / WEIGHED_AT
  return throughput(weighting.shelf, turn) * throughput(weighting.highpass, turn)
}

const EAR_STEPS = 16_384
const EARS = Float64Array.from({ length: EAR_STEPS / 2 + 2 }, (_, i) =>
  earAt((i * TONES_RATE) / EAR_STEPS),
)

/** The same out of a table, for what is asked a thousand times a second. */
export function earNear(hz: number): number {
  const place = (hz * EAR_STEPS) / TONES_RATE
  const under = Math.trunc(place)
  return EARS[under] + (place - under) * (EARS[under + 1] - EARS[under])
}

// --- The looks ----------------------------------------------------------------------

/** How many looks are taken at a part. */
export const framesOf = (sides: readonly Float32Array[]): number => Math.ceil(sides[0].length / HOP)

/** How a look is taken: over so many samples, transformed with so many, how many bins are asked, by how much all of it is turned up, and how many bytes are free beside the powers. */
interface Lens {
  readonly size: number
  readonly pad: number
  readonly bins: number
  readonly gain?: number
  readonly beside?: number
}

/** A window over so many samples, by which a sine peaks at its amplitude times `gain`. */
function windowOf(size: number, gain: number): Float64Array {
  const window = new Float64Array(size)
  let sum = 0
  for (let i = 0; i < size; i += 1) {
    window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 1)) / (size + 1))
    sum += window[i]
  }
  for (let i = 0; i < size; i += 1) window[i] *= (2 * gain) / sum
  return window
}

/** One look at a part after the other. */
class Looks {
  readonly frames: number
  readonly fft: PairedFft
  private readonly left: Float32Array
  private readonly right: Float32Array | null
  private readonly size: number
  private readonly bins: number
  private readonly share: number
  private readonly quiet: number
  /** The last sample so far that is no silence, and up to which one that was asked. */
  private sounds = -1
  private asked = 0

  constructor(sides: readonly Float32Array[], { size, pad, bins, gain = 1, beside }: Lens) {
    this.frames = framesOf(sides)
    this.fft = new PairedFft(pad, windowOf(size, gain), beside)
    this.left = sides[0]
    this.right = sides.length > 1 ? sides[1] : null
    this.size = size
    this.bins = bins
    // Both sides go through one transform: what is even in it is the left one, and what is odd the right.
    this.share = this.right ? 1 / 4 : 1 / 2
    this.quiet = QUIET / gain
  }

  /**
   * The power of the look around a frame's first sample, for one frame after
   * the other: a sine of amplitude A on both sides peaks at A * A.
   */
  at(frame: number): Float64Array {
    const { left, right, size, bins, fft } = this
    const from = frame * HOP - size / 2
    this.listen(Math.min(left.length, from + size))
    // Where a part rests, nothing has to be transformed.
    if (this.sounds < from) return fft.silence(bins)
    fft.take(0, left, from)
    if (right) fft.take(1, right, from)
    fft.forward()
    return fft.powers(bins, this.share)
  }

  /** Finds the last sample before `end` that is no silence. */
  private listen(end: number): void {
    const { left, right, quiet, asked } = this
    if (end <= asked) return
    this.asked = end
    for (let at = end - 1; at >= asked; at -= 1) {
      if (Math.abs(left[at]) >= quiet || (right && Math.abs(right[at]) >= quiet)) {
        this.sounds = at
        return
      }
    }
  }
}

/** Hands `visit` the power of one look at a part after the other. */
export function eachLook(
  sides: readonly Float32Array[],
  lens: Lens,
  visit: (frame: number, power: Float64Array) => void,
): void {
  const looks = new Looks(sides, lens)
  for (let frame = 0; frame < looks.frames; frame += 1) visit(frame, looks.at(frame))
}

/** Which of the tops of a row are told: from where to where, over which power, and how far under the strongest of them. */
export interface Asked {
  readonly from: number
  readonly to: number
  readonly floor: number
  readonly under: number
}

const BIN = TONES_RATE / PAD
/** The first and the last bin that are asked. */
const firstOf = ({ from }: Asked): number => Math.max(1, Math.trunc(from / BIN))
const lastOf = ({ to }: Asked): number => Math.min(PAD / 2 - 1, Math.trunc(to / BIN))

/** How far beside its bin a top lies: where that of a parabola through three logarithms does. */
function besideBin(low: number, mid: number, high: number): number {
  const bend = Math.min(low - 2 * mid + high, -1e-9)
  return Math.max(-0.5, Math.min(0.5, (0.5 * (low - high)) / bend))
}

/** Hands `found` every top of a row of power, at its place between the bins. */
export function eachTop(
  power: ArrayLike<number>,
  asked: Asked,
  found: (hz: number, power: number) => void,
): void {
  const [first, last] = [firstOf(asked), lastOf(asked)]
  const least = Math.max(asked.floor, maxOf(power, first, last + 1) * asked.under)
  for (let k = first; k <= last; k += 1) {
    const here = power[k]
    if (!(here > least && here > power[k - 1] && here >= power[k + 1])) continue
    const low = Math.log(power[k - 1] + 1e-30)
    const mid = Math.log(here)
    const high = Math.log(power[k + 1] + 1e-30)
    const beside = besideBin(low, mid, high)
    found((k + beside) * BIN, Math.exp(mid - 0.25 * (low - high) * beside))
  }
}

// --- Noise --------------------------------------------------------------------------

/**
 * A look is noise where all of it is louder than its loudest line by more than
 * `over`, as an ear weighs both, and nothing in it holds its place: the mean of
 * the looks of half a second is flat in noise, and there a tone or a hum is
 * louder by `stands` than what lies on either side of it. That of a tone that
 * glides is flat as well, but such a tone is nearly all there is. One that
 * comes in is as broad as noise for a moment, so noise is what lasts for so
 * many looks in a row.
 */
const NOISE = { over: 4, stands: 10, keeps: 0.9, lasts: 20 } as const
/** The loudest of so many bins of the mean is held against those from `near` to `far` bins beside it. */
const BESIDE = { of: 24, near: 6, far: 14 } as const
/** All the bins of a line together are so many times as strong as its top. */
const LINE = (1.5 * PAD) / SIZE
const EAR_OF_BIN = Float64Array.from({ length: BINS }, (_, k) => earAt((k * TONES_RATE) / PAD))

/** Tells the looks at a part that are noise, in which every other place is a top and none is one of a tone. */
export class Noise {
  private lasts = 0

  constructor(private readonly bins: Bins) {}

  /** Whether the look that `bins` took in last has nothing to follow: it is silent, or noise and nothing else, as those before it were. */
  hasNoLine(power: Float64Array): boolean {
    const { all, most } = this.bins
    const bar = LINE * NOISE.over * most
    // The sum was taken in two halves, and is asked again bin by bin where the last of its digits would tell.
    const isNear = most > 0 && Math.abs(all - bar) < 1e-9 * bar
    const isBroad = (isNear ? heardIn(power) : all) > bar
    this.lasts = isBroad && !this.holdsOne() ? this.lasts + 1 : 0
    return most === 0 || this.lasts > NOISE.lasts
  }

  /** Whether a line holds its place in the mean. */
  private holdsOne(): boolean {
    const { mean } = this.bins
    for (let from = Math.trunc((LOWEST_HZ * PAD) / TONES_RATE); from < BINS; from += BESIDE.of) {
      let k = from
      for (let x = from; x < Math.min(BINS, from + BESIDE.of); x += 1) if (mean[x] > mean[k]) k = x
      const under = middle(mean, Math.max(0, k - BESIDE.far), k - BESIDE.near + 1)
      const over = middle(mean, k + BESIDE.near, Math.min(BINS, k + BESIDE.far + 1))
      if (mean[k] > NOISE.stands * Math.max(under, over)) return true
    }
    return false
  }
}

/** How loud all bins of a look are to the ear. */
const heardIn = (power: Float64Array): number =>
  power.reduce((all, each, k) => all + each * EAR_OF_BIN[k], 0)

/** The tops of every look at a part, one look after the other. A look that is noise has none. */
export interface Tops {
  readonly frames: number
  /** Where the tops of each frame begin in the two rows. */
  readonly start: Uint32Array
  readonly hz: Float64Array
  readonly power: Float64Array
}

/** Who adds up some looks at a part while they go by, and how many sums that takes at a time. */
interface Adding {
  readonly sums: number
  take(frame: number, bins: Bins): void
}

/** How soft a top can be that anybody asks for: so many dB under the loudest of the part and under that of its look, and so soft at all, as the ear weighs it. */
interface Softest {
  readonly part: number
  readonly look: number
  readonly level: number
}

/** What is asked of every look at a part. */
const ASKED: Asked = { from: LOWEST_HZ, to: HIGHEST_HZ, floor: FLOOR, under: UNDER_STRONGEST }
const [FIRST, LAST] = [firstOf(ASKED), lastOf(ASKED)]
/** The least and the most that `earNear` comes to no further than half a bin from each bin. */
const EAR_BESIDE = Array.from({ length: BINS }, (_, k) =>
  EARS.subarray(Math.max(0, ((k - 0.5) * EAR_STEPS) / PAD), ((k + 0.5) * EAR_STEPS) / PAD + 1),
)
const EAR_LEAST = Float64Array.from(EAR_BESIDE, (ears) => Math.min(...ears))
const EAR_MOST = Float64Array.from(EAR_BESIDE, (ears) => Math.max(...ears))
/** What is left out for being too soft is softer by more than the last digits of a figure. */
const SURELY = 1 - 1e-6

/** The tops of a part, look after look. */
class TopsFound {
  private readonly start: Uint32Array
  private readonly hz = new Row()
  private readonly level = new Row()
  private readonly noise: Noise
  /** The loudest top so far is no softer than this to the ear. */
  private loudest = 0

  constructor(
    private readonly bins: Bins,
    private readonly frames: number,
    private readonly softest?: Softest,
  ) {
    this.start = new Uint32Array(frames + 1)
    this.noise = new Noise(bins)
  }

  /** Takes in a look whose powers stand in the memory of its bins. */
  take(frame: number, power: Float64Array): void {
    const { bins } = this
    this.start[frame] = this.hz.length
    bins.takeIn()
    if (this.noise.hasNoLine(power)) return
    const count = bins.findTops(FIRST, LAST, FLOOR, UNDER_STRONGEST)
    this.write(power, count, this.leastOf(power, count))
  }

  /** What a top has to come to at the least for anybody to ask for it. 0 where all of them are asked for. */
  private leastOf(power: Float64Array, count: number): number {
    const { softest, bins } = this
    if (!softest) return 0
    let loudest = 0
    for (let i = 0; i < count; i += 1) {
      const heard = power[bins.tops[i]] * EAR_LEAST[bins.tops[i]]
      if (heard > loudest) loudest = heard
    }
    this.loudest = Math.max(this.loudest, loudest)
    const ofPart = this.loudest * 10 ** (-softest.part / 10)
    return (
      Math.max(ofPart, loudest * 10 ** (-softest.look / 10), 10 ** (softest.level / 10)) * SURELY
    )
  }

  /** Writes down where the tops lie that may come to `least`, and how strong they are. */
  private write(power: Float64Array, count: number, least: number): void {
    const { hz, level } = this
    const { tops } = this.bins
    for (let i = 0; i < count; i += 1) {
      const k = tops[i]
      if (least > 0 && !canReach(power, k, least)) continue
      const low = Math.log(power[k - 1] + 1e-30)
      const mid = Math.log(power[k])
      const high = Math.log(power[k + 1] + 1e-30)
      const beside = besideBin(low, mid, high)
      hz.push((k + beside) * BIN)
      level.push(Math.exp(mid - 0.25 * (low - high) * beside))
    }
  }

  done(): Tops {
    const { frames, start, hz, level } = this
    start[frames] = hz.length
    return { frames, start, hz: hz.done(), power: level.done() }
  }
}

/**
 * Whether the top at a bin may come to `least` for the ear. The parabola goes
 * over its bin by no more than the eighth root of what the stronger of the two
 * bins beside it is to the softer one.
 */
function canReach(power: Float64Array, k: number, least: number): boolean {
  const lacks = least / (power[k] * EAR_MOST[k])
  if (lacks < 1) return true
  const low = power[k - 1] + 1e-30
  const high = power[k + 1] + 1e-30
  const fourth = lacks * lacks * (lacks * lacks)
  return Math.max(low, high) > Math.min(low, high) * fourth * fourth
}

/**
 * The tops of a part that is turned up by `gain`. `adding` is handed every look
 * as it goes by. With `softest` those are left out that are softer.
 */
export function topsOf(
  sides: readonly Float32Array[],
  gain: number,
  { adding, softest }: { readonly adding?: Adding; readonly softest?: Softest } = {},
): Tops {
  const sums = adding?.sums ?? 0
  const beside = Bins.bytesFor(BINS, sums)
  const looks = new Looks(sides, { size: SIZE, pad: PAD, bins: BINS, gain, beside })
  const bins = new Bins(looks.fft, { weights: EAR_OF_BIN, keeps: NOISE.keeps, sums })
  const found = new TopsFound(bins, looks.frames, softest)
  for (let frame = 0; frame < looks.frames; frame += 1) {
    found.take(frame, looks.at(frame))
    adding?.take(frame, bins)
  }
  return found.done()
}

/** How loud a part is to the ear in every frame, as a power: a look of 85 ms, weighed. */
export function powerToEar(sides: readonly Float32Array[]): Float32Array {
  const [size, bins] = [1024, 513]
  const weight = Float64Array.from({ length: bins }, (_, k) => earAt((k * TONES_RATE) / size) / 1.5)
  const looks = new Looks(sides, { size, pad: size, bins })
  const out = new Float32Array(looks.frames)
  for (let frame = 0; frame < looks.frames; frame += 1)
    out[frame] = weighed(looks.at(frame), weight)
  return out
}

/** What some powers come to, each times its weight. */
function weighed(power: Float64Array, weight: Float64Array): number {
  let sum = 0
  for (let k = 0; k < weight.length; k += 1) sum += power[k] * weight[k]
  return sum
}
