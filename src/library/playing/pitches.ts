// How strongly every pitch is there, moment by moment.
//
// A note is a row of partials at whole multiples of it, with nothing halfway
// between them. So a pitch is as strong as what lies at its multiples, less
// half of what lies between each and the next, and only the first multiple and
// the primes are asked in full: the note an octave under has all its even
// multiples where this note has its own, and would be as strong if those were
// counted. The roots of the magnitudes are taken, as the ear does about, so
// that one loud partial does not make a note by itself. This is the measure of
// Camacho and Harris (2008), but that what lies under a note does not speak
// against it: in a recording that is often another note.
//
// Low notes need a longer look than high ones, to part their partials, and a
// longer look says less of when. So there are two.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Ground, lengthsOf, lookAt, sampleAt, windowOf } from './ground'

/** The lowest and the highest note looked for: from the lowest key of a piano, since an electronic bass goes there. */
export const LOWEST = 21
export const HIGHEST = 103
export const PITCHES = HIGHEST - LOWEST + 1
/** Steps to a semitone. */
export const FINE = 4

/** How long the two looks are, before they are brought to a power of two of samples. */
const LONG_SEC = 0.1393
const SHORT_SEC = 0.0697
/** Under the first of these notes only the long look is asked, over the second only the short one. */
const LONG_UNDER = 42
const SHORT_OVER = 54
/** What each multiple counts for: those that a lower octave has as well count for half. */
export const SHARES = [1, 1, 1, 0.5, 1, 0.5, 1, 0.5]
/** Multiples whose levels are added up to say how loud a pitch is. */
const PARTIALS = 8

export const hzOf = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** What is known of every pitch at every moment. */
export interface PitchMap {
  readonly hops: number
  /** 1 where the wave itself is as good as silent. A look is longer than a rest may be, and sees over it. */
  readonly silent: Uint8Array
  /** How strong each step of pitch is: rows of `PITCHES * FINE`, 1 at best, under 0 for what is not there. */
  readonly strength: Float32Array
  /** How loud the partials of each pitch are together: rows of `PITCHES`. */
  readonly level: Float32Array
}

/** This far under its loudest moment a note has died away, and what goes on is a room. */
const OVER_DB = 20

/** Where a pitch has died away between two moments: after the last of them at which it is not far under its loudest. */
export function diedAway({ level }: PitchMap, pitch: number, from: number, to: number): number {
  let most = 0
  for (let hop = from; hop < to; hop += 1) most = Math.max(most, level[hop * PITCHES + pitch])
  let until = to
  while (until > from + 1 && level[(until - 1) * PITCHES + pitch] < most * 10 ** (-OVER_DB / 20)) {
    until -= 1
  }
  return until
}

/** Where to read a spectrum, and what each reading counts for. */
interface Reading {
  /** Readings of step `s` are those from `from[s]` to `from[s + 1]`. */
  readonly from: Uint32Array
  readonly bin: Uint16Array
  readonly part: Float32Array
  readonly weight: Float32Array
}

/** The readings that say how strong each step of pitch is. `share` is what this look counts for at a note. */
function strengthReading(hzPerBin: number, bins: number, share: (note: number) => number): Reading {
  const from = new Uint32Array(PITCHES * FINE + 1)
  const bin: number[] = []
  const part: number[] = []
  const weight: number[] = []
  for (let step = 0; step < PITCHES * FINE; step += 1) {
    from[step] = bin.length
    const note = LOWEST + (step - (FINE - 1) / 2) / FINE
    const own = share(note)
    if (own <= 0) continue
    const hz = hzOf(note)
    let squares = 0
    const first = bin.length
    const read = (at: number, value: number): void => {
      const where = at / hzPerBin
      const low = Math.floor(where)
      if (low < 1 || low + 1 >= bins) return
      bin.push(low)
      part.push(where - low)
      weight.push(value)
      squares += value * value
    }
    for (let multiple = 1; multiple <= SHARES.length; multiple += 1) {
      const each = SHARES[multiple - 1] / Math.sqrt(multiple)
      if (multiple * hz >= (bins - 2) * hzPerBin) break
      read(multiple * hz, each)
      read((multiple + 0.5) * hz, -each / 2)
    }
    for (let i = first; i < bin.length; i += 1) weight[i] *= own / Math.sqrt(squares)
  }
  from[PITCHES * FINE] = bin.length
  return {
    from,
    bin: Uint16Array.from(bin),
    part: Float32Array.from(part),
    weight: Float32Array.from(weight),
  }
}

/** Where the partials of each pitch lie in a spectrum, 0 where they are over it, and what this look counts for. */
interface LevelReading {
  readonly share: Float32Array
  readonly bin: Uint16Array
}

function levelReading(
  hzPerBin: number,
  bins: number,
  shareOf: (note: number) => number,
): LevelReading {
  const share = new Float32Array(PITCHES)
  const bin = new Uint16Array(PITCHES * PARTIALS)
  for (let pitch = 0; pitch < PITCHES; pitch += 1) {
    share[pitch] = shareOf(LOWEST + pitch)
    for (let h = 1; h <= PARTIALS; h += 1) {
      const where = Math.round((h * hzOf(LOWEST + pitch)) / hzPerBin)
      if (where + 1 < bins) bin[pitch * PARTIALS + h - 1] = where
    }
  }
  return { share, bin }
}

/** One length of look at every moment. */
class Look {
  readonly bins: number
  readonly hzPerBin: number
  private readonly fft: Fft
  private readonly window: Float64Array
  private readonly re: Float64Array
  private readonly im: Float64Array

  constructor(
    seconds: number,
    private readonly ground: Ground,
  ) {
    const { length, whole } = lengthsOf(seconds, ground.rate)
    this.fft = new Fft(whole)
    this.bins = whole / 2
    this.hzPerBin = ground.rate / whole
    this.window = windowOf(length)
    this.re = new Float64Array(whole)
    this.im = new Float64Array(whole)
  }

  /** The roots of the magnitudes at two moments, the first `hop` and the one after it. */
  at(hop: number, first: Float32Array, second: Float32Array): void {
    const { re, im, bins } = this
    this.fill(hop, re)
    this.fill(hop + 1, im)
    this.fft.forward(re, im)
    for (let k = 0; k < bins; k += 1) {
      const other = (2 * bins - k) % (2 * bins)
      const ar = 0.5 * (re[k] + re[other])
      const ai = 0.5 * (im[k] - im[other])
      const br = 0.5 * (im[k] + im[other])
      const bi = 0.5 * (re[other] - re[k])
      first[k] = Math.sqrt(Math.sqrt(ar * ar + ai * ai))
      second[k] = Math.sqrt(Math.sqrt(br * br + bi * bi))
    }
  }

  private fill(hop: number, into: Float64Array): void {
    const { ground, window } = this
    const { length } = window
    lookAt(ground.samples, sampleAt(ground, hop) - (length >> 1), window, ground.round, into)
    into.fill(0, length)
  }
}

/** A moment this far under the loudest one is silent. */
export const SILENT_DB = 48

function silentIn(ground: Ground): Uint8Array {
  const { samples, hops } = ground
  const power = new Float64Array(hops)
  for (let hop = 0; hop < hops; hop += 1) {
    const to = Math.min(samples.length, sampleAt(ground, hop + 1))
    for (let i = Math.max(0, sampleAt(ground, hop - 1)); i < to; i += 1)
      power[hop] += samples[i] ** 2
  }
  const floor = 10 ** (-SILENT_DB / 10) * power.reduce((most, value) => Math.max(most, value), 0)
  return Uint8Array.from(power, (value) => (value > floor ? 0 : 1))
}

export function pitchMapOf(ground: Ground): PitchMap {
  const { hops } = ground
  const steps = PITCHES * FINE
  const strength = new Float32Array(hops * steps)
  const level = new Float32Array(hops * PITCHES)
  const longShare = (note: number): number =>
    Math.min(1, Math.max(0, (SHORT_OVER - note) / (SHORT_OVER - LONG_UNDER)))
  for (const [seconds, share] of [
    [LONG_SEC, longShare],
    [SHORT_SEC, (note: number) => 1 - longShare(note)],
  ] as const) {
    const look = new Look(seconds, ground)
    const { bins, hzPerBin } = look
    const reading = strengthReading(hzPerBin, bins, share)
    const loud = levelReading(hzPerBin, bins, share)
    const first = new Float32Array(bins)
    const second = new Float32Array(bins)
    for (let hop = 0; hop < hops; hop += 2) {
      look.at(hop, first, second)
      addStrength(first, reading, strength, hop * steps)
      addLevel(first, loud, level, hop * PITCHES)
      if (hop + 1 < hops) {
        addStrength(second, reading, strength, (hop + 1) * steps)
        addLevel(second, loud, level, (hop + 1) * PITCHES)
      }
    }
  }
  return { hops, silent: silentIn(ground), strength, level }
}

function addStrength(roots: Float32Array, reading: Reading, into: Float32Array, at: number): void {
  let squares = 0
  for (let k = 1; k < roots.length; k += 1) squares += roots[k] * roots[k]
  // With next to nothing there, nothing is strong.
  const norm = Math.sqrt(squares) + 1e-4
  const { from, bin, part, weight } = reading
  for (let step = 0; step < from.length - 1; step += 1) {
    let sum = 0
    for (let i = from[step]; i < from[step + 1]; i += 1) {
      const low = bin[i]
      sum += weight[i] * (roots[low] + part[i] * (roots[low + 1] - roots[low]))
    }
    into[at + step] += sum / norm
  }
}

function addLevel(
  roots: Float32Array,
  { share, bin }: LevelReading,
  into: Float32Array,
  at: number,
): void {
  for (let pitch = 0; pitch < PITCHES; pitch += 1) {
    if (share[pitch] <= 0) continue
    let sum = 0
    for (let i = pitch * PARTIALS; i < (pitch + 1) * PARTIALS && bin[i] > 0; i += 1) {
      const where = bin[i]
      const most = Math.max(roots[where - 1], roots[where], roots[where + 1])
      sum += most * most
    }
    into[at + pitch] += share[pitch] * sum
  }
}
