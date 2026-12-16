// Which strokes are toms.
//
// A tom is a skin with no wires under it. A moment after it is struck one low
// tone is left and next to no highs, where a snare still rattles, and that tone
// lies higher than the one of the kick beside it. Toms are few, and no two of
// them alike, so they are not learnt from one another as the other drums are
// (./kit.ts): each is told by itself, and before the rest, which would be taken
// for something between a kick and a tom if they were learnt together.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Ground, lookAt, windowOf } from './ground'
import { BODY_TO, decibels, HIGH_FROM, sumsOf } from './kit'
import { LOOK_SEC, type Looks, PARTS, type Strike } from './strikes'

/** What is left of a stroke is asked from so long after it, for so long at most, and until the next one. */
const AFTER_SEC = 0.015
const LONG_SEC = 0.105
/** Its tone is looked for between these. */
const LOWEST_HZ = 35
const HIGHEST_HZ = 500
/** Most toms are near this, and what lies an octave off either way seldom is one. */
const MIDDLE_HZ = 130
/** Highs further under the lows than this are as good as none, in dB. */
const NO_HIGHS_DB = 50
/** How far the lowest part is over the body counts up to here, and down to there. */
const WEIGHT_DB = [-25, 15] as const

/** What is left of a stroke a moment later. */
interface Left {
  /** The strongest of its low tones, in octaves over the middle of the toms. */
  readonly tone: number
  /** How much of all that is low is in that tone. */
  readonly share: number
  /** How far its highs are over its lows, in dB: far under 0 where nothing rattles. */
  readonly high: number
  /** How far its lowest part is over its body as it is struck, in dB. */
  readonly weight: number
}

const between = (value: number, least: number, most: number): number =>
  Math.max(least, Math.min(most, value))

/** What is left of every stroke. */
function leftOf(ground: Ground, spectra: Looks, strikes: readonly Strike[]): Left[] {
  const { samples, rate, round, seconds } = ground
  const size = 2 ** Math.ceil(Math.log2(2 * LONG_SEC * rate))
  const fft = new Fft(size)
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const perHz = size / rate
  /** The power in some parts of the spectrum, from one look to another. */
  const over = (from: number, to: number, part: number, until: number): number => {
    let sum = 1e-30
    for (let look = from; look < to; look += 1) {
      const at = round ? look % spectra.hops : Math.min(spectra.hops - 1, look)
      for (let p = part; p < until; p += 1) sum += spectra.power[at * PARTS + p]
    }
    return sum
  }
  return strikes.map((strike, i) => {
    const next = strikes[i + 1]?.atSec ?? seconds + (round ? strikes[0].atSec : 0)
    const until = Math.min(AFTER_SEC + LONG_SEC, next - strike.atSec)
    const window = windowOf(between(Math.round((until - AFTER_SEC) * rate), 8, size))
    re.fill(0)
    im.fill(0)
    lookAt(samples, Math.round((strike.atSec + AFTER_SEC) * rate), window, round, re)
    fft.forward(re, im)
    const power = (k: number): number => re[k] * re[k] + im[k] * im[k]
    let all = 1e-30
    let top = 1
    for (let k = Math.ceil(LOWEST_HZ * perHz); k < HIGHEST_HZ * perHz; k += 1) {
      all += power(k)
      if (power(k) > power(top)) top = k
    }
    // A tone is as wide as the look at it makes it.
    const wide = (1.2 * size) / window.length
    let own = 0
    for (let k = Math.max(1, Math.floor(top - wide)); k <= top + wide; k += 1) own += power(k)
    const from = strike.look + Math.round(AFTER_SEC / LOOK_SEC) + 2
    const to = Math.max(from + 1, strike.look + Math.round(until / LOOK_SEC) - 3)
    const high = decibels(over(from, to, HIGH_FROM, PARTS) / over(from, to, 0, BODY_TO))
    const { low, body } = sumsOf(strike)
    return {
      tone: Math.log2(Math.max(1, top) / perHz / MIDDLE_HZ),
      share: Math.min(1, own / all),
      high: between(high, -NO_HIGHS_DB, 0),
      weight: between(low - body, ...WEIGHT_DB),
    }
  })
}

/** A kick leaves a tone of its own, no highs and no more body than this over its lows. */
const KICK = { share: 0.35, high: -8, weight: -12 } as const
/** Its tone comes again: this near, in octaves, and in this share of all that may be kicks. */
const AGAIN_OCTAVES = 0.25
const AGAIN = 0.15
/** Where nothing may be a kick it is taken to lie here: at 60 Hz. */
const USUAL_KICK = Math.log2(60 / MIDDLE_HZ)

/** The tone of the kick: the lowest one that comes again. */
function kickOf(left: readonly Left[]): number {
  const tones = left
    .filter(({ tone, share, high, weight }) => {
      return tone < 0 && share > KICK.share && high < KICK.high && weight > KICK.weight
    })
    .map(({ tone }) => tone)
    .sort((a, b) => a - b)
  const least = Math.max(2, AGAIN * tones.length)
  for (const tone of tones) {
    const near = tones.filter((other) => other >= tone && other <= tone + AGAIN_OCTAVES)
    if (near.length >= least) return near[near.length >> 1]
  }
  return tones[0] ?? USUAL_KICK
}

/**
 * What speaks for each stroke being a tom, as a log of odds: the least of what
 * speaks for it against a snare and against a kick. Found by holding the toms
 * of seventeen kits against their other drums.
 */
export function tomOdds(ground: Ground, spectra: Looks, strikes: readonly Strike[]): number[] {
  const left = leftOf(ground, spectra, strikes)
  const kick = kickOf(left)
  return left.map(({ tone, share, high, weight }) => {
    const noSnare = -0.408 * high + 0.194 * weight - 7.5
    const noKick = 2.5 * between(tone - kick, -0.5, 1.5) + 4.4 * share - 7.8 * Math.abs(tone) - 1.7
    return Math.min(noSnare, noKick)
  })
}
