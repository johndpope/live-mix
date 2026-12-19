// A document from outside before anything in it is looked at. What a stranger
// wrote can be as large as they like, go round in itself or carry a key that
// reaches into every object of the program. So it is copied first, into plain
// new objects and never more than there can be in a recipe, and everything
// after this reads the copy.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type FieldReader, inside } from '../fields'
import { REFUSED_KEYS } from '../names'
import { quoted } from '../say'
import { MOST_POINTS } from './handles'

/** No place in a recipe goes deeper: an effect's control stands at six. */
const MOST_DEEP = 8
/** Keys in one object. A device with many controls has some sixty. */
const MOST_KEYS = 200
/** Values in all. Sixteen layers where all that can move does, each through six effects, hold some 18,000. */
const MOST_VALUES = 20_000
/** Characters in all, those of the keys with them. Sixteen of the longest lines of notes have 64,000. */
const MOST_LETTERS = 150_000
/** Characters in a key. Names have fewer. */
const LONGEST_KEY = 100

/**
 * `value` as plain JSON, without what no recipe can hold, which is told to
 * `reader`. One that is larger than any recipe is told to be so, and nothing
 * is made of it: whatever was said of the half that fits would be a guess.
 */
export function plain(value: unknown, reader: FieldReader): JsonValue | undefined {
  let values = 0
  let letters = 0
  let over = false

  const copied = (from: unknown, path: string, deep: number): JsonValue | undefined => {
    if (over) return undefined
    values += 1
    if (typeof from === 'string') letters += from.length
    over = values > MOST_VALUES || letters > MOST_LETTERS
    if (over) {
      reader.wrong(
        path,
        `is where this comes to more than ${MOST_VALUES} values or ${MOST_LETTERS} characters, and no recipe is so large`,
      )
      return undefined
    }
    if (from === undefined || from === null) return from
    if (typeof from === 'string' || typeof from === 'number' || typeof from === 'boolean') {
      return from
    }
    if (typeof from !== 'object') {
      reader.wrong(path, `is a ${typeof from}, which no document can hold`)
      return undefined
    }
    if (deep === MOST_DEEP) {
      reader.wrong(path, 'lies deeper than anything in a recipe does')
      return undefined
    }
    return Array.isArray(from) ? list(from, path, deep) : map(from, path, deep)
  }

  // One with too many points is told of where it is read, and is kept with the rest until it
  // is put right. One that has more than a whole recipe holds is not gone through.
  const list = (from: readonly unknown[], path: string, deep: number): JsonValue | undefined => {
    if (from.length > MOST_VALUES) {
      reader.wrong(
        path,
        `is a list of ${from.length}, and ${MOST_POINTS} is the most any list here can hold`,
      )
      return undefined
    }
    return from.map((one, index) => copied(one, inside(path, index), deep + 1) ?? null)
  }

  const map = (from: object, path: string, deep: number): JsonValue | undefined => {
    const keys = Object.keys(from)
    if (keys.length > MOST_KEYS) {
      reader.wrong(
        path,
        `holds ${keys.length} entries, and nothing here has more than ${MOST_KEYS}`,
      )
      return undefined
    }
    const to: JsonObject = {}
    for (const key of keys) {
      if (REFUSED_KEYS.includes(key)) {
        reader.wrong(inside(path, key), `a document cannot use the key ${quoted(key)}`)
        continue
      }
      if (key.length > LONGEST_KEY) {
        reader.wrong(path, `has a key ${key.length} characters long, which begins ${quoted(key)}`)
        continue
      }
      letters += key.length
      const one = copied((from as Record<string, unknown>)[key], inside(path, key), deep + 1)
      if (one !== undefined) to[key] = one
    }
    return to
  }

  const copy = copied(value, '', 0)
  return over ? undefined : copy
}
