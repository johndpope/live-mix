// What a held note does from one moment to the next: how loud it is, where its
// weight lies among its overtones, and how far its pitch is off. Of the
// strongest places of its spectrum the phase is kept as well, so that two parts
// of the note can be laid over each other without going back to its samples.

import { Fft } from '../../core/devices/native/cleanup/fft'

/** From one moment to the next, in seconds, and how much of the note is looked at for each. */
export const HOP_SEC = 0.01
const FRAME_SEC = 0.04
/** A low note is looked at for so many of its periods, or its overtones are not told apart. */
const PERIODS = 4
/** Bands of a third of an octave, from the lowest up to where nothing counts any more. */
const [LOWEST_HZ, HIGHEST_HZ] = [50, 12_000]
/** So many of the strongest places of the spectrum are kept with their phase. */
const KEPT = 64
/** They are chosen by every so many of its moments. */
const CHOSEN_BY = 8
/** The pitch is taken from so many overtones, and from none that a vibrato could turn by more than half a turn. */
const [OVERTONES, PITCH_HZ] = [6, 1400]
/** Under this there is nothing, as a power. */
const NOTHING = 1e-14

/** What a note, or what is made of one, does at each of its moments. */
export interface Track {
  readonly count: number
  /** How loud it is, as the ear weighs it, in dB. */
  readonly level: Float64Array
  /** The same for each band, one moment after another. */
  readonly bands: Float64Array
  /** How far it is off its note, in cents. Left out where it has none. */
  readonly pitch?: Float64Array
}

/** How a note is looked at: the same for all that is held against it. */
export interface Lens {
  readonly sampleRate: number
  readonly hop: number
  readonly size: number
  readonly bandCount: number
  /** Its note, where it has one. */
  readonly hz?: number
  /** The places of the spectrum that are kept whole, and those among them that the pitch is taken from. */
  readonly kept: Int32Array
  readonly tones: Int32Array
}

export interface Moments extends Track, Lens {
  readonly channels: number
  readonly spectra: Spectra
  /** The kept places at each moment, for each channel, one after another. */
  readonly re: Float32Array
  readonly im: Float32Array
  /** All else that is in each band at each moment, as a power. */
  readonly rest: Float64Array
  /** How far each kept place turns from one frame of the recording to the next, in radians. */
  readonly turns: Float64Array
}

const bandOf = (hz: number): number => Math.floor(3 * Math.log2(hz / LOWEST_HZ))
const bandAt = ({ sampleRate, size, bandCount }: Lens, bin: number): number =>
  Math.min(bandCount - 1, Math.max(0, bandOf((bin * sampleRate) / size)))

/** How the ear weighs a tone against one of 1000 Hz, as a power: the curve that a level meter calls A. */
function weightOf(hz: number): number {
  const f = hz * hz
  const a =
    (12194 ** 2 * f * f) /
    ((f + 20.6 ** 2) * Math.sqrt((f + 107.7 ** 2) * (f + 737.9 ** 2)) * (f + 12194 ** 2))
  return (1.2589 * a) ** 2
}

/** Looks at a stretch of a recording from moment to moment. The first is at `from`. */
export function momentsIn(
  channels: readonly Float32Array[],
  sampleRate: number,
  { from, to, hz }: { from: number; to: number; hz?: number },
): Moments {
  const hop = Math.round(HOP_SEC * sampleRate)
  const longest = Math.max(FRAME_SEC, hz ? PERIODS / hz : 0) * sampleRate
  const size = 2 ** Math.ceil(Math.log2(longest))
  const count = Math.max(1, Math.floor((to - from) / hop))
  const bandCount = bandOf(Math.min(HIGHEST_HZ, sampleRate / 2.2)) + 1
  const spectra = spectraOf(channels.length, sampleRate, size)
  const tones = tonesOf(hz, sampleRate, size)
  const kept = strongest(spectra, channels, { from, hop, count, tones })
  const lens = { sampleRate, hop, size, bandCount, hz, kept, tones }
  const looked = lookedAt(spectra, channels, lens, { from, count })
  const turns = turnsOf({ ...looked, kept }, (2 * Math.PI) / size, hop)
  return { ...lens, ...trackOf(lens, looked), ...looked, turns, spectra }
}

/** Looks at something else as a note was looked at. */
export const seenAs = (
  note: Moments,
  channels: readonly Float32Array[],
  span: { from: number; count: number },
): Track => trackOf(note, lookedAt(note.spectra, channels, note, span))

/** The spectrum around any frame, for two channels at once, weighed as the ear does. */
interface Spectra {
  readonly channels: number
  /** One past the last place that counts. */
  readonly bins: number
  readonly re: readonly Float64Array[]
  readonly im: readonly Float64Array[]
  at(channels: readonly Float32Array[], frame: number): void
}

function spectraOf(wanted: number, sampleRate: number, size: number): Spectra {
  const fft = new Fft(size)
  const [a, b] = [new Float64Array(size), new Float64Array(size)]
  const window = Float64Array.from({ length: size }, (_, i) => {
    return (0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / size)) * (4 / size)
  })
  const bins = Math.min(size / 2, Math.ceil((HIGHEST_HZ * size) / sampleRate))
  const weights = Float64Array.from({ length: bins }, (_, k) => {
    const hz = (k * sampleRate) / size
    return hz < LOWEST_HZ ? 0 : Math.sqrt(weightOf(hz))
  })
  const count = Math.min(2, wanted)
  const re = Array.from({ length: count }, () => new Float64Array(bins))
  const im = Array.from({ length: count }, () => new Float64Array(bins))
  const at = ([left, right]: readonly Float32Array[], frame: number): void => {
    const first = frame - size / 2
    for (let i = 0; i < size; i += 1) {
      const from = first + i
      const inside = from >= 0 && from < left.length
      a[i] = inside ? left[from] * window[i] : 0
      b[i] = inside && count > 1 ? right[from] * window[i] : 0
    }
    fft.forward(a, b)
    for (let k = 1; k < bins; k += 1) {
      const other = size - k
      const half = weights[k] / 2
      re[0][k] = half * (a[k] + a[other])
      im[0][k] = half * (b[k] - b[other])
      if (count < 2) continue
      re[1][k] = half * (b[k] + b[other])
      im[1][k] = half * (a[other] - a[k])
    }
  }
  return { channels: count, bins, re, im, at }
}

const tonesOf = (hz: number | undefined, sampleRate: number, size: number): Int32Array => {
  if (!hz) return new Int32Array()
  const count = Math.max(1, Math.min(OVERTONES, Math.floor(PITCH_HZ / hz)))
  return Int32Array.from({ length: count }, (_, n) =>
    Math.round(((n + 1) * hz * size) / sampleRate),
  )
}

/** The places of a spectrum that hold the most, in their order, and with them those of the pitch. */
function strongest(
  spectra: Spectra,
  channels: readonly Float32Array[],
  { from, hop, count, tones }: { from: number; hop: number; count: number; tones: Int32Array },
): Int32Array {
  const powers = new Float64Array(spectra.bins)
  for (let m = 0; m < count; m += CHOSEN_BY) {
    spectra.at(channels, from + m * hop)
    for (let c = 0; c < spectra.channels; c += 1)
      for (let k = 1; k < spectra.bins; k += 1)
        powers[k] += spectra.re[c][k] ** 2 + spectra.im[c][k] ** 2
  }
  const order = Array.from(powers.keys()).sort((x, y) => powers[y] - powers[x])
  const kept = new Set([...tones, ...order.slice(0, KEPT)])
  return Int32Array.from(kept).sort()
}

/** What is seen of each moment before anything is worked out of it. */
type Looked = Pick<Moments, 're' | 'im' | 'rest' | 'channels' | 'count'>

function lookedAt(
  spectra: Spectra,
  sound: readonly Float32Array[],
  lens: Lens,
  { from, count }: { from: number; count: number },
): Looked {
  const { hop, bandCount, kept } = lens
  const { channels, bins } = spectra
  const all = kept.length * channels
  const [re, im] = [new Float32Array(count * all), new Float32Array(count * all)]
  const rest = new Float64Array(count * bandCount)
  const band = Int32Array.from({ length: bins }, (_, k) => bandAt(lens, k))
  const isKept = new Uint8Array(bins)
  for (const bin of kept) isKept[bin] = 1
  for (let m = 0; m < count; m += 1) {
    spectra.at(sound, from + m * hop)
    for (let c = 0; c < channels; c += 1) {
      const [fromRe, fromIm] = [spectra.re[c], spectra.im[c]]
      for (let k = 1; k < bins; k += 1)
        if (isKept[k] === 0) rest[m * bandCount + band[k]] += fromRe[k] ** 2 + fromIm[k] ** 2
      for (let n = 0; n < kept.length; n += 1) {
        re[m * all + c * kept.length + n] = fromRe[kept[n]]
        im[m * all + c * kept.length + n] = fromIm[kept[n]]
      }
    }
  }
  return { channels, count, re, im, rest }
}

/** How far each kept place turns in a frame of the recording, taken over the whole of it. */
function turnsOf(
  { re, im, kept, channels, count }: Pick<Moments, 're' | 'im' | 'kept' | 'channels' | 'count'>,
  perBin: number,
  hop: number,
): Float64Array {
  const all = kept.length * channels
  return Float64Array.from(kept, (bin, n) => {
    let [x, y] = [0, 0]
    for (let m = 1; m < count; m += 1)
      for (let c = 0; c < channels; c += 1) {
        const now = m * all + c * kept.length + n
        const before = now - all
        x += re[now] * re[before] + im[now] * im[before]
        y += im[now] * re[before] - re[now] * im[before]
      }
    const usual = bin * perBin
    return usual + wrapped(Math.atan2(y, x) - usual * hop) / hop
  })
}

const wrapped = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI))

/** The level, the bands and the pitch out of what is kept of each moment. */
export function trackOf(lens: Lens, { re, im, rest, channels, count }: Looked): Track {
  const { bandCount, kept } = lens
  const all = kept.length * channels
  const band = Int32Array.from(kept, (bin) => bandAt(lens, bin))
  const level = new Float64Array(count)
  const bands = new Float64Array(count * bandCount)
  for (let m = 0; m < count; m += 1) {
    const row = m * bandCount
    for (let b = 0; b < bandCount; b += 1) bands[row + b] = rest[row + b]
    for (let n = 0; n < all; n += 1)
      bands[row + band[n % kept.length]] += re[m * all + n] ** 2 + im[m * all + n] ** 2
    let sum = 0
    for (let b = 0; b < bandCount; b += 1) {
      sum += bands[row + b]
      bands[row + b] = 10 * Math.log10(bands[row + b] + NOTHING)
    }
    level[m] = 10 * Math.log10(sum + NOTHING)
  }
  const pitch = pitchOf(lens, { re, im, channels, count })
  return { count, level, bands, ...(pitch && { pitch }) }
}

/** How far the overtones have turned from one moment to the next, against what they would on their note. */
function pitchOf(
  { hz, kept, tones, hop, sampleRate }: Lens,
  { re, im, channels, count }: Pick<Moments, 're' | 'im' | 'channels' | 'count'>,
): Float64Array | undefined {
  if (!hz || tones.length === 0) return undefined
  const all = kept.length * channels
  const places = Array.from(tones, (bin) => kept.indexOf(bin))
  const perHz = (2 * Math.PI * hop) / sampleRate
  const pitch = new Float64Array(count)
  for (let m = 1; m < count; m += 1) {
    let [sum, weights] = [0, 0]
    places.forEach((n, tone) => {
      let [x, y] = [0, 0]
      for (let c = 0; c < channels; c += 1) {
        const now = m * all + c * kept.length + n
        const before = now - all
        x += re[now] * re[before] + im[now] * im[before]
        y += im[now] * re[before] - re[now] * im[before]
      }
      const own = (tone + 1) * hz
      const off = wrapped(Math.atan2(y, x) - own * perHz) / perHz
      const weight = Math.sqrt(Math.hypot(x, y))
      sum += weight * 1200 * Math.log2(Math.max(0.5, 1 + off / own))
      weights += weight
    })
    pitch[m] = weights > 0 ? sum / weights : pitch[m - 1]
  }
  if (count > 1) pitch[0] = pitch[1]
  return pitch
}
