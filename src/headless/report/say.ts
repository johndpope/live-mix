// How a report says its numbers, as exact as an ear is and no more, and its
// lists, as long as a line can be read.

import { listed } from '../names'
import { cutAt } from '../say'

/** One decimal, and never a nought with a minus before it. */
export const rounded = (value: number, decimals = 1): number => Number(value.toFixed(decimals)) + 0

/** The same for a figure that may be missing. */
export const roundedOr = (value: number | null, decimals = 1): number | null =>
  value === null || !Number.isFinite(value) ? null : rounded(value, decimals)

/** A part that lies further under the whole than this is not heard, in LU. */
export const NOT_HEARD = 35

/** Whether a part is heard beside the whole, by how loud a report says that each of them is. */
export const isHeard = (part: number | null, whole: number | null): boolean =>
  part !== null && part >= (whole ?? 0) - NOT_HEARD

/** A level as it is read: `-16.1`, `+2.0`. */
export const signed = (value: number): string => `${value > 0 ? '+' : ''}${value.toFixed(1)}`

/** A share, as near as it has to be beside another one: `48%`, `6.6%`. */
export const percent = (share: number): string =>
  share > 0 && share < 0.01 ? 'under 1%' : `${rounded(share * 100, share < 0.1 ? 1 : 0)}%`

const frequency = (hz: number): string =>
  hz < 1000 ? String(Number(hz.toPrecision(2))) : `${Number((hz / 1000).toPrecision(2))}k`

/** A range of them: `between 220 and 890 Hz`, `between 560 and 1.4k Hz`. */
export const hertz = ([low, high]: readonly [number, number]): string =>
  `between ${frequency(low)} and ${frequency(high)} Hz`

/** A time from the start, to the second: `0:46`, `12:05`. */
export function clock(seconds: number): string {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** A longer name is cut off where it stands beside others, in a table and in a line. */
const LONGEST_NAME = 24

/** A name as a table has it, cut off where it is long. */
export const short = (name: string): string =>
  name.length > LONGEST_NAME ? `${cutAt(name, LONGEST_NAME - 3)}...` : name

/** A list that stays short: `A, B, C and 5 more`. */
export const listedShort = (names: readonly string[], most = 4): string =>
  names.length <= most + 1
    ? listed(names)
    : listed([...names.slice(0, most), `${names.length - most} more`])
