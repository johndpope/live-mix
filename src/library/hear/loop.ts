// Whether a sound is made to go round or to be played once.
//
// A sound played once comes out of silence and dies away into it. One that
// goes round has no such ends: it is cut where it would begin again, with both
// its ends as loud as the rest of it and the last moment running on into the
// first. But a drum loop begins on a hit and may end long after the last one
// has gone, and what tells it is that its length is a whole number of its own
// beats. No one of these says it for every loop, so each is weighed. The
// weights were chosen on some seventeen hundred rendered sounds, six hundred of
// them loops, and on twelve hundred pieces cut out of those loops at no
// particular place, which counted for little: a piece cut at level out of a
// steady sound is as good a loop as one that was made to be.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Heard } from '../types'
import { type Levels } from './level'
import { type Round } from './tempo'

/** The ends are as long as this, in seconds: a hit's first moment, and no more of what went before. */
const END_SEC = 0.03
/** An end this far under the sound's mean level is silent, in dB. */
const SILENT_DB = -50
/** Two ends are nothing alike when they are this far apart, in dB. */
const APART_DB = 20
/** How long the ends are whose spectra are compared, before that is brought to a power of two of samples. */
const COLOUR_SEC = 0.09
/** Bands of a third of an octave, from 40 Hz on. */
const BANDS = 27

/** Whether a sound goes round, with how sure that is. `round` is what its hits say of its length. */
export function loopOf(
  samples: Float32Array,
  rate: number,
  levels: Levels,
  seconds: number,
  round: Round | undefined,
): Heard<boolean> {
  const { power, stepSec } = levels
  const mean = power.reduce((sum, value) => sum + value, 0) / power.length
  const span = Math.min(power.length, Math.max(1, Math.round(END_SEC / stepSec)))
  const inDb = (from: number, to: number): number => {
    let sum = 0
    for (let n = from; n < to; n += 1) sum += power[n]
    return Math.max(SILENT_DB, 10 * Math.log10(sum / (to - from) / mean + 1e-12))
  }
  const start = inDb(0, span)
  const end = inDb(power.length - span, power.length)
  const last = inDb(power.length - 1, power.length)

  const open = 1 - Math.min(0, start, last) / SILENT_DB
  const level = 1 - Math.min(Math.abs(end - start), APART_DB) / APART_DB
  const long = Math.min(2, Math.max(-1, Math.log2(seconds)))
  const beats = Math.min(1.1, Math.max(0, round?.evidence ?? 0))
  // Two ends in silence join whatever they are, so how they join counts by how open they are.
  const jump = open * jumpOf(samples, rate)
  const change = open * (1 - sameColour(samples, rate))
  // With one hit or none, its ends alone say it, and a hit cut off as it dies ends softer than it began.
  const cut = round ? 0 : open * (1 - level)
  const odds = 3.4 * open + level + 0.9 * long + 5 * beats - jump - change - 3 * cut - 4
  const goes = 1 / (1 + Math.exp(-odds))
  return goes > 0.5 ? { value: true, sure: goes } : { value: false, sure: 1 - goes }
}

/**
 * How far the wave jumps from its last sample to its first, against the steps
 * it takes on either side: 0 where it runs on, 1 where it plainly does not.
 */
function jumpOf(samples: Float32Array, rate: number): number {
  const count = samples.length
  const near = Math.min(count - 1, Math.round(0.01 * rate))
  let squares = 0
  for (let i = 1; i <= near; i += 1) {
    squares += (samples[i] - samples[i - 1]) ** 2
    squares += (samples[count - i] - samples[count - i - 1]) ** 2
  }
  if (squares === 0) return 0
  const usual = Math.sqrt(squares / (2 * near))
  const steps = Math.abs(samples[0] - samples[count - 1]) / usual
  return Math.min(1, Math.max(0, (steps - 1.5) / 6))
}

/** How alike the spectra of the two ends are, 0 to 1. */
function sameColour(samples: Float32Array, rate: number): number {
  const size = 2 ** Math.max(4, Math.round(Math.log2(COLOUR_SEC * rate)))
  const fft = new Fft(size)
  const bandsAt = (from: number): Float64Array => {
    const re = new Float64Array(size)
    const im = new Float64Array(size)
    for (let i = 0; i < size; i += 1) {
      const at = from + i
      if (at < 0 || at >= samples.length) continue
      re[i] = samples[at] * Math.sin((Math.PI * (i + 0.5)) / size)
    }
    fft.forward(re, im)
    const bands = new Float64Array(BANDS)
    for (let k = 1; k < size / 2; k += 1) {
      const band = Math.floor(3 * Math.log2((k * rate) / size / 40))
      if (band >= 0 && band < BANDS) bands[band] += re[k] * re[k] + im[k] * im[k]
    }
    const all = bands.reduce((sum, value) => sum + value, 0)
    return all > 0 ? bands.map((value) => value / all) : bands
  }
  const first = bandsAt(0)
  const last = bandsAt(samples.length - size)
  return first.reduce((sum, value, i) => sum + Math.sqrt(value * last[i]), 0)
}
