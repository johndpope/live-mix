// A change to a document is the document with only what differs in it: what
// it names is put in the place of what was there, a map is gone into, and
// `null` takes a key away (RFC 7396, a JSON merge patch). It is text a
// stranger may have written, so nothing is merged before its keys were
// looked at, and the answer is built of new objects.

import { type JsonObject, type JsonValue } from '../core/json'
import { REFUSED_KEYS } from './names'

function isMap(value: JsonValue | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Where in `value` a key stands that no document may use, at any depth. Empty when there is none. */
export function refusedKeys(value: JsonValue): string[] {
  const found: string[] = []
  const look = (within: JsonValue, path: string): void => {
    if (typeof within !== 'object' || within === null) return
    // `Object.keys` gives a `__proto__` that JSON.parse made, which is a key like any other.
    for (const key of Object.keys(within)) {
      const isList = Array.isArray(within)
      const place = isList ? `${path}[${key}]` : path === '' ? key : `${path}.${key}`
      if (!isList && REFUSED_KEYS.includes(key)) found.push(place)
      else look((within as JsonObject)[key], place)
    }
  }
  look(value, '')
  return found
}

/**
 * `base` with `change` put into it, as a new value. Neither is changed, and
 * what the answer holds is shared with neither. Throws for a key no document
 * may use: look with `refusedKeys` first to answer in words.
 */
export function applyChange(base: JsonValue, change: JsonValue): JsonValue {
  const refused = [...refusedKeys(base), ...refusedKeys(change)]
  if (refused.length > 0) throw new Error(`a document cannot use the key ${refused[0]}`)
  return merged(base, change)
}

function merged(base: JsonValue | undefined, change: JsonValue): JsonValue {
  if (!isMap(change)) return copied(change)
  const out: JsonObject = {}
  if (isMap(base)) {
    for (const [key, value] of Object.entries(base)) {
      if (!Object.hasOwn(change, key)) out[key] = copied(value)
    }
  }
  for (const [key, value] of Object.entries(change)) {
    if (value === null) continue
    const was = isMap(base) && Object.hasOwn(base, key) ? base[key] : undefined
    out[key] = merged(was, value)
  }
  return isMap(base) ? inOrderOf(base, out) : out
}

/** Two changes as one. What either takes away has its `null` there still, for what they are made to. */
export function inTurn(first: JsonObject, second: JsonObject): JsonObject {
  const both = { ...first }
  for (const [key, value] of Object.entries(second)) {
    const was = both[key]
    both[key] = isMap(was) && isMap(value) ? inTurn(was, value) : value
  }
  return both
}

/** The keys `out` has, those of `base` first and in its order: a change of one part does not move it to the end. */
function inOrderOf(base: JsonObject, out: JsonObject): JsonObject {
  const ordered: JsonObject = {}
  for (const key of Object.keys(base)) if (Object.hasOwn(out, key)) ordered[key] = out[key]
  for (const key of Object.keys(out)) if (!Object.hasOwn(ordered, key)) ordered[key] = out[key]
  return ordered
}

function copied(value: JsonValue): JsonValue {
  if (Array.isArray(value)) return value.map(copied)
  if (typeof value !== 'object' || value === null) return value
  const out: JsonObject = {}
  for (const [key, child] of Object.entries(value)) out[key] = copied(child)
  return out
}
