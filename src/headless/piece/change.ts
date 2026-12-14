// A change put into a piece: what it names takes the place of what was there,
// and `null` takes it away. Where a thing becomes another thing, what was
// said of the one before goes with it. A preset of a piano is none of a
// harp's, and steps beside the chords that were followed would be two things
// at once, so a plain merge would only ever end in a piece that is refused.

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { listed } from '../names'
import { WAYS } from './plays'

const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** The maps that stand under `key` in both, by name: what a change can make into something else. */
function pairs(
  base: JsonObject,
  change: JsonObject,
  key: string,
): [name: string, was: JsonObject, becomes: JsonObject][] {
  const [was, becomes] = [base[key], change[key]]
  if (!isMap(was) || !isMap(becomes)) return []
  return Object.entries(becomes).flatMap(([name, value]) => {
    const before = Object.hasOwn(was, name) ? was[name] : undefined
    return isMap(before) && isMap(value) ? [[name, before, value] as const] : []
  })
}

/** `base` with `change` put into it, and what was left out of it because of that. */
export function changePiece(
  base: JsonObject,
  change: JsonObject,
): { document: JsonObject; issues: readonly Issue[] } {
  // Changed in place from here on, which leaves what was handed in as it was.
  const document = applyChange({}, base) as JsonObject
  const issues: Issue[] = []
  const drop = (from: JsonObject, keys: readonly string[], path: string, why: string): void => {
    const gone = keys.filter((key) => Object.hasOwn(from, key))
    for (const key of gone) delete from[key]
    if (gone.length > 0) {
      const what = listed(gone.map((key) => JSON.stringify(key)))
      issues.push({ kind: 'mended', path, message: `${why}, so ${what} of the one before went` })
    }
  }

  for (const [field, names] of Object.entries({ parts: 'sound', spaces: 'device' })) {
    for (const [name, was, becomes] of pairs(document, change, field)) {
      if (becomes[names] === undefined || becomes[names] === was[names]) continue
      drop(
        was,
        ['preset', 'params'],
        inside(inside(field, name), names),
        `has another ${names} now`,
      )
    }
  }
  for (const [name, section, changes] of pairs(document, change, 'sections')) {
    for (const [part, was, becomes] of pairs(section, changes, 'play')) {
      const way = WAYS.find((each) => isMap(becomes) && becomes[each] != null)
      if (way === undefined || Object.hasOwn(was, way)) continue
      const path = inside(inside(inside(inside('sections', name), 'play'), part), way)
      drop(was, Object.keys(was), path, 'is another way to play')
    }
  }
  return { document: applyChange(document, change) as JsonObject, issues }
}
