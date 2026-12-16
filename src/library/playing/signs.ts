// What is seen where something new begins, at every moment, whatever its pitch.
//
// A hammer, a pick or a tongue brings highs with it that were not there a
// moment ago, and every part of the spectrum steps up at once. A bow or a
// breath brings a little of the same. Where nothing begins, the parts of the
// spectrum stay as they are or die away.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Ground, lookAt, sampleAt, windowOf } from './ground'

const SIZE = 512
/** Edges of the parts of the spectrum: a third of an octave each, from 50 Hz on. */
const FIRST_HZ = 50
const BANDS = 22
/** Levels this far under the loudest moment are as nothing. */
const DEEPEST_DB = 70

/** The level of every part of the spectrum at every moment. */
export interface Bands {
  readonly hops: number
  readonly bands: number
  /** Rows of `bands`, in dB over the floor. */
  readonly level: Float32Array
  /** First part of the spectrum over 2.5 kHz. */
  readonly highs: number
}

export function bandsOf(ground: Ground): Bands {
  const { hops, rate, samples, round } = ground
  const edges = Array.from({ length: BANDS + 1 }, (_, b) => FIRST_HZ * 2 ** (b / 3)).filter(
    (hz) => hz < rate / 2,
  )
  const bands = edges.length - 1
  const fft = new Fft(SIZE)
  const bins = edges.map((hz) => Math.max(1, Math.round((hz * SIZE) / rate)))
  const window = windowOf(SIZE)
  const re = new Float64Array(SIZE)
  const im = new Float64Array(SIZE)
  const level = new Float32Array(hops * bands)
  let loudest = 0
  const fill = (h: number, into: Float64Array): void =>
    lookAt(samples, sampleAt(ground, h) - SIZE / 2, window, round, into)
  for (let h = 0; h < hops; h += 2) {
    fill(h, re)
    fill(h + 1, im)
    fft.forward(re, im)
    for (let b = 0; b < bands; b += 1) {
      let first = 0
      let second = 0
      const to = Math.max(bins[b] + 1, bins[b + 1])
      for (let k = bins[b]; k < to; k += 1) {
        const other = SIZE - k
        const ar = re[k] + re[other]
        const ai = im[k] - im[other]
        const br = im[k] + im[other]
        const bi = re[other] - re[k]
        first += ar * ar + ai * ai
        second += br * br + bi * bi
      }
      level[h * bands + b] = first
      loudest = Math.max(loudest, first)
      if (h + 1 < hops) {
        level[(h + 1) * bands + b] = second
        loudest = Math.max(loudest, second)
      }
    }
  }
  const floor = loudest * 10 ** (-DEEPEST_DB / 10) + 1e-30
  for (let i = 0; i < level.length; i += 1) level[i] = 10 * Math.log10((level[i] + floor) / floor)
  return { hops, bands, level, highs: edges.findIndex((hz) => hz >= 2500) }
}
