// The notes that a sound is made of at one moment. A string that rings is a row
// of them, each at a pitch of its own, and by them two recordings of one string
// are known for the same, and one that was cut rings on.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Channels } from './measures'

/** A window whose side lobes are 92 dB down, so that a strong note is not taken for others beside it. */
const WINDOW = [0.35875, -0.48829, 0.14128, -0.01168]
/** A note is stronger than the so many bins to each side of it, this far over what lies about it, and no further than this under the strongest. */
const NEXT = 2
const ABOUT = 32
const OVER = 25
const UNDER = 1e-6
/** A note is all that lies so many bins to each side of its strongest: that far reaches the window. */
const REACHES = 4
/** The most notes that are looked at. */
const MOST = 48
/** What lies far under this pitch, in Hz, is hardly heard. */
const HEARD_HZ = 400

/** What reads the powers of a sound in stretches of `size` frames, a power of two. */
export interface SpectrumReader {
  readonly size: number
  /** The power in each bin about frame `middle`, of all channels together. What lies outside is silence. */
  readonly powers: (channels: Channels, middle: number) => Float64Array
}

/** One note of a sound. */
export interface Partial {
  /** Its pitch, in cycles a frame. */
  readonly pitch: number
  readonly power: number
  /** The power of what lies between it and the others: only one bin in eight about it has less. */
  readonly hiss: number
}

export const windowOf = (size: number): Float64Array =>
  Float64Array.from({ length: size }, (_, i) =>
    WINDOW.reduce((sum, part, k) => sum + part * Math.cos((2 * Math.PI * k * i) / size), 0),
  )

export function spectrumReader(size: number): SpectrumReader {
  const fft = new Fft(size)
  const window = windowOf(size)
  const [re, im] = [new Float64Array(size), new Float64Array(size)]
  return {
    size,
    powers: (channels, middle) => {
      const from = Math.round(middle) - size / 2
      const powers = new Float64Array(size / 2)
      for (const channel of channels) {
        for (let i = 0; i < size; i += 1) re[i] = window[i] * (channel[from + i] ?? 0)
        im.fill(0)
        fft.forward(re, im)
        for (let k = 0; k < powers.length; k += 1) powers[k] += re[k] * re[k] + im[k] * im[k]
      }
      return powers
    },
  }
}

/** The notes of a stretch from its powers, the strongest first, but for those under `lowest` cycles a frame. Hiss has none. */
export function partialsIn(powers: Float64Array, lowest: number): Partial[] {
  const size = 2 * powers.length
  const first = Math.max(NEXT, Math.ceil(lowest * size))
  const last = powers.length - NEXT
  let most = 0
  for (let k = first; k < last; k += 1) most = Math.max(most, powers[k])
  const found: Partial[] = []
  for (let k = first; k < last; k += 1) {
    const power = powers[k]
    if (power <= UNDER * most) continue
    if (powers[k - 1] >= power || powers[k + 1] > power) continue
    if (powers[k - NEXT] >= power || powers[k + NEXT] > power) continue
    const about = powers.slice(Math.max(0, k - ABOUT), k + ABOUT + 1).sort()
    if (power < OVER * about[about.length >> 1]) continue
    // Where the top is between the bins, as a parabola through their logarithms has it.
    const [a, b, c] = [powers[k - 1], power, powers[k + 1]].map((value) => Math.log(value + 1e-300))
    const pitch = (k + (a - c) / (2 * (a - 2 * b + c))) / size
    found.push({ pitch, power, hiss: about[about.length >> 3] })
  }
  return found.sort((a, b) => b.power - a.power).slice(0, MOST)
}

/** The powers of a stretch as they are heard: the less, the lower they lie. */
export const asHeard = (powers: Float64Array, rate: number): Float64Array =>
  powers.map((power, k) => {
    const under = (2 * powers.length * HEARD_HZ) / (k * rate)
    return power / (1 + under * under) ** 2
  })

/** How much of the power of a stretch these notes of it have, up to 1. What lies under `lowest` is not counted. */
export function shareOf(powers: Float64Array, notes: readonly Partial[], lowest: number): number {
  const size = 2 * powers.length
  const isNote = new Uint8Array(powers.length)
  for (const { pitch } of notes) {
    const at = Math.round(pitch * size)
    isNote.fill(1, Math.max(0, at - REACHES), at + REACHES + 1)
  }
  let [own, all] = [0, 0]
  for (let k = Math.ceil(lowest * size); k < powers.length; k += 1) {
    all += powers[k]
    own += isNote[k] * powers[k]
  }
  return all > 0 ? own / all : 0
}
