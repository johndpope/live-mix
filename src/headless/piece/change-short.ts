// What can be written as a text or as an object: a part by its sound alone, a
// pedal by when it is changed. The two say the same, and a merge knows nothing
// of that. It would put the one in the place of the other, and what else the
// object held would be gone with nothing said of it. So where the piece has
// the one and a change the other, the text is written out as what it is short
// for.

import { type JsonObject, type JsonValue } from '../../core/json'
import { isMap } from './change-mix'
import { USUAL_SEND } from './parts'
import { pedalInFull } from './pedal'
import { isRows, waysIn, wayOf } from './plays'

/** The field a text is short for, by where it stands. `*` is any name. */
const SHORT_FOR: Readonly<Record<string, string>> = {
  performing: 'hand',
  'parts.*': 'sound',
  'parts.*.duck': 'by',
  'parts.*.performing': 'hand',
  'spaces.*': 'device',
}
const PEDALS = ['parts.*.pedal', 'sections.*.pedal.*']
const PLAY = 'sections.*.play.*'
const SEND = 'parts.*.send'

/** A place in a piece whatever the names on the way are: `parts.*.duck`. Every second key is a name, as in `sections.A.play.keys`. */
export const patternOf = (keys: readonly string[]): string =>
  keys.map((key, depth) => (depth % 2 === 1 ? '*' : key)).join('.')

/** What a text means at `at` beside the object that stands there on the other side, written as one too. */
function inFull(
  value: JsonValue,
  at: string,
  beside: JsonObject,
  motifs: ReadonlySet<string>,
): JsonObject | undefined {
  if (at === SEND) {
    const names = [value].flat().filter((name) => typeof name === 'string')
    return names.length > 0
      ? Object.fromEntries(names.map((name) => [name, USUAL_SEND]))
      : undefined
  }
  if (typeof value !== 'string') return undefined
  if (PEDALS.includes(at)) return pedalInFull(value)
  if (at !== PLAY) return Object.hasOwn(SHORT_FOR, at) ? { [SHORT_FOR[at]]: value } : undefined
  // Another way to play takes the place of the one before, and nothing of that holds for it.
  const [way] = waysIn(beside)
  if (way === undefined && isRows(beside)) return undefined
  const its = wayOf(value, motifs, way === 'cut')
  return its && (way ?? its) === its ? { [its]: value } : undefined
}

/**
 * `change` with each text written out that stands where `was` has an object.
 * Where it is the other way round the text of `was` is, in its place.
 */
export function alikeWritten(
  was: JsonObject,
  change: JsonObject,
  motifs: ReadonlySet<string>,
  place: readonly string[] = [],
): JsonObject {
  const written = (key: string, value: JsonValue): JsonValue => {
    const here = [...place, key]
    const at = patternOf(here)
    const before = Object.hasOwn(was, key) ? was[key] : undefined
    if (isMap(before) && isMap(value)) return alikeWritten(before, value, motifs, here)
    // The spaces that a change names in a text or a list are all that a part is sent to.
    if (isMap(before)) return (at === SEND ? undefined : inFull(value, at, before, motifs)) ?? value
    const full = before !== undefined && isMap(value) && inFull(before, at, value, motifs)
    if (full) was[key] = full
    return value
  }
  return Object.fromEntries(
    Object.entries(change).map(([key, value]) => [key, written(key, value)] as const),
  )
}
