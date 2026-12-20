// What goes with a part that a change takes out: all that the sections play of it, how
// they pedal it and what they move of it. To hear some of the parts alone is what the
// guide advises for a layer or a tune, and left where it is, all of that would only be
// refused, place by place. What another part needs of it stays and is refused, as a
// `duck` is: without it that part would be heard another way.

import { type JsonObject } from '../../core/json'
import { type Issue } from '../issues'
import { listed } from '../names'
import { quoted } from '../say'
import { isMap, mapIn, says } from './change-mix'

/** So many are told by their names. Whoever takes out more has just named them. */
const NAMED = 3

/** The thing that a move is of, `piano` of `piano.level`. A name can hold dots of its own, so the longest is meant. */
const moved = (move: string, names: readonly string[]): string | undefined =>
  names
    .filter((name) => move.startsWith(`${name}.`))
    .reduce<string | undefined>(
      (a, b) => (a === undefined || b.length > a.length ? b : a),
      undefined,
    )

/**
 * Takes out of `document`, in place, what its sections say of the parts that `change`
 * takes away, and tells it in one line. What the change itself says of one is left to it,
 * and nothing is told where that is all there was.
 */
export function partsGone(document: JsonObject, change: JsonObject): Issue[] {
  const parts = mapIn(document, 'parts')
  const gone = Object.entries(mapIn(change, 'parts')).flatMap(([name, value]) =>
    value === null && Object.hasOwn(parts, name) ? [name] : [],
  )
  if (gone.length === 0) return []
  const things = ['parts', 'groups', 'spaces'].flatMap((field) =>
    Object.keys(mapIn(document, field)),
  )
  const isGone = (name: string | undefined): boolean => name !== undefined && gone.includes(name)
  let went = 0
  for (const [name, section] of Object.entries(mapIn(document, 'sections'))) {
    if (!isMap(section)) continue
    for (const field of ['play', 'pedal', 'moves']) {
      const its = mapIn(section, field)
      const keys = Object.keys(its).filter((key) =>
        isGone(field === 'moves' ? moved(key, things) : key),
      )
      for (const key of keys) delete its[key]
      went += keys.filter((key) => !says(change, ['sections', name, field, key])).length
    }
  }
  if (went === 0) return []
  const them = gone.length === 1 ? 'it' : 'them'
  const names = gone.length > NAMED ? `${gone.length} parts` : listed(gone.map(quoted))
  const message = `${names} went, with all that the sections play, pedal and move of ${them}`
  return [{ kind: 'mended', path: 'parts', message }]
}
