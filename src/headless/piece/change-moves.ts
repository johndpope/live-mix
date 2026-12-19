// The moves that go with what they were of. Where a part has another sound, a
// space another device or one of them other effects, a move of what was there
// before would only be refused, at a place that nobody wrote. So it goes, out
// of the sections too. What the change says of a move itself is left as it is.

import { type JsonObject, type JsonValue } from '../../core/json'
import { isId } from '../../library/entry'
import { mapIn, movingIn, says } from './change-mix'
import { canMove, movableOf } from './change-unheard'
import { splitAt } from './moves'
import { bankSound } from './sounds'

/** A move that goes: the map it stands in, its name there, and that without the name of its thing. */
export interface LostMove {
  readonly from: JsonObject
  readonly key: string
  readonly its: string
}

/**
 * The moves of a part, a group or a space, its own and those in the sections,
 * that can be read as it `was` and as nothing that it has `become`. What a sound
 * has that is not of the bank is not known here. Where it is another one now, the
 * one before can have had whatever moved, and the new one may be a recording,
 * which has nothing. Where it is the same one, a person's has no effects of its
 * own, and a preset of a pack has some that nobody can tell from those beside it.
 */
export function movesLost(
  document: JsonObject,
  change: JsonObject,
  [field, name]: readonly string[],
  was: JsonObject,
  become: readonly [JsonObject, ...JsonObject[]],
): LostMove[] {
  const nameOf = ({ sound }: JsonObject): string => (typeof sound === 'string' ? sound : '')
  const isKnown = (thing: JsonObject): boolean =>
    field !== 'parts' || bankSound(nameOf(thing)) !== undefined
  const isOther = nameOf(was) !== nameOf(become[0])
  if (!isOther && !isKnown(was) && !isId(nameOf(was))) return []

  const before = movableOf([field, name], was)
  const after = become.map((thing) => {
    const all = movableOf([field, name], thing)
    return isOther && !isKnown(thing) ? { ...all, devices: all.devices.slice(1) } : all
  })
  const isLost = (its: string, move: JsonValue): boolean =>
    !after.some((thing) => canMove(thing, its, move)) &&
    ((isOther && !isKnown(was)) || canMove(before, its, move))

  const things = movingIn(document).map((place) => ({ name: place[place.length - 1] }))
  const own = [field, name, 'moves']
  const sections = Object.keys(mapIn(document, 'sections'))
  return [own, ...sections.map((section) => ['sections', section, 'moves'])].flatMap((place) => {
    const from = place.reduce(mapIn, document)
    return Object.entries(from).flatMap(([key, move]) => {
      // In a section a move is of the thing with the longest name that it begins with.
      const isIts = place === own || splitAt(key, things)?.[0].name === name
      const its = key.startsWith(`${name}.`) ? key.slice(name.length + 1) : key
      const goes = isIts && isLost(its, move) && !says(change, [...place, key])
      return goes ? [{ from, key, its }] : []
    })
  })
}
