// What goes with a part that a change names by a sound alone, or with a space
// that it names by a device alone. One word is all of it, so it takes the place
// of the level, the pan and the effects too. Whoever writes it mostly means
// another sound and nothing else, so it is told what went, and how to write it
// so that the rest stays.

import { type JsonObject, type JsonValue } from '../../core/json'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { listed } from '../names'

/** What can be written as one word, and the field that this word is. */
const IN_A_WORD = { parts: 'sound', spaces: 'device' } as const

const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const inQuotes = (keys: readonly string[]): string => listed(keys.map((key) => JSON.stringify(key)))

/**
 * One line for each part and each space of `document` that `change` makes a
 * single word. `itsOwn` gives what belongs to the sound or the device it was,
 * and would go with it in any case.
 */
export function madeAWord(
  document: JsonObject,
  change: JsonObject,
  itsOwn: (names: string, name: JsonValue | undefined) => readonly string[],
): Issue[] {
  return Object.entries(IN_A_WORD).flatMap(([field, names]) => {
    const [before, words] = [document[field], change[field]]
    if (!isMap(before) || !isMap(words)) return []
    return Object.entries(words).flatMap(([name, word]): Issue[] => {
      const was = Object.hasOwn(before, name) ? before[name] : undefined
      if (typeof word !== 'string' || !isMap(was)) return []
      const gone = Object.keys(was).filter((key) => key !== names)
      if (gone.length === 0) return []
      const own = word === was[names] ? [] : itsOwn(names, was[names])
      const kept = gone.filter((key) => !own.includes(key))
      const went = `so ${inQuotes(gone)} of the one before went`
      const [is, called] = [JSON.stringify(word), JSON.stringify(name)]
      const stays = kept.length === gone.length ? 'them' : inQuotes(kept)
      const message =
        kept.length === 0
          ? `has another ${names} now, ${went}`
          : `is ${is} and nothing else now, ${went}. ${called}: {"${names}": ${is}} keeps ${stays}`
      return [{ kind: 'mended', path: inside(field, name), message }]
    })
  })
}
