// What gives away that a note goes round: each time it comes by the same place
// it does the same again. What was chance in the recording becomes a beat. Its
// level, its pitch and its loudest bands then go up and down as often in a
// second as the stretch comes round, and twice and three times as often. A note
// with a vibrato has a beat of its own, which is no fault: what the recording
// does as often by itself is taken off.

import { HOP_SEC, type Track } from './moments'

/** What goes up and down more often in a second than this is no longer counted: that is the grain of a sound and no beat. */
const FASTEST = 12
/** How far a level goes to either side before that is noticed, in dB: a swell of five seconds, and what comes back each second or sooner. */
const [SLOW, SWELL_DB, FAST, BEAT_DB] = [0.2, 1.5, 1, 0.5]
/** The pitch is noticed from so many cents on where the level is from 1 dB, and one band from so many dB. */
const [CENTS, BAND_DB] = [6, 2.5]
/** So many of the loudest bands are followed. */
const BANDS = 5
/** A note does something by itself when it does it so many times in its recording, or about as often: up to so many times more or less. */
const [TIMES, NEARLY] = [3, 1.3]

/** The level, the pitch and the loudest bands of a note, each in what is noticed of it. */
type Lines = readonly Float64Array[]

/** What a note does by itself: how far each of its lines goes up and down, by how often in a second. */
export interface Beats {
  readonly loudest: readonly number[]
  /** The first that was looked at, and from one to the next, in times a second. */
  readonly from: number
  readonly step: number
  readonly heights: readonly Float64Array[]
}

const linesOf = ({ level, bands, pitch, count }: Track, loudest: readonly number[]): Lines => {
  const bandCount = bands.length / count
  return [
    level,
    ...(pitch ? [pitch.map((cents) => cents / CENTS)] : []),
    ...loudest.map((band) =>
      Float64Array.from({ length: count }, (_, m) => bands[m * bandCount + band] / BAND_DB),
    ),
  ]
}

/** The beats that a held note has of its own. */
export function beatsIn(track: Track, counts: Float64Array): Beats {
  const loudest = Array.from(counts.keys())
    .filter((band) => counts[band] > 0)
    .sort((a, b) => counts[b] - counts[a])
    .slice(0, BANDS)
  const seconds = track.count * HOP_SEC
  const [from, step] = [TIMES / seconds, 1 / (2 * seconds)]
  const rates = Math.max(0, Math.ceil((FASTEST * NEARLY - from) / step))
  const heights = linesOf(track, loudest).map((line) => {
    const still = faded(line)
    return Float64Array.from({ length: rates }, (_, i) =>
      height(still, (from + i * step) * HOP_SEC),
    )
  })
  return { loudest, from, step, heights }
}

/** A line without its slope, faded in and out, so that nothing but what goes up and down is left. */
function faded(line: Float64Array): Float64Array {
  const count = line.length
  const middle = (count - 1) / 2
  let [sum, rise, spread] = [0, 0, 0]
  for (let i = 0; i < count; i += 1) {
    sum += line[i]
    rise += line[i] * (i - middle)
    spread += (i - middle) ** 2
  }
  const slope = spread > 0 ? rise / spread : 0
  return line.map((value, i) => {
    const share = 1 - Math.cos((2 * Math.PI * (i + 0.5)) / count)
    return (value - sum / count - slope * (i - middle)) * share
  })
}

/** How far a line goes to either side so many times a moment. */
function height(line: Float64Array, often: number): number {
  const twice = 2 * Math.cos(2 * Math.PI * often)
  // Each value is added to twice the last sum turned by one, less the one before.
  const count = line.length
  let [last, before] = [0, 0]
  for (let i = 0; i < count; i += 1) {
    const sum = line[i] + twice * last - before
    before = last
    last = sum
  }
  const power = last * last + before * before - twice * last * before
  return (2 * Math.sqrt(Math.max(0, power))) / count
}

/** How far the level goes to either side before it is noticed that it does so many times a second. */
function noticedAt(rate: number): number {
  const at = Math.log(rate / SLOW) / Math.log(FAST / SLOW)
  return SWELL_DB + (BEAT_DB - SWELL_DB) * Math.min(1, Math.max(0, at))
}

/**
 * How far it stands out that a note comes round, given what it does from once to
 * the next: up to 1 it is taken to go unnoticed, or the note does as much by
 * itself.
 */
export function beatOf(once: Track, own: Beats): number {
  const seconds = once.count * HOP_SEC
  const lines = linesOf(once, own.loudest)
  let most = 0
  for (let times = 1; times <= FASTEST * seconds; times += 1) {
    const rate = times / seconds
    const [low, high] = [rate / NEARLY, rate * NEARLY].map((at) => (at - own.from) / own.step)
    lines.forEach((line, i) => {
      let usual = 0
      if (rate >= own.from)
        for (
          let at = Math.max(0, Math.ceil(low));
          at <= high && at < own.heights[i].length;
          at += 1
        )
          usual = Math.max(usual, own.heights[i][at])
      most = Math.max(most, (height(line, times / once.count) - usual) / noticedAt(rate))
    })
  }
  return most
}
