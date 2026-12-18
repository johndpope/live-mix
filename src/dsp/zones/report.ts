// What a format reader gives back besides the zone map, and what a writer
// gives back besides the text: nothing a file asks for is dropped silently.

import { type ZoneMap } from './zone-map'

/** Something a file asks for that a zone map cannot say. */
export interface UnsupportedFeature {
  /** The opcode, attribute or element as the file names it (`ampeg_decay`, `sample@tags`, `<effects>`). */
  name: string
  /** How many zones (or places in the file) asked for it. */
  count: number
}

/** A file read into a zone map. Reading never throws: a file that makes no sense gives no zones and says why. */
export interface ParsedInstrument {
  map: ZoneMap
  /** Envelope times the file sets for the whole instrument, for the device's Attack and Release. */
  hints: { attackSec?: number; releaseSec?: number }
  /**
   * How much louder a hard note is than a soft one, in dB, by what the file
   * says of its level alone: from a velocity of 33, which is pp, to one of
   * 112, which is ff. Absent where the file says nothing that is understood.
   */
  rangeDb?: number
  unsupported: UnsupportedFeature[]
  warnings: string[]
}

/** A zone map written out as a file's text. */
export interface WrittenInstrument {
  text: string
  /** What the format could not hold. */
  warnings: string[]
}

/** Counts what a reader could not use, by name, in the order first met. */
export class Tally {
  private readonly counts = new Map<string, number>()

  add(name: string, times = 1): void {
    this.counts.set(name, (this.counts.get(name) ?? 0) + times)
  }

  list(): UnsupportedFeature[] {
    return [...this.counts.entries()].map(([name, count]) => ({ name, count }))
  }
}

/** A value as it is repeated in a warning: a section can hand a long one down to all of its zones. */
export const repeated = (value: string): string => value.slice(0, 80)

/** The value most of `values` share, and whether they all do. */
export function mostCommon(values: readonly number[]): { value?: number; uniform: boolean } {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  let best: number | undefined
  let most = 0
  for (const [value, count] of counts) {
    if (count > most) {
      best = value
      most = count
    }
  }
  return { value: best, uniform: counts.size <= 1 }
}

/** How loud a zone is struck, as a gain, and at which velocities it plays. */
export interface StruckZone {
  loVel?: number
  hiVel?: number
  gainAt: (velocity: number) => number
}

const [PP, FF] = [33, 112]
/** What is struck softer than this is silent, as a gain. */
const SILENT = 1e-5

/** The `rangeDb` of some zones: each of the two notes is as loud as most of those are that it plays. */
export function rangeDbOf(zones: readonly StruckZone[]): number | undefined {
  if (zones.length === 0) return undefined
  const gainAt = (velocity: number): number => {
    const played = zones.filter(
      ({ loVel = 0, hiVel = 127 }) => loVel <= velocity && velocity <= hiVel,
    )
    const those = played.length > 0 ? played : zones
    const { value = 1 } = mostCommon(those.map((zone) => zone.gainAt(velocity)))
    return Math.max(SILENT, value)
  }
  return Math.round(2000 * Math.log10(gainAt(FF) / gainAt(PP))) / 100
}

/** A gain that goes by the velocity as far as `share` says, from 0 for not at all to 1 for all of it. */
export function gainBy(share: number): (velocity: number) => number {
  const by = Math.min(1, Math.max(0, share))
  return (velocity) => 1 - by + (by * velocity) / 127
}

/** A number as a file wants it: no exponent, no trailing zeros, six decimals at most. */
export function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value)
  return value.toFixed(6).replace(/\.?0+$/, '')
}

const NOTE_OFFSETS: Readonly<Record<string, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }

/** A key as a number or a note name (`c4`, `F#3`, `eb2`); `middleC` is the octave number of key 60. */
export function parseKey(text: string, middleC = 4): number | undefined {
  const trimmed = text.trim()
  if (/^-?\d+$/.test(trimmed)) return Number(trimmed)
  const match = /^([a-gA-G])([#b]?)(-?\d+)$/.exec(trimmed)
  if (!match) return undefined
  const accidental = match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0
  return (Number(match[3]) - middleC + 5) * 12 + NOTE_OFFSETS[match[1].toLowerCase()] + accidental
}
