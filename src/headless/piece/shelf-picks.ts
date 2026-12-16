// Which recordings of an instrument a note plays. The zone sampler decides
// that (cpp/devices/zone-sampler/zone_sampler.h), and its rules are followed
// here one by one, so that what it would not play need not be read.

import { type ResolvedZone } from '../../dsp/zones/zone-map'
import { type StruckNote } from './format'

/** How many zones the sampler looks at for a note, and how many of them it plays. */
const LOOKS_AT = 16
const PLAYS = 4

/** What a note plays, and what that was chosen from. */
export interface Picked {
  readonly played: readonly ResolvedZone[]
  readonly among: readonly ResolvedZone[]
}

/** What each of these notes plays, in the order they are struck. */
export function picksOf(zones: readonly ResolvedZone[], notes: readonly StruckNote[]): Picked[] {
  /** How many notes each group of takes has played. */
  const turns = new Map<number, number>()
  /** What is nearest to each key. A piece has more notes than keys. */
  const byKey = new Map<number, readonly ResolvedZone[]>()
  return notes.map(({ note, gain }) => {
    const key = nearestWhole(note)
    const onKey = byKey.get(key) ?? nearest(zones, offKey(key))
    byKey.set(key, onKey)
    const among = struck(onKey, key, nearestWhole(gain * 127))
    const played = among.filter((zone) => isItsTurn(zone, among, turns)).slice(0, PLAYS)
    for (const group of groupsOf(among)) turns.set(group, (turns.get(group) ?? 0) + 1)
    return { played, among }
  })
}

/**
 * The zones that these notes need: those they play. Left alone, what a note
 * finds nearest can be another zone than before, and a take can miss its turn.
 * What such a note was choosing from stays as well.
 */
export function neededZones(
  zones: readonly ResolvedZone[],
  notes: readonly StruckNote[],
): { zones: ResolvedZone[]; picks: Picked[] } {
  const picks = picksOf(zones, notes)
  const needed = new Set(picks.flatMap(({ played }) => played))
  for (;;) {
    const left = zones.filter((zone) => needed.has(zone))
    const astray = picksOf(left, notes).flatMap((pick, i) => (isSame(pick, picks[i]) ? [] : [i]))
    if (astray.length === 0) return { zones: left, picks }
    for (const i of astray) for (const zone of picks[i].among) needed.add(zone)
  }
}

const nearestWhole = (value: number): number => Math.min(127, Math.max(0, Math.round(value)))

/** Those of some zones that are the least far away. */
function nearest(
  zones: readonly ResolvedZone[],
  away: (zone: ResolvedZone) => number,
): ResolvedZone[] {
  const least = zones.reduce((least, zone) => Math.min(least, away(zone)), Infinity)
  return zones.filter((zone) => away(zone) === least)
}

const outside = (value: number, low: number, high: number): number =>
  Math.max(low - value, value - high, 0)

const offKey =
  (key: number) =>
  ({ loKey, hiKey }: ResolvedZone): number =>
    outside(key, loKey, hiKey)

/** What is struck of the zones nearest to a key. A key that no zone has goes to the nearest root. */
function struck(onKey: readonly ResolvedZone[], key: number, velocity: number): ResolvedZone[] {
  const near = nearest(onKey, ({ loVel, hiVel }) => outside(velocity, loVel, hiVel))
  if (near.length === 0 || offKey(key)(near[0]) === 0) return near.slice(0, LOOKS_AT)
  const byRoot = nearest(near, ({ rootKey }) => Math.abs(rootKey - key))
  // Of two that are as near as each other the first, with its layers.
  const [{ loKey, hiKey }] = byRoot
  return byRoot.filter((zone) => zone.loKey === loKey && zone.hiKey === hiKey).slice(0, LOOKS_AT)
}

/** Whether a zone sounds, or another take of its group does. A turn that no take has is played by the first. */
function isItsTurn(
  { roundRobin }: ResolvedZone,
  among: readonly ResolvedZone[],
  turns: ReadonlyMap<number, number>,
): boolean {
  if (!roundRobin) return true
  const { group, position, length } = roundRobin
  const takes = among.flatMap(({ roundRobin: other }) =>
    other?.group === group ? [other.position] : [],
  )
  const turn = ((turns.get(group) ?? 0) % length) + 1
  return position === (takes.includes(turn) ? turn : Math.min(...takes))
}

/** The groups of takes that some zones are of. */
export const groupsOf = (zones: Iterable<ResolvedZone>): Set<number> =>
  new Set([...zones].flatMap(({ roundRobin }) => (roundRobin ? [roundRobin.group] : [])))

/** Whether a note plays the same, and moves the same groups on. */
function isSame(one: Picked, other: Picked): boolean {
  const [groups, others] = [groupsOf(one.among), groupsOf(other.among)]
  return (
    one.played.length === other.played.length &&
    one.played.every((zone, i) => zone === other.played[i]) &&
    groups.size === others.size &&
    [...groups].every((group) => others.has(group))
  )
}
