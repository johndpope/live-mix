// How a remark names what mends it, in the words a document takes, so that it
// can be copied into one.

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
