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

/**
 * How strong all is that sounds with one of these zones for a stroke of some
 * velocity, on its own key. Of takes that come in turn it is that take beside
 * its own, and any one of them beside those of another layer.
 */
function powersOn(
  zones: readonly InstrumentZone[],
  heardIn: HeardIn,
): (zone: InstrumentZone, velocity: number) => number {
  const powerOf = ({ sound, gainDb = 0 }: InstrumentZone): number =>
    10 ** (((heardIn(sound)?.loudestDb ?? SOMEWHERE) + gainDb) / 10)
  return ({ rootNote, lowNote, highNote, turn }, velocity) => {
    const key = Math.min(highNote, Math.max(lowNote, rootNote))
    return zones.reduce((sum, other) => {
      const [low, high] = velocitiesOf(other)
      const isOnKey = other.lowNote <= key && key <= other.highNote
      if (!isOnKey || velocity < low || velocity > high) return sum
      if (turn && other.turn?.group === turn.group) {
        return other.turn.position === turn.position ? sum + powerOf(other) : sum
      }
      return sum + powerOf(other) / (other.turn?.of ?? 1)
    }, 0)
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
