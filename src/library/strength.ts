// How loud a soft and a hard stroke are on the keys of an instrument, by what
// was heard in its recordings and by the gains that its file gives them. What
// is played of them is one recording or several at once, and of takes that
// come in turn one.

import { type HeardIn } from './playable'
import { type InstrumentZone } from './types'

/** How loud a recording counts of which that is not known, in dB. */
const SOMEWHERE = -20
/** The strokes that pp and ff are, of 127. */
const [PP, FF] = [33, 112]

/** The lowest and the highest velocity a zone plays at. */
export const velocitiesOf = ({
  lowVelocity = 0,
  highVelocity = 127,
}: InstrumentZone): [number, number] => [lowVelocity, highVelocity]

/** How strong all is together that a stroke plays on a key, with any one of the takes that come in turn. */
interface Struck {
  readonly all: number
  /** What any one take of each group comes to in that, and each by itself. */
  readonly turns: ReadonlyMap<number, Turns>
}

interface Turns {
  any: number
  readonly each: Map<number, number>
}

/**
 * How strong all is that sounds with one of these zones for a stroke of some
 * velocity, on its own key. Of takes that come in turn it is that take beside
 * its own, and any one of them beside those of another layer.
 */
function powersOn(
  zones: readonly InstrumentZone[],
  heardIn: HeardIn,
): (zone: InstrumentZone, velocity: number) => number {
  const powers = zones.map(
    ({ sound, gainDb = 0 }) => 10 ** (((heardIn(sound)?.loudestDb ?? SOMEWHERE) + gainDb) / 10),
  )
  // Added up once for each stroke on each key: an instrument can have thousands of zones there.
  const known = new Map<string, Struck>()
  const struck = (key: number, velocity: number): Struck => {
    const before = known.get(`${key} ${velocity}`)
    if (before) return before
    let all = 0
    const turns = new Map<number, Turns>()
    zones.forEach((zone, i) => {
      const [low, high] = velocitiesOf(zone)
      const isOnKey = zone.lowNote <= key && key <= zone.highNote
      if (!isOnKey || velocity < low || velocity > high) return
      const { group, position = 0, of = 1 } = zone.turn ?? {}
      all += powers[i] / of
      if (group === undefined) return
      const its = turns.get(group) ?? { any: 0, each: new Map<number, number>() }
      its.any += powers[i] / of
      its.each.set(position, (its.each.get(position) ?? 0) + powers[i])
      turns.set(group, its)
    })
    known.set(`${key} ${velocity}`, { all, turns })
    return { all, turns }
  }
  return ({ rootNote, lowNote, highNote, turn }, velocity) => {
    const { all, turns } = struck(Math.min(highNote, Math.max(lowNote, rootNote)), velocity)
    const its = turn && turns.get(turn.group)
    if (!its) return all
    // What is left of the others can come out a hair under nothing.
    return Math.max(0, all - its.any) + (its.each.get(turn.position) ?? 0)
  }
}

/**
 * The zones of recordings that stay as they are beside each other, with what a
 * soft stroke plays on a key as loud as what the hardest does there. How hard a
 * note is struck is then heard in which of them it plays, and is made louder by
 * the sampler.
 */
export function levelled(zones: readonly InstrumentZone[], heardIn: HeardIn): InstrumentZone[] {
  const powerAt = powersOn(zones, heardIn)
  return zones.map((zone) => {
    const [own, full] = [velocitiesOf(zone)[1], 127].map((velocity) => powerAt(zone, velocity))
    // Where nothing answers to the hardest stroke there is nothing to be as loud as.
    const up = full > 0 ? 10 * Math.log10(full / own) : 0
    const gainDb = Math.round(100 * ((zone.gainDb ?? 0) + up)) / 100
    return up === 0 ? zone : { ...zone, gainDb }
  })
}

/** How many dB louder ff is than pp by the recordings alone, as most of the keys have it. */
export function recordedRange(zones: readonly InstrumentZone[], heardIn: HeardIn): number {
  const powerAt = powersOn(zones, heardIn)
  const apart = zones.flatMap((zone) => {
    const [soft, hard] = [PP, FF].map((velocity) => powerAt(zone, velocity))
    return soft > 0 && hard > 0 ? [10 * Math.log10(hard / soft)] : []
  })
  return apart.sort((a, b) => a - b).at(apart.length >> 1) ?? 0
}
