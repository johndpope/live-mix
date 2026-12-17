// The groups of an .exs file that silence each other, as those of the hats of a
// kit do. They have one number for that, and nothing says more of it. A stroke
// ends what the others still play. It does not end what its own group plays,
// since a hat of a real kit has three notes at once. Nor does it end what other
// groups play on its own key: they are the layers of one drum with it.

import { type ZoneChoke } from '../../dsp/zones/zone-map'
import { type Range } from './ranges'

/** What a zone plays when a key is struck: on which keys, and in which group. */
export interface Playing {
  readonly group: number
  /** The number that the group has together with those it silences. 0 is none. */
  readonly cuts: number
  readonly keys: readonly Range[]
}

/** No more drums than there are keys end one sound. A file that is made to have more is read as far. */
const MOST = 128

/** Who ends whom, by the groups. One that ends nobody is not among them. */
export function chokesOf(playing: readonly Playing[]): ReadonlyMap<number, ZoneChoke> {
  /** The keys of each group, as the bits of a number, by what the groups have together. */
  const together = new Map<number, Map<number, bigint>>()
  for (const { group, cuts, keys } of playing) {
    if (cuts === 0) continue
    const groups = together.get(cuts) ?? new Map<number, bigint>()
    let bits = groups.get(group) ?? 0n
    for (const [first, last] of keys) bits |= (2n << BigInt(last)) - (1n << BigInt(first))
    together.set(cuts, groups.set(group, bits))
  }
  const chokes = new Map<number, ZoneChoke>()
  let count = 0
  for (const groups of together.values()) {
    /** One for all groups on the same keys. */
    const numbers = new Map<bigint, number>()
    for (const keys of groups.values()) {
      if (!numbers.has(keys) && numbers.size < MOST) numbers.set(keys, (count += 1))
    }
    for (const [group, keys] of groups) {
      const by = [...numbers].flatMap(([those, number]) => ((those & keys) === 0n ? [number] : []))
      if (by.length > 0) chokes.set(group, { group: numbers.get(keys), by })
    }
  }
  return chokes
}
