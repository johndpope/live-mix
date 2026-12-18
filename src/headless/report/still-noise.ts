// A noise up high that stands still: rain that never stops, or the hiss that
// came with a recording. An ear is soon used to it and then tires of it. What
// tells it from music is that it is there nine tenths of the time, hardly
// moves, and has no tones in it.
//
// The rows of the finished piece, a tenth of a second each, say where that can
// be. Only there is it looked at closely: in a row the gap between two fast
// strokes is as full as the strokes, and a tone lies in it as a hiss does.
// Where the rows have too little of it to be worth a word, as in most pieces,
// nothing is looked at.

import { type PlanarAudio } from '../../core/render/encode'
import { BAND_EDGES, BANDS } from '../piece/bands'
import { HOP_SEC } from '../piece/series'
import { Looks } from './looks'
import { type Spectrum } from './spectrum'

/** Two seconds in which a noise stands still. */
export interface StillNoise {
  readonly atSec: number
  /** How strong it is, and how far that stands over the mean of all that sounds in them, in dB: under nothing where it lies under that. */
  readonly power: number
  readonly over: number
  /** The bands it is in, by their numbers in a row. */
  readonly bands: readonly number[]
}

export interface Stillness {
  /** In how many times two seconds it was looked for: they begin a second apart, where anything sounds. */
  readonly of: number
  /** Those that have it. None of them where it is too seldom there to be told. */
  readonly noises: readonly StillNoise[]
}

/** How long it has to stand still, and how far apart it is looked for, in rows. */
export const STILL_ROWS = 20
const APART_ROWS = 10
/** The bands a hiss is heard in. Under them a held chord has the most of its tones, and over them hardly anything is heard. */
const FIRST = BAND_EDGES.indexOf(2239)
const LAST = BAND_EDGES.indexOf(11_220)
/** What lies this far under the rest is as good as not there, in dB, and from here on it is noticed beside what plays. */
const THERE = -27
export const NOTICED = -18
/** It is told when it is noticed in more than this share of a piece, and is there at all in more than that one. */
export const NOTICED_IN = 0.14
export const THERE_IN = 0.4
/** How much more than what is there nine tenths of the time a band may have half of the time, in dB. A noise has one more. */
const MOVES = 4
/** The least a band's own shape may be flat: the mean of its logarithms beside its mean. One in which half is a tone is under it. */
const FLAT = 0.5
/** One look is made in the time of so many: a dozen in two seconds say as much as all. */
const EVERY = 4
/** A row says a little more than a close look. What is under the limit by less is looked at. */
const ABOUT = 0.8
/** What lies this far under the mean of the piece is next to silence. */
const NEXT_TO_NOTHING = 1e-3

/** Two seconds of a sound: the row they begin at, the mean of all that sounds in them, and what of it stands still as the rows have it. */
interface Time {
  readonly row: number
  readonly whole: number
  readonly still: number
}

/** The noise that stands still in a finished sound. `rows` is the same as `bandsOf` has it. */
export function stillNoiseIn(audio: PlanarAudio, rows: Float32Array): Stillness {
  const times = timesIn(rows)
  const of = times.length
  /** Those that can have it so strong, in dB beside all that sounds in them. */
  const having = (db: number): Time[] =>
    times.filter(({ whole, still }) => still >= whole * 10 ** (db / 10) * ABOUT)
  const there = having(THERE)
  if (there.length <= THERE_IN * of || having(NOTICED).length <= NOTICED_IN * of) {
    return { of, noises: [] }
  }
  const look = (seen: Spectrum, from: number): Float64Array => seen.look(audio, from)
  const looks = new Looks(audio.sampleRate, STILL_ROWS, EVERY, look)
  return { of, noises: there.flatMap((time) => noiseIn(time, looks)) }
}

/** Every two seconds in which anything sounds. */
function timesIn(rows: Float32Array): Time[] {
  const count = rows.length / BANDS
  const powers = Float64Array.from({ length: count }, (_, row) =>
    sumOf(rows, row * BANDS, (row + 1) * BANDS),
  )
  const mean = sumOf(powers, 0, count) / count
  const times: Time[] = []
  for (let row = 0; row + STILL_ROWS <= count; row += APART_ROWS) {
    const whole = sumOf(powers, row, row + STILL_ROWS) / STILL_ROWS
    if (whole <= mean * NEXT_TO_NOTHING) continue
    let still = 0
    for (let band = FIRST; band < LAST; band += 1) {
      still += stillIn(STILL_ROWS, (n) => rows[(row + n) * BANDS + band])
    }
    times.push({ row, whole, still })
  }
  return times
}

/** The noise in two seconds that are looked at closely, where there is one. */
function noiseIn({ row, whole }: Time, all: Looks): StillNoise[] {
  const looks = all.from(row)
  const bands: number[] = []
  let power = 0
  for (let band = FIRST; band < LAST; band += 1) {
    const still = stillIn(looks.length, (n) => all.powerOf(looks[n], band))
    if (still === 0 || !isFlat(looks, all.edgeOf(band), all.edgeOf(band + 1))) continue
    bands.push(band)
    power += still
  }
  const over = 10 * Math.log10(power / whole)
  return over > THERE ? [{ atSec: row * HOP_SEC, power, over, bands }] : []
}

/** What is there nine tenths of the time, of so many powers. 0 where they move. */
function stillIn(count: number, at: (n: number) => number): number {
  const [tenth, half] = quantiles(count, at, 0.5)
  return half < tenth * 10 ** (MOVES / 10) ? tenth : 0
}

/** What so many powers are over nine tenths of the time, and what a larger share of them lies under. */
export function quantiles(
  count: number,
  at: (n: number) => number,
  share: number,
): [tenth: number, more: number] {
  // They are a dozen or two, and put in order here ten times as fast as `sort` does it.
  const sorted: number[] = []
  for (let n = 0; n < count; n += 1) {
    const value = at(n)
    let place = n
    for (; place > 0 && sorted[place - 1] > value; place -= 1) sorted[place] = sorted[place - 1]
    sorted[place] = value
  }
  const over = (its: number): number => {
    const place = its * (count - 1)
    const under = Math.floor(place)
    return sorted[under] + (place - under) * (sorted[Math.ceil(place)] - sorted[under])
  }
  return [over(0.1), over(share)]
}

/** Whether a band has no tones in it, over some looks together. */
function isFlat(looks: readonly Float64Array[], from: number, to: number): boolean {
  let [sum, logs] = [0, 0]
  for (let bin = from; bin < to; bin += 1) {
    let power = 1e-30
    for (const look of looks) power += look[bin]
    sum += power
    logs += Math.log(power)
  }
  return Math.exp(logs / (to - from)) > (FLAT * sum) / (to - from)
}

function sumOf(row: ArrayLike<number>, from: number, to: number): number {
  let sum = 0
  for (let at = from; at < to; at += 1) sum += row[at]
  return sum
}
