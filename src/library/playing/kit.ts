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

type Place = readonly [from: number, to: number]
const BODY: Place = [LOW_TO, BODY_TO]
const EDGE: Place = [BODY_TO, EDGE_TO]
/** Where each drum is heard best. */
export const PLACE: Record<Drum, Place> = {
  kick: [0, LOW_TO],
  snare: [LOW_TO, EDGE_TO],
  hat: [HIGH_FROM, PARTS],
}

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

/** Where values part in two, and how far their gap there is from where they usually do, at its nearer end. */
interface Parting {
  readonly at: number
  readonly off: number
}

/** Where values usually part, and the middles of their widest gaps between `least` and `most`. */
function partings(
  values: readonly number[],
  usual: number,
  least: number,
  most: number,
  count: number,
): Parting[] {
  const sorted = [...values].sort((a, b) => a - b)
  const gaps: (Parting & { readonly wide: number })[] = []
  for (let i = 1; i < sorted.length; i += 1) {
    const low = sorted[i - 1]
    const high = sorted[i]
    if (high < least || low > most || high - low < 1) continue
    const at = Math.max(least, Math.min(most, (low + high) / 2))
    gaps.push({ at, off: Math.max(0, low - usual, usual - high), wide: high - low })
  }
  const widest = gaps.sort((a, b) => b.wide - a.wide).slice(0, count)
  return [{ at: usual, off: 0 }, ...widest]
}

/** What one drum looks like: its power in each part of the spectrum, as loud as it usually is. */
export type Look = Float64Array
export type Looks = Partial<Record<Drum, Look>>

/**
 * Of strokes of one drum, what they all have: in each part, the level that a share
 * of them lie under. It is as loud as they usually are in the place where that
 * drum is heard.
 */
function lookOf(strikes: readonly Strike[], place: Place, share: number): Look | undefined {
  if (strikes.length === 0) return undefined
  const levels = strikes.map(({ adds }) => summed(adds, ...place))
  const look = Float64Array.from({ length: PARTS }, (_, part) =>
    powerOf(
      shareUnder(
        strikes.map(({ adds }, i) => adds[part] - levels[i]),
        share,
      ),
    ),
  )
  const scale = powerOf(shareUnder(levels, 0.5) - heightOf(look, place))
  return look.map((value) => value * scale)
}

/** What is struck with a drum makes it louder and never softer, so a look is taken from its barer strokes. */
const BARE = 0.2

/** The looks of the drums there are, when what is brighter than one thing is a hat and what is heavier than another a kick. */
function looksFrom(
  strikes: readonly Strike[],
  sums: readonly Sums[],
  brightFrom: number,
  heavyFrom: number,
): Looks {
  const hats: Strike[] = []
  const kicks: Strike[] = []
  const snares: Strike[] = []
  strikes.forEach((strike, i) => {
    if (lightness(sums[i]) > brightFrom) hats.push(strike)
    else if (weight(sums[i]) > heavyFrom) kicks.push(strike)
    else snares.push(strike)
  })
  const kick = lookOf(kicks, PLACE.kick, BARE)
  const snare = lookOf(snares, PLACE.snare, BARE)
  const hat = lookOf(hats, PLACE.hat, 0.5)
  if (kick && !isKick(kick, hat, snare !== undefined)) {
    // Where no hats are looked for there are notes, and what lies under a snare may be one.
    const under = snare && !hat && brightFrom < Infinity ? kickWithout(snare, kicks) : undefined
    return under ? { kick: under, snare } : looksFrom(strikes, sums, brightFrom, Infinity)
  }
  return { ...(kick && { kick }), ...(snare && { snare }), ...(hat && { hat }) }
}

/** How far the highs are over all else, in dB: over 0 for a hat. */
export const brightness = ({ low, body, edge, high }: Sums): number =>
  high - Math.max(low, body, edge)
/** The hats of some boxes lie lower, but what is under 880 Hz of them is this far under the rest. No snare has so little. */
const BODILESS_DB = 20
/** The same where a hat may lie lower than its highs. */
const lightness = (sums: Sums): number => {
  const under = decibels(powerOf(sums.low) + powerOf(sums.body))
  const over = decibels(powerOf(sums.edge) + powerOf(sums.high))
  return Math.max(brightness(sums), over - under - BODILESS_DB)
}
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
/** Over notes a low note that begins may be taken for a kick: of 228 that were softer than this 175 were none. */
const LEAST_OVER_NOTES_DB: Record<Drum, number> = { ...LEAST_DB, kick: -6 }

const TOGETHER: readonly (readonly Drum[])[] = [
  ['kick'],
  ['snare'],
  ['hat'],
  ['kick', 'hat'],
  ['snare', 'hat'],
  ['kick', 'snare'],
  ['kick', 'snare', 'hat'],
]

/** How loud a look is over some parts of the spectrum, in dB. */
export function heightOf(look: Look, [from, to]: Place): number {
  let sum = 0
  for (let part = from; part < to; part += 1) sum += look[part]
  return decibels(sum)
}

/** The drums behind one stroke. */
interface Named {
  readonly drums: readonly Drum[]
  /** How far what these give is from what is measured, in dB, with what each of them costs. */
  readonly cost: number
}

/** Which drums give a stroke best. */
function namedBy(adds: Float32Array, looks: Looks, least = LEAST_DB): Named {
  const there = (drum: Drum): boolean => {
    const look = looks[drum]
    if (!look) return false
    return summed(adds, ...PLACE[drum]) > heightOf(look, PLACE[drum]) + least[drum]
  }
  const can = { kick: there('kick'), snare: there('snare'), hat: there('hat') }
  const any = can.kick || can.snare || can.hat
  let best: readonly Drum[] = []
  let cost = Infinity
  for (const drums of TOGETHER) {
    if (any && drums.some((drum) => !can[drum])) continue
    const given = drums.flatMap((drum) => looks[drum] ?? [])
    if (given.length < drums.length) continue
    const { gains, off } = explained(adds, given)
    let value = off + ONE_MORE * drums.length
    if (drums.includes('kick') && drums.includes('snare')) value += KICK_AND_SNARE
    for (const gain of gains) value += SOFTER * Math.max(0, -decibels(gain) - AS_USUAL_DB)
    if (value >= cost) continue
    cost = value
    best = drums
  }
  return { drums: best, cost }
}

/** Where a kit usually parts, and what it costs a dB to part it elsewhere. */
export const BRIGHT_FROM = 0.5
const BRIGHT_COST = 0.05
const HEAVY_FROM = -7
const HEAVY_COST = 0.03
/** What each sort of drum costs: strokes that are all alike part in two by chance as well. */
const EACH_SORT = 0.1
/** A kick has lows no further under its body than this in its barest strokes. What has less is a snare over a low note. */
const LEAST_LOWS_DB = -5
/**
 * Strokes that the choice of a parting is made on: a long recording has many more
 * of the same. They are taken by steps of this share of a turn, which falls in
 * with no pattern: every second stroke of a groove may be a hat.
 */
const ASKED = 120
const TURN = (Math.sqrt(5) - 1) / 2

/** What its drums look like by themselves: the parting that gives all strokes best. */
export function kitOf(strikes: readonly Strike[], withHats: boolean): Looks {
  const asked = strikes.filter((_, i) => (i * TURN) % 1 < ASKED / strikes.length)
  const sums = asked.map(sumsOf)
  let best: Looks = {}
  let least = Infinity
  const brights = withHats
    ? partings(sums.map(lightness), BRIGHT_FROM, -6, 6, 3)
    : [{ at: Infinity, off: 0 }]
  for (const bright of brights) {
    const heavy = sums.filter((each) => lightness(each) <= bright.at).map(weight)
    for (const weighty of partings(heavy, HEAVY_FROM, -22, 2, 4)) {
      const looks = looksFrom(asked, sums, bright.at, weighty.at)
      let cost = BRIGHT_COST * bright.off + HEAVY_COST * weighty.off
      cost += EACH_SORT * Object.keys(looks).length
      for (const { adds } of asked) cost += Math.min(20, namedBy(adds, looks).cost) / asked.length
      if (cost >= least) continue
      least = cost
      best = looks
    }
  }
  return best.snare || !best.kick ? best : withClaps(asked, sums, best, best.kick)
}

/** The barest kicks have highs at least this far under their lows: so had 128 of 130, and 11 of 219 snares. */
const BARE_HIGHS_DB = 20
/**
 * From 880 Hz to 4.4 kHz they have this much less than their lows, what a hat
 * brings there left out: so had all of 91, and 4 of 12 snares that have lows.
 */
const BARE_EDGE_DB = 11

/** The highs of a clap or a snare are at most this far over its edge. Those of a hat are further. */
const RATTLE_HIGHS_DB = 6

/**
 * Whether what was learnt for a kick can be one. Where hats and snares do not
 * both stand beside it, it has to be bare as well. A hat may be on every one of
 * its strokes, and louder there than by itself, so its highs tell nothing then:
 * what lies under them is asked, less what a hat as loud as they are has there.
 */
function isKick(look: Look, hat: Look | undefined, besideSnares: boolean): boolean {
  const low = heightOf(look, PLACE.kick)
  if (low <= heightOf(look, BODY) + LEAST_LOWS_DB) return false
  const high = heightOf(look, PLACE.hat)
  if (!hat) {
    const edge = heightOf(look, EDGE)
    const hatOnEach = high > edge + RATTLE_HIGHS_DB && edge < low - BARE_EDGE_DB
    return hatOnEach || high < low - BARE_HIGHS_DB
  }
  const ofHat = powerOf(high - heightOf(hat, PLACE.hat) + heightOf(hat, EDGE))
  return besideSnares || powerOf(heightOf(look, EDGE)) - ofHat < powerOf(low - BARE_EDGE_DB)
}

/** What is this many times what a drum gives there is not that drum's. */
const CLEARLY = 2

/** What is left of a stroke without one drum, which is as loud in it as the stroke is in one place. */
function without(strike: Strike, drum: Look, place: Place): Strike {
  const beside = powerOf(summed(strike.adds, ...place) - heightOf(drum, place))
  const adds = strike.adds.map((value, part) =>
    decibels(Math.max(0, powerOf(value) - CLEARLY * beside * drum[part])),
  )
  return { ...strike, adds }
}

/** Without the snare that is on it a kick has a body this far under its lows. A deeper snare has more. */
const BARE_BODY_DB = 10

/** In a march each kick may have a snare on it. Then the kick is what those strokes have without that snare. */
function kickWithout(snare: Look, strikes: readonly Strike[]): Look | undefined {
  const rest = strikes.map((strike) => without(strike, snare, PLACE.snare))
  const kick = lookOf(rest, PLACE.kick, BARE)
  if (!kick) return undefined
  return heightOf(kick, BODY) < heightOf(kick, PLACE.kick) - BARE_BODY_DB ? kick : undefined
}

/** A clap is at most this far under the lows of the kick it is on. */
const CLAP_DB = 20

/**
 * A clap that is only ever struck on a kick has no stroke of its own to be learnt
 * from: it is what some of the kicks have over the barest of them, when that is no
 * hat.
 */
function withClaps(
  strikes: readonly Strike[],
  sums: readonly Sums[],
  looks: Looks,
  kick: Look,
): Looks {
  const over = strikes.flatMap((strike, i): Strike[] => {
    const { low } = sums[i]
    if (low < heightOf(kick, PLACE.kick) + LEAST_DB.kick) return []
    const rest = without(strike, kick, PLACE.kick)
    const { edge, high } = sumsOf(rest)
    return edge > high - RATTLE_HIGHS_DB && edge > low - CLAP_DB ? [rest] : []
  })
  const snare = lookOf(over, EDGE, 0.5)
  return snare ? { ...looks, snare } : looks
}

/** Which drums every stroke is. */
export function namesOf(strikes: readonly Strike[], looks: Looks, overNotes: boolean): Named[] {
  const least = overNotes ? LEAST_OVER_NOTES_DB : LEAST_DB
  return strikes.map(({ adds }) => namedBy(adds, looks, least))
}
