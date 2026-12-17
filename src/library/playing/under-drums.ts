// Notes under drums, as in a loop that was cut out of a song.
//
// Drums hide notes in two ways. What is struck is spread over the whole
// spectrum, but that is soon over. And a kick has a tone of its own where a bass
// plays. It brings that along every time, whatever chord it is struck in, and it
// would be heard as the lowest note of all of them. So what all kicks bring is
// taken off each of them, and what is left is asked for its notes.

import { Fft } from '../../core/devices/native/cleanup/fft'
import { type Ground, lengthsOf, lookAt, topBetween, windowOf } from './ground'
import { brightness, decibels, powerOf, shareUnder, sumsOf } from './kit'
import { EDGES_HZ, type Looks, NOTHING_DB, PARTS, type Strike } from './strikes'
import { ringsOf, type ToldBy } from './strokes'

/**
 * The stroke of a hat, a snare or a cymbal steps up over this share of the
 * spectrum, with its highs no further than this under the rest of it, in dB. One
 * that is nearly all highs steps up over less of it.
 */
const WIDE = 0.25
const BRIGHT_DB = -3
const LESS_WIDE = 0.15
const ALL_HIGHS_DB = 3
/**
 * A snare steps up as widely, and its highs may be this far under the rest, in
 * dB. They take this long at least to fall by 10 dB, where those of a hat are gone
 * sooner. At least half of what is as wide has to be such a snare, or it is hats,
 * or the knocks of a plectrum.
 */
const SNARE_DB = -18
const RATTLES_SEC = 0.045
/** To fall by 20 dB they take this many times as long at least. What somebody has cut off is gone at once. */
const DIES_AWAY = 1.2
/** It takes so many strokes of a drum to tell that there is one. */
const LEAST = 3

/**
 * A string that is plucked hard and a bell have highs as well. But these are
 * partials, which go where the notes go, where a drum is the same each time or a
 * noise. So the highs of each stroke are held against the mean of the others:
 * two noises are alike by 0.79, a noise and many others by 0.89, what is the same
 * each time by 1, and the plucks of a tune by less than this.
 */
const ALIKE = 0.78
const ALIKE_HZ = [5600, 11000] as const
const ALIKE_SEC = [-0.015, 0.0778] as const
/**
 * A note that is plucked again and again has the same partials each time as well. But
 * these stand in few places: the strongest tenth of all places has more than this share
 * of their power, where it has 0.4 of a noise's and 0.7 of that of the six tones which
 * make the hat of a box. That of a toy is made of fewer, and is over all else that is
 * struck with it.
 */
const IN_FEW = 0.8

/** What tells that there are drums in a sound, where there are others than kicks. */
export function drumsIn(
  mix: Float32Array,
  rate: number,
  looks: Looks,
  strikes: readonly Strike[],
): ToldBy | undefined {
  const there = looks.there / PARTS
  const sums = strikes.map(sumsOf)
  const hats = strikes.filter(
    ({ step }, i) =>
      step >= LESS_WIDE * there &&
      brightness(sums[i]) > (step >= WIDE * there ? BRIGHT_DB : ALL_HIGHS_DB),
  )
  if (alikeIn(mix, rate, looks, hats) >= LEAST) return 'hats'
  const rings = ringsOf(strikes, looks)
  const wide = strikes.flatMap((strike, i) =>
    strike.step >= WIDE * there && brightness(sums[i]) > SNARE_DB ? [{ strike, ...rings[i] }] : [],
  )
  const rattling = wide.filter(({ own, twenty }) => own >= RATTLES_SEC && twenty >= DIES_AWAY * own)
  const snares = alikeIn(
    mix,
    rate,
    looks,
    rattling.map(({ strike }) => strike),
  )
  return snares >= LEAST && 2 * snares >= wide.length ? 'snares' : undefined
}

/**
 * Whether what is struck has highs that are others each time. Those of a drum are
 * not, so these are the partials of notes: it is bells that somebody strikes.
 */
export function bellsIn(
  mix: Float32Array,
  rate: number,
  looks: Looks,
  strikes: readonly Strike[],
): boolean {
  const bright = strikes.filter((strike) => brightness(sumsOf(strike)) > SNARE_DB)
  return bright.length >= LEAST && 2 * alikeIn(mix, rate, looks, bright) < bright.length
}

/**
 * The tones of low drums lie anywhere. Those of notes stand on one row of semitones, by
 * this share: 1 where all stand on it, 0.85 at the most in 634 loops of drums. That is
 * asked of three notes or more, where what is struck has highs no further up than those
 * of a dull snare.
 */
const ON_ROW = 0.9
const NOTES = 3
const LINE_HZ = 180

/** Whether what is struck are the notes of a low line, each of them too short for a long look. */
export function lowLineIn(ground: Ground, strikes: readonly Strike[]): boolean {
  const bright = strikes.map((strike) => brightness(sumsOf(strike)))
  if (shareUnder(bright, 0.85) > SNARE_DB) return false
  const toneAt = tonesIn(ground, LINE_HZ)
  const tones = strikes.map(({ atSec }) => toneAt(atSec)).filter((tone) => tone < Infinity)
  const mean = (of: (turn: number) => number): number =>
    tones.reduce((sum, tone) => sum + of(2 * Math.PI * tone), 0) / tones.length
  const [x, y] = [mean(Math.cos), mean(Math.sin)]
  const off = Math.atan2(y, x) / (2 * Math.PI)
  const notes = new Set(tones.map((tone) => Math.round(tone - off)))
  return Math.hypot(x, y) > ON_ROW && notes.size >= NOTES
}

/**
 * How many of some strokes have highs like those of the others. Where a recording has
 * nothing left up there, the highest octave that it has is asked.
 */
function alikeIn(
  mix: Float32Array,
  rate: number,
  { there, round }: Looks,
  strikes: readonly Strike[],
): number {
  const to = Math.min(ALIKE_HZ[1], EDGES_HZ[there])
  const from = Math.min(ALIKE_HZ[0], to / 2)
  const window = windowOf(Math.round((ALIKE_SEC[1] - ALIKE_SEC[0]) * rate))
  const whole = 2 ** Math.ceil(Math.log2(window.length))
  const fft = new Fft(whole)
  const re = new Float64Array(whole)
  const im = new Float64Array(whole)
  const first = Math.ceil((from * whole) / rate)
  const count = Math.floor((to * whole) / rate) - first
  const all = new Float64Array(count)
  const each = strikes.map(({ atSec }) => {
    re.fill(0)
    im.fill(0)
    lookAt(mix, Math.round((atSec + ALIKE_SEC[0]) * rate), window, round, re)
    fft.forward(re, im)
    const own = Float32Array.from({ length: count }, (_, i) =>
      Math.hypot(re[first + i], im[first + i]),
    )
    const size = Math.sqrt(own.reduce((sum, value) => sum + value * value, 0)) || 1
    own.forEach((value, i) => {
      own[i] = value / size
      all[i] += own[i]
    })
    return own
  })
  return each.filter((own, at) => {
    let along = 0
    let others = 0
    own.forEach((value, i) => {
      const rest = all[i] - value
      along += value * rest
      others += rest * rest
    })
    const powers = own.map((value) => value * value).sort()
    const strongest = powers.subarray(-Math.round(count / 10))
    const few = strongest.reduce((sum, value) => sum + value, 0)
    if (few > IN_FEW && brightness(sumsOf(strikes[at])) < 0) return false
    return along > ALIKE * Math.sqrt(others)
  }).length
}

/**
 * Where no other drum is struck, a kick has no highs to be told by. Then it is
 * what brings this much of the lowest part of the spectrum within so many looks,
 * no further than that under the loudest of all, in dB.
 */
const LOWEST = [0, 1] as const
const UP_DB = 10
const COMES_IN = 12
const UNDER_DB = 16
/** Over that, from 117 to 440 Hz, it has this much less so many looks later, where the partials of a low note go on. */
const OVER_LOWEST = [2, 7] as const
const LATER = [16, 22] as const
const GONE_DB = 7.5
/**
 * And its tone is the same every time, to so many semitones: the strongest up to this,
 * from then to then. So is that of a low note which a line comes back to, but there
 * others bring as much with a higher tone than a kick has.
 */
const SAME = 0.7
const KICK_HZ = 90
const LOWEST_HZ = 25
const TONE_SEC = [0.04, 0.16] as const
/** What is this far under a tone in the octave over these, in dB, is the edge of that one: a note has begun, and no kick. */
const EDGE_DB = 25
/** The parts of the spectrum that such a kick is told to have. */
const LOWS_TO = 3

/** The kicks over notes where no other drum is struck, each as its lows alone. */
export function kicksIn(
  ground: Ground,
  { hops, power, loudest }: Looks,
  strikes: readonly Strike[],
): Strike[] {
  /** What some parts of the spectrum have from one look to another: the most, and what they have all along, in dB. */
  const over = (from: number, to: number, [first, end]: readonly [number, number]) => {
    let most = 0
    let sum = 0
    for (let look = from; look < to; look += 1) {
      const own = ground.round ? (look + hops) % hops : Math.max(0, Math.min(hops - 1, look))
      let here = 0
      for (let part = first; part < end; part += 1) here += power[own * PARTS + part]
      most = Math.max(most, here)
      sum += here
    }
    return { most: decibels(most), mean: decibels(sum / (to - from)) }
  }
  const lows = strikes.filter(({ look }) => {
    const before = over(look - 6, look - 2, LOWEST).mean
    const { most } = over(look, look + COMES_IN, LOWEST)
    return most > before + UP_DB && most > decibels(loudest) - UNDER_DB
  })
  const toneAt = tonesIn(ground, KICK_HZ)
  const tones = lows.map(({ atSec }) => toneAt(atSec))
  const kicks = lows.filter((_, i) => tones[i] < Infinity)
  if (kicks.length < LEAST) return []
  const gone = kicks.map(({ look }) => {
    const later = over(look + LATER[0], look + LATER[1], OVER_LOWEST).mean
    return over(look, look + 8, OVER_LOWEST).most - later
  })
  if (shareUnder(gone, 0.7) < GONE_DB) return []
  const highest = shareUnder(tones, 0.85)
  if (highest === Infinity || highest > shareUnder(tones, 0.15) + SAME) return []
  return kicks.map((kick) => ({
    ...kick,
    adds: kick.adds.map((value, part) => (part < LOWS_TO ? value : NOTHING_DB)),
  }))
}

/** The tone of what is struck at a time, in semitones, or no end of it where it is higher than it may be. */
function tonesIn({ samples, rate, round }: Ground, highestHz: number): (atSec: number) => number {
  const { length, whole } = lengthsOf(TONE_SEC[1] - TONE_SEC[0], rate)
  const window = windowOf(length)
  const fft = new Fft(whole)
  const re = new Float64Array(whole)
  const im = new Float64Array(whole)
  const power = (k: number): number => re[k] * re[k] + im[k] * im[k]
  const [from, to] = [LOWEST_HZ, highestHz].map((hz) => Math.ceil((hz * whole) / rate))
  return (atSec) => {
    re.fill(0)
    im.fill(0)
    lookAt(samples, Math.round((atSec + TONE_SEC[0]) * rate), window, round, re)
    fft.forward(re, im)
    let top = from
    for (let k = from; k < to; k += 1) if (power(k) > power(top)) top = k
    let over = 0
    for (let k = to; k < 2 * to; k += 1) over = Math.max(over, power(k))
    if (power(top) < Math.max(power(top + 1), over * powerOf(-EDGE_DB))) return Infinity
    return 12 * Math.log2(top + topBetween(power(top - 1), power(top), power(top + 1)))
  }
}

/** A kick has this much less of the lows than the heaviest of them at most. */
const KICK_DB = 12
/** How many looks a kick is asked for: from the one before it, which sees it coming, to where the longest has died away. */
const LOOKS = 14
/** The tone of the kicks is where they bring at least this share of what they bring most of. */
const TONE = 0.03

/**
 * Rows of a spectrum, `width` steps to each and one every `lookSec`, without the
 * tone of the kicks: where they all bring something to the lowest `low` steps,
 * nothing can be told of what else is there, so nothing is left there.
 */
export function withoutKicks(
  rows: Float32Array,
  width: number,
  low: number,
  lookSec: number,
  round: boolean,
  strikes: readonly Strike[],
): Float32Array {
  const frames = rows.length / width
  const heights = strikes.map((strike) => sumsOf(strike).low)
  const heaviest = heights.reduce((most, height) => Math.max(most, height), -Infinity)
  const kicks = strikes.flatMap(({ atSec }, i) =>
    heights[i] > heaviest - KICK_DB ? [Math.floor(atSec / lookSec)] : [],
  )
  if (kicks.length < LEAST) return rows
  const placeOf = (look: number): number => (round ? ((look % frames) + frames) % frames : look)
  const at = (look: number, step: number): number => rows[placeOf(look) * width + step] ?? 0
  const tone = Float32Array.from({ length: LOOKS * low }, (_, i) => {
    const step = i % low
    const after = Math.floor(i / low) - 1
    const brought = kicks.map((look) => at(look + after, step) - at(look - 2, step))
    return brought.sort((a, b) => a - b)[brought.length >> 1]
  })
  const most = tone.reduce((all, each) => Math.max(all, each), 0)
  const out = rows.slice()
  for (const look of kicks) {
    tone.forEach((each, i) => {
      const where = placeOf(look + Math.floor(i / low) - 1)
      if (each > TONE * most && where >= 0 && where < frames) out[where * width + (i % low)] = 0
    })
  }
  return out
}
