// How a remark names what mends it, in the words a document takes, so that it
// can be copied into one.

import { planLoop } from '../piece/takes'
import { type PartRows } from './rows'
import { rounded } from './say'

/** An effect as it is written in a list of them. */
export const effectSaid = (device: string, params: Readonly<Record<string, number>>): string =>
  JSON.stringify({ device, params })

/** A part turned down by so many dB. What a section moves its level by counts from there, and goes down with it. */
export const lessLevel = ({ part: { part } }: PartRows, down: number): string =>
  `a "level" of ${rounded(part.level - down)}`

/** Whether a cut counts the recording of a part in its beats. One that has none it counts in seconds. */
export function hasBeats({ part: { part } }: PartRows): boolean {
  const { plays } = part.sound
  return plays.kind === 'recording' && typeof plays.loop === 'object'
}

/** A place in the recording of a part as a cut names it. */
export const placeSaid = (at: number, rows: PartRows): string =>
  `${rounded(at, 2)}${hasBeats(rows) ? '' : 's'}`

/** What a part plays so that each stroke of its recording is on the beat. */
export function laidSaid(rows: PartRows): string {
  const { held, notes } = rows.part
  if (held.length === 0 && notes.some(({ cut }) => cut)) return '"tight": 1 beside its "cut"'
  return `{${wholeSaid(rows)}, "tight": 1} in place of ${held.length > 0 ? '"hold"' : 'its notes'}`
}

/**
 * What a part plays in place of what it holds: as much of its recording as is
 * held at once. With `laterMs` it begins so much further into that, and all of
 * it is heard so much sooner.
 */
export function wholeSaid({ part: { held, part } }: PartRows, laterMs = 0): string {
  const { plays } = part.sound
  if (plays.kind !== 'recording') return ''
  const longest = Math.min(...held.map(({ durSec }) => durSec))
  const { bpm = 120, key } = held.at(0) ?? {}
  const said = (length: number, later: number, unit: string): string => {
    const [from, to] = [later, later + length].map((at) => `${rounded(at, 2)}${unit}`)
    return `"cut": "${from}-${to}"`
  }
  if (typeof plays.loop === 'object') {
    const plan = planLoop(plays.loop, bpm, key)
    const beats = Math.min('refused' in plan ? Infinity : plan.beats, (longest * bpm) / 60)
    // Past its end a loop goes round.
    return said(Math.round(beats), (laterMs * bpm) / 60_000, '')
  }
  const later = laterMs / 1000
  const its = said(Math.min(plays.seconds - later, longest), later, 's')
  // A row that is shorter than its section comes again, and what is held does not.
  return plays.seconds < longest ? `${its}, "at": 0` : its
}
