// Drums that end each other, as an SFZ file says it. Each region can be in a
// group and can name one group whose strokes end it, as a closed hat ends the
// open one. A file also has regions that nobody hears and that are there only
// to end others: a pedal that closes a hat ends more than its own sound does. A
// map has no such zones, so what is heard on their keys counts for their groups
// as well. Where that makes it several groups, those get one number together.

import { repeated } from './report'
import { type Zone } from './zone-map'

/** What a region says of who ends whom. Groups count from 1: 0 and what is under it are none. */
export interface Ending {
  /** The group it is in, and the one whose strokes end it. */
  readonly group?: number
  readonly offBy?: number
  /** How long it takes to go, where the file says that. */
  readonly fadeSec?: number
}

/** What a region says of it, in words and in numbers. What makes no sense is `said`. */
export function endingOf(
  words: ReadonlyMap<string, string>,
  numbers: ReadonlyMap<string, number>,
  said: string[],
): Ending {
  const groupIn = (name: string): number | undefined => {
    const number = Math.round(numbers.get(name) ?? 0)
    return number >= 1 ? number : undefined
  }
  const offBy = groupIn('off_by')
  const time = numbers.get('off_time')
  // Whoever writes a time and no mode means the time.
  const mode = words.get('off_mode') ?? (time === undefined ? 'fast' : 'time')
  if (offBy !== undefined && !['fast', 'normal', 'time'].includes(mode)) {
    said.push(`off_mode=${repeated(mode)} is not a way to end a sound`)
  }
  const fadeSec =
    mode === 'normal' ? numbers.get('ampeg_release') : mode === 'time' ? time : undefined
  return { group: groupIn('group'), offBy, fadeSec }
}

/** A region that is struck with its keys, heard or not. */
export interface Struck {
  zone: Zone
  readonly ending: Ending
}

/**
 * No key is under more regions that nobody hears than this, and no more groups
 * than there are keys end one sound. A file that is made to have more is read
 * as far, or a short one could ask for more numbers than there is room for.
 */
const MOST_ON_A_KEY = 16
const MOST_ENDERS = 128

/**
 * Tells the zones that are heard who ends whom, and hands back those of the
 * others that come to nothing, since nothing is heard on their keys. Where
 * nobody ends anybody the zones stay as they are: groups are there to count
 * voices as well.
 */
export function endEachOther<T extends Struck>(
  heard: readonly Struck[],
  unheard: readonly T[],
): T[] {
  const awaited = new Set(heard.flatMap(({ ending: { offBy } }) => offBy ?? []))
  const under = unheardOn(
    unheard.filter(({ ending: { group } }) => group !== undefined && awaited.has(group)),
  )
  const used = new Set<T>()
  const groupsOf = heard.map(({ zone, ending: { group } }) => {
    const groups = groupsUnder(zone, under, used)
    if (group !== undefined) groups.add(group)
    return [...groups]
  })

  const taken = new Set(groupsOf.flat())
  const together = new Map<string, number>()
  let free = 1
  const numberOf = (groups: readonly number[]): number | undefined => {
    if (groups.length < 2) return groups[0]
    const known = together.get(groups.join())
    if (known !== undefined) return known
    while (taken.has(free)) free += 1
    taken.add(free)
    together.set(groups.join(), free)
    return free
  }
  const numbers = groupsOf.map(numberOf)

  /** The numbers whose strokes end what waits for a group of the file. */
  const enders = new Map<number, Set<number>>()
  groupsOf.forEach((groups, i) => {
    for (const group of groups) {
      const those = enders.get(group) ?? new Set()
      if (those.size < MOST_ENDERS) enders.set(group, those.add(numbers[i] ?? group))
    }
  })
  const left = unheard.filter((one) => !used.has(one))
  if (![...awaited].some((group) => enders.has(group))) return left
  heard.forEach(({ zone, ending: { offBy, fadeSec } }, i) => {
    const group = numbers[i]
    const by = offBy === undefined ? undefined : enders.get(offBy)
    if (group === undefined && !by) return
    zone.choke = {
      ...(group !== undefined && { group }),
      ...(by && { by: [...by], ...(fadeSec !== undefined && { fadeSec }) }),
    }
  })
  return left
}

/** What nobody hears on each key. */
function unheardOn<T extends Struck>(regions: readonly T[]): T[][] {
  const under = Array.from({ length: 128 }, (): T[] => [])
  for (const region of regions) {
    const { rootKey, loKey = rootKey, hiKey = rootKey } = region.zone
    for (let key = Math.max(0, loKey); key <= Math.min(127, hiKey); key += 1) {
      if (under[key].length < MOST_ON_A_KEY) under[key].push(region)
    }
  }
  return under
}

/** The groups that every stroke of a zone counts for by what nobody hears of it, which is `used` for that then. */
function groupsUnder<T extends Struck>(
  { rootKey, loKey = rootKey, hiKey = rootKey, loVel = 0, hiVel = 127 }: Zone,
  under: readonly (readonly T[])[],
  used: Set<T>,
): Set<number> {
  const keys = under.slice(Math.max(0, loKey), Math.min(127, hiKey) + 1)
  const over = ({ zone }: T): boolean => (zone.loVel ?? 0) <= loVel && (zone.hiVel ?? 127) >= hiVel
  let groups = new Set(keys[0]?.filter(over).flatMap(({ ending: { group } }) => group ?? []))
  for (const key of keys) {
    if (groups.size === 0) return groups
    const here = new Set(key.filter(over).map(({ ending: { group } }) => group))
    groups = new Set([...groups].filter((group) => here.has(group)))
  }
  for (const one of keys.flat()) {
    if (one.ending.group !== undefined && groups.has(one.ending.group)) used.add(one)
  }
  return groups
}
