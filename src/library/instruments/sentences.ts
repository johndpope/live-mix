// The words that instruments and their recordings are told of in: what a key or
// a recording is called, several of them in a row, and figures as a person
// writes them.

import { noteName } from '../entry'
import { short } from '../formats/sentences'
import { quoted } from '../words'
import { type Measured, type MeasuredKey } from './even'
import { countedIn } from './own'

/** So many are named in a sentence. */
const NAMED = 4

/** What a key is called: a drum by its name. */
export const nameOf = ({ key, drum }: Pick<MeasuredKey, 'key' | 'drum'>): string =>
  drum ?? noteName(key)

/** What a recording is called. */
export const called = ({ take }: Measured): string => quoted(short(take.name))
/** What some are called, each once: a recording can lie on several keys. */
export const allCalled = (takes: readonly Measured[]): string[] => [...new Set(takes.map(called))]

/** `a, b and c`, or the first of them and how many more there are. */
export function inWords(names: readonly string[], most = NAMED): string {
  const those = names.length > most ? names.slice(0, most) : names.slice(0, -1)
  const last = names.length > most ? `${names.length - most} more` : names.at(-1)
  return those.length === 0 ? (last ?? '') : `${those.join(', ')} and ${last}`
}

/** A number to its tenth, as a person writes it. */
export const tenth = (value: number): string => String(Math.round(10 * value) / 10 || 0)
/** And to its hundredth. */
export const hundredth = (value: number): string => String(Math.round(100 * value) / 100 || 0)

/** `-3 to 5 cents`, or the one there is: `1 cent`. */
export function range(values: readonly number[], unit: 'cents' | 'dB'): string {
  const [least, most] = [Math.min(...values), Math.max(...values)].map(tenth)
  if (least !== most) return `${least} to ${most} ${unit}`
  return `${least} ${unit === 'cents' && Math.abs(Number(least)) === 1 ? 'cent' : unit}`
}

/** The one in the middle, or the higher of the two that are. */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[sorted.length >> 1]
}

/** `2 of its 4 recordings are`, or of its strokes where one recording holds several. */
export function theseAre(those: readonly Measured[], all: readonly Measured[]): string {
  const { recordings, strokes } = countedIn(all.map(({ take }) => take))
  if (strokes === 1) return 'Its one recording is'
  const count = countedIn(those.map(({ take }) => take)).strokes
  const what = strokes === recordings ? 'recordings' : 'strokes'
  return `${count} of its ${strokes} ${what} ${count === 1 ? 'is' : 'are'}`
}

/** A figure that something was changed by. One of nothing changes nothing. */
export const notNone = (by: number | undefined): readonly number[] =>
  by === undefined || by === 0 ? [] : [by]
