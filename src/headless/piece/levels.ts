// How loud each part is in the mix. Every part has been heard by now, so its
// level follows from what it is: the parts of a group are set against each
// other, the group is put where it belongs, and what the document says of a
// part's level counts from there.

import { groupOf, insideOf, placeOf, type Role } from './roles'
import { addTo, gainOf, type Heard, HOP_SEC, loudnessOf, pannedPower } from './series'

/** What the parts come to together, in LUFS, so that the effects of the mix always meet the same. */
const INTO_MIX = -20

/** A part as it is heard by itself over the whole piece. */
export interface HeardPart {
  readonly role: Role
  /** In dB from where its role puts it. */
  readonly level: number
  /** Its power in each tenth of a second. */
  readonly power: Float64Array
}

/**
 * The power of a part over a piece of so many tenths of a second, from that of
 * each of its sounds, `panAt` each second of it. In a piece that goes `round`
 * a sound that is not over at its end is heard at its start.
 */
export function powerOver(
  hops: number,
  sounds: readonly { readonly atSec: number; readonly heard: Heard }[],
  panAt: (sec: number) => number,
  round: boolean,
): Float64Array {
  const row = new Float64Array(hops)
  for (const { atSec, heard } of sounds) {
    const panned = heard.power.map((power, n) =>
      pannedPower(power, heard.common[n], panAt(atSec + (n + 0.5) * HOP_SEC)),
    )
    addTo(row, panned, atSec, 1, round)
  }
  return row
}

/** The gain that puts each part where it belongs, before its own `level`. One that is never heard has 1. */
export function balance(parts: readonly HeardPart[]): number[] {
  // In dB, first each against the others of its group.
  const gains = parts.map(({ role, power }) => insideOf(role) - loudnessOf(power))
  const heard = [...parts.keys()].filter((index) => Number.isFinite(gains[index]))
  for (const group of new Set(heard.map((index) => groupOf(parts[index].role)))) {
    const members = heard.filter((index) => groupOf(parts[index].role) === group)
    const up = placeOf(parts[members[0]].role) - together(parts, members, (index) => gains[index])
    for (const index of members) gains[index] += up
  }
  const up = INTO_MIX - together(parts, heard, (index) => gains[index] + parts[index].level)
  return gains.map((gain) => (Number.isFinite(gain) ? gainOf(gain + up) : 1))
}

/** How loud some of the parts are together, each turned up by so many dB. */
function together(
  parts: readonly HeardPart[],
  which: readonly number[],
  by: (index: number) => number,
): number {
  const sum = new Float64Array(Math.max(0, ...which.map((index) => parts[index].power.length)))
  for (const index of which) addTo(sum, parts[index].power, 0, gainOf(by(index)), false)
  return loudnessOf(sum)
}
