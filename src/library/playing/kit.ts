// Which drum each stroke is.
//
// No two kits sound alike: the kick of one is brighter than the snare of
// another, and a hat may have a body. But within one recording the strokes come
// in a few sorts that come again, and those stand apart. So a stroke is named
// by where the others of the same recording lie: what is highs and little else
// is a hat, of the rest those with the most lows are kicks, and what is left
// has a body and is a snare. What each sort looks like by itself is then used
// to tell what is struck together: of all the sets of drums that might be
// behind a stroke, the one that gives what is measured, with as few as will do.

import { NOTHING_DB, PARTS, type Strike } from './strikes'

export type Drum = 'kick' | 'snare' | 'hat'

/** Where the lows, the body and the edge of a drum end and its highs begin, as parts of the spectrum. */
const LOW_TO = 3
export const BODY_TO = 10
const EDGE_TO = 17
export const HIGH_FROM = 18

/** What a stroke adds in all of one stretch of the spectrum, in dB. */
export interface Sums {
  /** Under 164 Hz, where a kick is. */
  readonly low: number
  /** From 164 to 880 Hz, the body of a snare or a tom. */
  readonly body: number
  /** From 880 Hz to 4.4 kHz. */
  readonly edge: number
  /** Over 5.6 kHz, where a hat is. */
  readonly high: number
  readonly all: number
}

export const powerOf = (db: number): number => 10 ** (db / 10)
export const decibels = (power: number): number => 10 * Math.log10(power + 1e-12)

function summed(adds: Float32Array, from: number, to: number): number {
  let sum = 1e-9
  for (let part = from; part < to; part += 1)
    if (adds[part] > NOTHING_DB) sum += powerOf(adds[part])
  return decibels(sum)
}

export const sumsOf = ({ adds }: Strike): Sums => ({
  low: summed(adds, 0, LOW_TO),
  body: summed(adds, LOW_TO, BODY_TO),
  edge: summed(adds, BODY_TO, EDGE_TO),
  high: summed(adds, HIGH_FROM, PARTS),
  all: summed(adds, 0, PARTS),
})

/** The value that a share of all lie under. */
export function shareUnder(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? NaN
}

/** Where values may part in two: the middles of the widest gaps between `least` and `most`, the widest first. */
function partings(values: readonly number[], least: number, most: number, count: number): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const gaps: { wide: number; middle: number }[] = []
  for (let i = 1; i < sorted.length; i += 1) {
    const low = sorted[i - 1]
    const high = sorted[i]
    if (high < least || low > most || high - low < 1) continue
    gaps.push({ wide: high - low, middle: Math.max(least, Math.min(most, (low + high) / 2)) })
  }
  return gaps
    .sort((a, b) => b.wide - a.wide)
    .slice(0, count)
    .map(({ middle }) => middle)
}

/** What one drum looks like: its power in each part of the spectrum, as loud as it usually is. */
export type Look = Float64Array
export type Looks = Partial<Record<Drum, Look>>

/** Of strokes of one drum, what they all have: in each part, the level that a share of them lie under. */
function lookOf(
  strikes: readonly Strike[],
  which: readonly number[],
  level: (i: number) => number,
  share: number,
): Look | undefined {
  if (which.length === 0) return undefined
  const usual = shareUnder(which.map(level), 0.5)
  return Float64Array.from({ length: PARTS }, (_, part) =>
    powerOf(
      shareUnder(
        which.map((i) => strikes[i].adds[part] - level(i)),
        share,
      ) + usual,
    ),
  )
}

/** Over 5.6 kHz a kick by itself is this far under its lows at least. */
const KICK_HIGH_DB = 35
/** What is struck with a drum makes it louder and never softer, so a look is taken from its barer strokes. */
const BARE = 0.2

/** The looks of the drums there are, when what is brighter than one thing is a hat and what is heavier than another a kick. */
function looksFrom(
  strikes: readonly Strike[],
  sums: readonly Sums[],
  brightFrom: number,
  heavyFrom: number,
): Looks {
  const hats: number[] = []
  const kicks: number[] = []
  const snares: number[] = []
  sums.forEach((each, i) => {
    if (brightness(each) > brightFrom) hats.push(i)
    else if (weight(each) > heavyFrom) kicks.push(i)
    else snares.push(i)
  })
  const hat = lookOf(strikes, hats, (i) => sums[i].high, 0.5)
  const kick = lookOf(strikes, kicks, (i) => sums[i].low, BARE)
  const snare = lookOf(
    strikes,
    snares,
    (i) => decibels(powerOf(sums[i].body) + powerOf(sums[i].edge)),
    BARE,
  )
  if (kick) {
    const most = powerOf(
      shareUnder(
        kicks.map((i) => sums[i].low),
        0.5,
      ) - KICK_HIGH_DB,
    )
    for (let part = HIGH_FROM; part < PARTS; part += 1) kick[part] = Math.min(kick[part], most)
  }
  return { ...(kick && { kick }), ...(snare && { snare }), ...(hat && { hat }) }
}

/** How far the highs are over all else, in dB: over 0 for a hat. */
export const brightness = ({ low, body, edge, high }: Sums): number =>
  high - Math.max(low, body, edge)
const weight = ({ low, body }: Sums): number => low - body

/** What is this far under the loudest part of a stroke is not held against a look. */
const HELD_DB = 32
/** A part that is further off than this is as wrong as it can be. */
const WORST_DB = 15
const TURNS = 40

/** How loud each of some looks has to be to give what a stroke adds, and how far they are from it then, in dB. */
function explained(adds: Float32Array, looks: readonly Look[]): { gains: number[]; off: number } {
  let loudest = NOTHING_DB
  for (const value of adds) if (value > loudest) loudest = value
  const floor = powerOf(loudest - HELD_DB)
  const seen = Float64Array.from(adds, (value) => powerOf(value) + floor)
  const gains = looks.map(() => 1)
  const model = new Float64Array(PARTS)
  const sum = (): void => {
    model.fill(floor)
    looks.forEach((look, d) => {
      for (let part = 0; part < PARTS; part += 1) model[part] += gains[d] * look[part]
    })
  }
  for (let turn = 0; turn < TURNS; turn += 1) {
    looks.forEach((look, d) => {
      sum()
      let up = 0
      let down = 0
      for (let part = 0; part < PARTS; part += 1) {
        up += (look[part] * seen[part]) / (model[part] * model[part])
        down += look[part] / model[part]
      }
      gains[d] *= Math.sqrt(up / (down + 1e-12))
    })
  }
  sum()
  let off = 0
  for (let part = 0; part < PARTS; part += 1) {
    off += Math.min(WORST_DB, Math.abs(decibels(seen[part]) - decibels(model[part]))) ** 2
  }
  return { gains, off: Math.sqrt(off / PARTS) }
}

/** How much nearer one more drum has to bring it, in dB, to be taken to be there. */
const ONE_MORE = 0.4
/** A kick and a snare are seldom struck at once, so a snare beside a kick has to bring it nearer by this much more. */
const KICK_AND_SNARE = 0.6
/** A drum comes again about as loud as it was: each dB that one is softer than usual by more than this costs so much. */
const AS_USUAL_DB = 2
const SOFTER = 0.2
/** A drum this far under how loud it usually is is none. */
const LEAST_DB: Record<Drum, number> = { kick: -10, snare: -12, hat: -12 }

const TOGETHER: readonly (readonly Drum[])[] = [
  ['kick'],
  ['snare'],
  ['hat'],
  ['kick', 'hat'],
  ['snare', 'hat'],
  ['kick', 'snare'],
  ['kick', 'snare', 'hat'],
]

/** Where each drum is heard best. */
export const PLACE: Record<Drum, readonly [from: number, to: number]> = {
  kick: [0, LOW_TO],
  snare: [LOW_TO, EDGE_TO],
  hat: [HIGH_FROM, PARTS],
}

/** How loud a look is over some parts of the spectrum, in dB. */
export function heightOf(look: Look, [from, to]: readonly [from: number, to: number]): number {
  let sum = 0
  for (let part = from; part < to; part += 1) sum += look[part]
  return decibels(sum)
}

/** The drums behind one stroke. */
interface Named {
  readonly drums: readonly Drum[]
  /** How loud each of them is beside how loud it usually is, in dB. */
  readonly gains: readonly number[]
  /** How far what these give is from what is measured, in dB, with what each of them costs. */
  readonly cost: number
}

/** Which drums give a stroke best. */
function namedBy(adds: Float32Array, looks: Looks): Named {
  const there = (drum: Drum): boolean => {
    const look = looks[drum]
    if (!look) return false
    return summed(adds, ...PLACE[drum]) > heightOf(look, PLACE[drum]) + LEAST_DB[drum]
  }
  const can = { kick: there('kick'), snare: there('snare'), hat: there('hat') }
  const any = can.kick || can.snare || can.hat
  let best: readonly Drum[] = []
  let loud: readonly number[] = []
  let cost = Infinity
  for (const drums of TOGETHER) {
    if (any && drums.some((drum) => !can[drum])) continue
    const given = drums.flatMap((drum) => looks[drum] ?? [])
    if (given.length < drums.length) continue
    const { gains, off } = explained(adds, given)
    if (any && gains.some((gain, d) => decibels(gain) < LEAST_DB[drums[d]] - 4)) continue
    let value = off + ONE_MORE * drums.length
    if (drums.includes('kick') && drums.includes('snare')) value += KICK_AND_SNARE
    for (const gain of gains) value += SOFTER * Math.max(0, -decibels(gain) - AS_USUAL_DB)
    if (value >= cost) continue
    cost = value
    best = drums
    loud = gains.map(decibels)
  }
  return { drums: best, gains: loud, cost }
}

/** Where a kit usually parts, and what it costs a dB to part it elsewhere. */
export const BRIGHT_FROM = 0.5
const BRIGHT_COST = 0.05
const HEAVY_FROM = -7
const HEAVY_COST = 0.03
/**
 * Strokes that the choice of a parting is made on: a long recording has many more
 * of the same. They are taken by steps of this share of a turn, which falls in
 * with no pattern: every second stroke of a groove may be a hat.
 */
const ASKED = 120
const TURN = (Math.sqrt(5) - 1) / 2

/** What its drums look like by themselves: the parting that gives all strokes best. */
export function kitOf(strikes: readonly Strike[]): Looks {
  const asked = strikes.filter((_, i) => (i * TURN) % 1 < ASKED / strikes.length)
  const sums = asked.map(sumsOf)
  let best: Looks = {}
  let least = Infinity
  for (const brightFrom of [BRIGHT_FROM, ...partings(sums.map(brightness), -6, 6, 3)]) {
    const heavy = sums.filter((each) => brightness(each) <= brightFrom).map(weight)
    for (const heavyFrom of [HEAVY_FROM, ...partings(heavy, -22, 2, 4)]) {
      const looks = looksFrom(asked, sums, brightFrom, heavyFrom)
      let cost =
        HEAVY_COST * Math.abs(heavyFrom - HEAVY_FROM) +
        BRIGHT_COST * Math.abs(brightFrom - BRIGHT_FROM)
      for (const { adds } of asked) cost += Math.min(20, namedBy(adds, looks).cost) / asked.length
      if (cost >= least) continue
      least = cost
      best = looks
    }
  }
  return best.snare || !best.kick ? best : withClaps(asked, sums, best, best.kick)
}

/** What is this many times what a kick gives there is not the kick's. */
const CLEARLY = 2
/** A clap is at most this far under the lows of the kick it is on. */
const CLAP_DB = 20

/**
 * A clap that is only ever struck on a kick has no stroke of its own to be
 * learnt from: it is what some of the kicks have over the barest of them, when
 * that is more edge than highs.
 */
function withClaps(
  strikes: readonly Strike[],
  sums: readonly Sums[],
  looks: Looks,
  kick: Look,
): Looks {
  const over: Strike[] = []
  strikes.forEach((strike, i) => {
    if (brightness(sums[i]) > BRIGHT_FROM) return
    const gain = powerOf(sums[i].low - heightOf(kick, PLACE.kick))
    const adds = strike.adds.map((value, part) => {
      const left = powerOf(value) - CLEARLY * gain * kick[part]
      return left > 0 ? Math.max(NOTHING_DB, decibels(left)) : NOTHING_DB
    })
    const rest = sumsOf({ ...strike, adds })
    if (rest.edge > rest.high + 1 && rest.edge > sums[i].low - CLAP_DB)
      over.push({ ...strike, adds })
  })
  const snare = lookOf(
    over,
    over.map((_, i) => i),
    (i) => sumsOf(over[i]).edge,
    0.5,
  )
  return snare ? { ...looks, snare } : looks
}

/** Which drums every stroke is. */
export function namesOf(strikes: readonly Strike[], looks: Looks): Named[] {
  return strikes.map(({ adds }) => namedBy(adds, looks))
}
