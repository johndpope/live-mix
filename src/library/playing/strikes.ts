// Where drums are struck, and what each stroke adds to what still sounds.
//
// A drum comes in all at once over the parts of the spectrum it has, and dies
// away from there. So the spectrum is cut into parts, and a stroke is where
// many of them step up together. What a stroke adds is how much each part is
// louder after it than just before: a cymbal or a room that rings on under it
// is not its own.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { lookAt, windowOf } from './ground'

/** Time between two looks. */
export const LOOK_SEC = 0.005
const WINDOW_SEC = 0.02322
/** Edges of the parts of the spectrum: a third of an octave each, but for the lows, which a short look cannot part. */
export const EDGES_HZ = [
  20, 70, 117, 164, 211, 280, 350, 440, 560, 700, 880, 1100, 1400, 1760, 2200, 2800, 3500, 4400,
  5600, 7000, 8800, 11000, 14000, 18000,
] as const
export const PARTS = EDGES_HZ.length - 1
/** What is this far under the loudest part of the loudest moment is as nothing. */
const DEEPEST_DB = 60
/** A part that steps up by this much counts for all it can. */
const STEP_DB = 18
/** A part that steps up by less than this is taken not to have. */
const LEAST_STEP_DB = 3
/** Share of the parts that have to step up for a stroke. */
const LEAST_STROKE = 0.07
/** Two strokes are this far apart at least. */
const APART_SEC = 0.045
/** How long a stroke takes to get as loud as it will. */
const RISE_LOOKS = 8
/**
 * Where a recording is cut off at some height, every part over it stays this far
 * under it, as a share: no sound falls so fast by itself. Nobody cuts under the
 * first of these parts.
 */
const CUT = 0.01
const CUT_FROM = 15
/** The part that is cut through is as good as gone where it has less than this share of the one under it. */
const CUT_THROUGH = 0.1

/** The parts of the spectrum at every look, as powers. */
export interface Looks {
  readonly hops: number
  readonly power: Float32Array
  readonly loudest: number
  readonly round: boolean
  /** How many of the parts the recording has: those over them are taken from the last of these. */
  readonly there: number
}

/** One moment at which something is struck. */
export interface Strike {
  readonly look: number
  readonly atSec: number
  /** How surely something begins there: the share of the parts that step up. */
  readonly step: number
  /** What it adds to each part of the spectrum, in dB beside the loudest part of all; `NOTHING_DB` for none. */
  readonly adds: Float32Array
}

export const NOTHING_DB = -70

export function looksOf(samples: Float32Array, rate: number, round: boolean): Looks {
  const length = Math.round(WINDOW_SEC * rate)
  const size = 2 ** Math.ceil(Math.log2(length))
  const hops = Math.max(1, Math.ceil(samples.length / (LOOK_SEC * rate)))
  const power = new Float32Array(hops * PARTS)
  const fft = new Fft(size)
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const window = windowOf(length)
  const both = new Float64Array(2)
  const fill = (hop: number, into: Float64Array): void =>
    lookAt(samples, Math.round(hop * LOOK_SEC * rate) - (length >> 1), window, round, into)
  const bins = EDGES_HZ.map((hz) => Math.max(1, Math.round((hz * size) / rate)))
  let loudest = 0
  for (let hop = 0; hop < hops; hop += 2) {
    re.fill(0, length)
    im.fill(0, length)
    fill(hop, re)
    fill(hop + 1, im)
    fft.forward(re, im)
    for (let part = 0; part < PARTS; part += 1) {
      const from = bins[part]
      addUp(re, im, from, Math.min(size / 2, Math.max(from + 1, bins[part + 1])), both)
      const first = both[0]
      const second = both[1]
      power[hop * PARTS + part] = first
      loudest = Math.max(loudest, first)
      if (hop + 1 < hops) {
        power[(hop + 1) * PARTS + part] = second
        loudest = Math.max(loudest, second)
      }
    }
  }
  const there = fillOver(power, loudest)
  return { hops, power, loudest, round, there }
}

/** What the bins from one up to another have in each of two looks that went through one transform. */
function addUp(
  re: Float64Array,
  im: Float64Array,
  from: number,
  to: number,
  both: Float64Array,
): void {
  let first = 0
  let second = 0
  for (let k = from; k < to; k += 1) {
    const other = re.length - k
    first += (re[k] + re[other]) ** 2 + (im[k] - im[other]) ** 2
    second += (im[k] + im[other]) ** 2 + (re[other] - re[k]) ** 2
  }
  both[0] = first
  both[1] = second
}

/**
 * An old recording, or one that was made small, is cut off at some height. There
 * the last part that it has is taken to go on, since a drum that is loud just
 * under it was loud over it. It answers how many parts there are.
 */
function fillOver(power: Float32Array, loudest: number): number {
  const tops = new Float32Array(PARTS)
  for (let i = 0; i < power.length; i += 1) tops[i % PARTS] = Math.max(tops[i % PARTS], power[i])
  const nothing = loudest * 10 ** (-DEEPEST_DB / 10)
  let last = CUT_FROM
  while (tops.subarray(last + 1).some((top) => top > nothing && top > CUT * tops[last])) last += 1
  if (last === PARTS - 1) return PARTS
  if (tops[last] < CUT_THROUGH * tops[last - 1]) last -= 1
  for (let at = 0; at < power.length; at += PARTS) {
    power.fill(power[at + last], at + last + 1, at + PARTS)
  }
  return last + 1
}

/** How much of the spectrum steps up at every look, 0 to 1. What was taken to go on says nothing of its own. */
function stepsOf({ hops, power, loudest, round, there }: Looks): Float32Array {
  const floor = loudest * 10 ** (-DEEPEST_DB / 10) + 1e-30
  const level = new Float32Array(power.length)
  for (let i = 0; i < level.length; i += 1) level[i] = 10 * Math.log10(power[i] + floor)
  const at = (hop: number, part: number): number =>
    level[
      (round ? ((hop % hops) + hops) % hops : Math.min(hops - 1, Math.max(0, hop))) * PARTS + part
    ]
  const quiet = 10 * Math.log10(floor)
  const steps = new Float32Array(hops)
  for (let hop = 0; hop < hops; hop += 1) {
    let sum = 0
    for (let part = 0; part < there; part += 1) {
      const before = hop < 3 && !round ? quiet : Math.max(at(hop - 2, part), at(hop - 3, part))
      const step = Math.min(at(hop + 1, part), at(hop + 2, part)) - before
      if (step > LEAST_STEP_DB) sum += Math.min(STEP_DB, step) / STEP_DB
    }
    steps[hop] = sum / PARTS
  }
  return steps
}

/** Every moment at which something is struck. */
export function strikesOf(looks: Looks): Strike[] {
  const { hops, power, loudest, round } = looks
  const steps = stepsOf(looks)
  const apart = Math.round(APART_SEC / LOOK_SEC)
  const where = (hop: number): number =>
    round ? ((hop % hops) + hops) % hops : Math.min(hops - 1, Math.max(0, hop))
  const strikes: Strike[] = []
  for (let hop = 0; hop < hops; hop += 1) {
    if (steps[hop] < LEAST_STROKE) continue
    let highest = true
    for (let k = hop - apart; highest && k <= hop + apart; k += 1) {
      if (!round && (k < 0 || k >= hops)) continue
      const other = steps[where(k)]
      if (other > steps[hop] || (other === steps[hop] && k < hop)) highest = false
    }
    if (!highest) continue
    const adds = new Float32Array(PARTS)
    for (let part = 0; part < PARTS; part += 1) {
      let before = 0
      let after = 0
      for (let k = 2; k <= 6; k += 1) {
        if (round || hop - k >= 0) before = Math.max(before, power[where(hop - k) * PARTS + part])
      }
      for (let k = 0; k <= RISE_LOOKS; k += 1) {
        after = Math.max(after, power[where(hop + k) * PARTS + part])
      }
      const added = after > 2 * before ? after - before : 0
      adds[part] = Math.max(NOTHING_DB, 10 * Math.log10(added / (loudest + 1e-30) + 1e-9))
    }
    // What steps up just after something louder was cut off adds nothing to it.
    if (adds.every((value) => value < -DEEPEST_DB)) continue
    // The first stroke of a loop is seen coming at its end.
    const look = round && hop > hops - 5 ? 0 : hop
    strikes.push({ look, atSec: look * LOOK_SEC, step: steps[hop], adds })
  }
  return strikes.sort((a, b) => a.look - b.look)
}
