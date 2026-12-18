// Which drums of a kit stop which, as a closed hat stops the open one. A file
// says it of its recordings, by the groups they are in. Whoever plays the kit
// strikes drums, each on a key with all of its layers and takes, so what is said
// of one of those is said of the drum.
//
// A file can say it of an instrument with a pitch as well, where each note is to
// end the one before it. A piece says itself how long such a note is.

import { noteName } from '../entry'
import { playable } from '../playable'
import { type InstrumentZone, type LibraryInstrument } from '../types'
import { quoted } from '../words'
import { drumsOf, type Entries } from './drums'
import { listed, short } from './sentences'

/** What ends the sound of a key. */
export interface Stopped {
  /** The keys whose strokes do. Its own is one of them only where the file says so. */
  readonly by: ReadonlySet<number>
  /** How many seconds it takes to go, where the file says that: as many as the slowest of its recordings. */
  readonly fadeSec?: number
}

const KEYS = Array.from({ length: 128 }, (_, key) => key)

/** The keys of a kit whose sound others end. None for an instrument that is no kit. */
export function stopsIn(
  entries: Entries,
  instrument: LibraryInstrument,
): ReadonlyMap<number, Stopped> {
  const stopped = stoppedKeys(instrument.zones)
  return stopped.size > 0 && isKit(entries, instrument) ? stopped : new Map()
}

/** Whether each of its recordings is played as it was meant, and none as a note: what was heard in them has no say in that. */
const isKit = (entries: Entries, instrument: LibraryInstrument): boolean =>
  drumsOf(entries, instrument) !== undefined ||
  playable(instrument, () => undefined).ends === undefined

/** The keys whose sound others end, by what the zones on each of them say. */
function stoppedKeys(zones: readonly InstrumentZone[]): Map<number, Stopped> {
  const keysOf = ({ lowNote, highNote }: InstrumentZone): number[] =>
    KEYS.slice(Math.max(0, lowNote), Math.max(0, highNote + 1))
  /** The keys whose strokes count for each group, as the bits of a number: a file can have a group for each of its zones. */
  const struck = new Map<number, bigint>()
  for (const zone of zones) {
    const { group } = zone.choke ?? {}
    if (group === undefined) continue
    const those = keysOf(zone).reduce((bits, key) => bits | (1n << BigInt(key)), 0n)
    struck.set(group, (struck.get(group) ?? 0n) | those)
  }
  const ends = new Map<number, { by: bigint; fadeSec: number }>()
  for (const zone of zones) {
    const { by = [], fadeSec = 0 } = zone.choke ?? {}
    const those = by.reduce((bits, group) => bits | (struck.get(group) ?? 0n), 0n)
    if (those === 0n) continue
    for (const key of keysOf(zone)) {
      const its = ends.get(key) ?? { by: 0n, fadeSec: 0 }
      ends.set(key, { by: its.by | those, fadeSec: Math.max(its.fadeSec, fadeSec) })
    }
  }
  return new Map(
    [...ends]
      .sort(([one], [other]) => one - other)
      .map(([key, { by, fadeSec }]) => {
        const keys = new Set(KEYS.filter((each) => (by >> BigInt(each)) & 1n))
        return [key, { by: keys, ...(fadeSec > 0 && { fadeSec }) }] as const
      }),
  )
}

// --- What is said of it -------------------------------------------------------------------

/** So many drums are named on each side of a stop, and so many stops are told. */
const NAMED = 4
const TOLD = 6

/** What an instrument's file says of its notes ending each other, in a sentence. Nothing where it says nothing. */
export function stopsSaid(entries: Entries, instrument: LibraryInstrument): string[] {
  if (stoppedKeys(instrument.zones).size === 0) return []
  const stops = stopsIn(entries, instrument)
  if (stops.size === 0) {
    return [
      'Its file has some of its notes end others, but in a piece each is as long as it is written.',
    ]
  }
  const drums = drumsOf(entries, instrument)
  const names = drums && new Map(Object.entries(drums).map(([name, key]) => [key, name]))
  // A drum can lie on several keys, and has its name on one of them.
  const isNamed = (key: number): boolean => !names || names.has(key)
  const nameOf = (key: number): string => {
    const name = names?.get(key)
    return name === undefined ? noteName(key) : quoted(short(name))
  }
  const told = clausesOf(
    [...stops].flatMap(([key, { by }]) => {
      const enders = [...by].filter(isNamed)
      return isNamed(key) && enders.length > 0 ? [[key, enders] as const] : []
    }),
    (keys) => inWords(keys.map(nameOf)),
  )
  const last = told.length > TOLD ? `${told.length - TOLD} more like these` : told.at(-1)
  const first = told.slice(0, Math.min(TOLD, told.length - (told.length > TOLD ? 0 : 1)))
  return [`As its file says, ${[...first, `${first.length > 0 ? 'and ' : ''}${last}`].join(', ')}.`]
}

/** `a, b and c`, or the first of them and how many more there are. */
const inWords = (names: readonly string[]): string =>
  names.length < 2 || names.length > NAMED
    ? listed(names, NAMED)
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/** Who stops whom, each time in a few words: those that stop each other together, and the others by what stops them. */
function clausesOf(
  stops: readonly (readonly [key: number, by: readonly number[]])[],
  names: (keys: readonly number[]) => string,
): string[] {
  const clauses: string[] = []
  const left = new Map(stops)
  const isOf = (key: number, those: readonly number[]): boolean =>
    left.get(key)?.join() === those.join()
  for (const [key, by] of stops) {
    const all = [...new Set([key, ...by])]
    const without = (one: number): number[] => all.filter((other) => other !== one)
    if (all.length < 2 || !all.every((one) => isOf(one, without(one)))) continue
    clauses.push(`${names(all)} stop each other`)
    for (const one of all) left.delete(one)
  }
  const together = new Map<string, { by: readonly number[]; those: number[] }>()
  for (const [key, by] of left) {
    const same = together.get(by.join()) ?? { by, those: [] }
    same.those.push(key)
    together.set(by.join(), same)
  }
  for (const { by, those } of together.values()) {
    const stop = by.length === 1 ? 'stops' : 'stop'
    const whom = by.join() !== those.join() ? names(those) : undefined
    const itself = by.length === 1 ? 'itself' : 'each other and themselves'
    clauses.push(`${names(by)} ${stop} ${whom ?? itself}`)
  }
  return clauses
}
