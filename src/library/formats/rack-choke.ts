// The pads of a drum rack that silence each other, as the hats of a kit do. A
// rack puts such pads into one group, and a stroke on one of them ends what the
// others still play. It does not end what its own pad plays, so in a map each pad
// has a number of its own and waits for the strokes of the others.

import { type RackChain } from './rack-shape'
import { type Played } from './rack-played'

/** The pad that a chain of a drum rack is on. Without a group, which is counted from 1, it ends nobody. */
export interface Pad {
  readonly group: number
  readonly key: number
}

/** The pad of a chain, or undefined where nothing ends it and it ends nothing. */
export function padOf({
  ZoneSettings: { ReceivingNote: key, ChokeGroup: group = 0 } = {},
}: RackChain): Pad | undefined {
  return key !== undefined && group >= 1 ? { group, key } : undefined
}

/**
 * The chains of one rack, with their pads told who ends whom. `next` gives a
 * number that no other pad of the file has.
 */
export function endEachOther<C extends { readonly pad?: Pad; readonly played: readonly Played[] }>(
  chains: readonly C[],
  next: () => number,
): readonly C[] {
  const groups = new Map<number, Set<number>>()
  for (const { pad, played } of chains) {
    // A pad that plays nothing here is never struck.
    if (pad && played.length > 0) {
      groups.set(pad.group, (groups.get(pad.group) ?? new Set()).add(pad.key))
    }
  }
  const chokes = new Map<string, NonNullable<Played['zone']['choke']>>()
  for (const [group, keys] of groups) {
    if (keys.size < 2) continue
    const numbers = [...keys].map((key) => [key, next()] as const)
    for (const [key, own] of numbers) {
      const by = numbers.flatMap(([, number]) => (number === own ? [] : [number]))
      chokes.set(`${group}/${key}`, { group: own, by })
    }
  }
  return chains.map((chain) => {
    const choke = chain.pad && chokes.get(`${chain.pad.group}/${chain.pad.key}`)
    if (!choke) return chain
    const played = chain.played.map((one) => ({ ...one, zone: { ...one.zone, choke } }))
    return { ...chain, played }
  })
}
