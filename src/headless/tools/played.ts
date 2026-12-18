// All that a document plays, with where it stands there: the sounds of a piece's
// parts and of a sound effect's layers, and what they go through. It is read
// from a document as it is kept, in which each sound goes by what finds it again.

import { isJsonObject, type JsonObject, type JsonValue } from '../../core/json'
import { inside } from '../fields'
import { type Played } from './sound-names'

/** Something that is played, and where that stands: the place in a document, or the number in a trial. */
export interface PlayedAt extends Played {
  readonly path: string
  /** What it was asked for by, where that is known. It is kept by what finds it again. */
  readonly asked?: string
  /** How many of its takes are heard at most, where that need not be all of them. */
  readonly takes?: number
  /** What plays it by the name that it has there: the part, the layer or the place in a game, or the space that it is. */
  readonly part?: string
}

/** Where a sound effect says which recipe it begins from. A document that is kept has all of that in it. */
const FROM = 'from'

const mapIn = (value: JsonValue | undefined): JsonObject => (isJsonObject(value) ? value : {})

/** Something in a document, with where it stands and the name that it has there. */
type Place = readonly [path: string, its: JsonValue, name?: string]

/** Each thing that has a name in a field of a document. */
const namedIn = (document: JsonObject, field: string): readonly Place[] =>
  Object.entries(mapIn(document[field])).map(([name, its]) => [inside(field, name), its, name])

/** What is played under a name, with the preset that stands beside it. */
function playedAs(
  name: JsonValue | undefined,
  { preset }: JsonObject,
  path: string,
): readonly PlayedAt[] {
  if (typeof name !== 'string') return []
  return [{ id: name, name, ...(typeof preset === 'string' && { preset }), path }]
}

/** The sound of a part or of a layer. A part can be written as its sound alone. */
function soundOf([path, value, part]: Place): readonly PlayedAt[] {
  const its = typeof value === 'string' ? { sound: value } : mapIn(value)
  return playedAs(its.sound, its, inside(path, 'sound')).map((each) => ({ ...each, part }))
}

/** An effect, or all that stand in a list. */
function effectsIn(value: JsonValue | undefined, path: string): readonly PlayedAt[] {
  if (Array.isArray(value)) {
    return value.flatMap((each, index) => effectsIn(each, inside(path, index)))
  }
  const its = typeof value === 'string' ? { device: value } : mapIn(value)
  return playedAs(its.device, its, path).map((each) => ({ ...each, isEffect: true }))
}

/** The effects that something goes through. */
const effectsOf = ([path, value]: Place): readonly PlayedAt[] =>
  effectsIn(mapIn(value).effects, inside(path, 'effects'))

/** A space, which is an effect itself, and can have others after it. */
const spaceOf = (space: Place): readonly PlayedAt[] => {
  const [path, its, part] = space
  return [...effectsIn(its, path).map((each) => ({ ...each, part })), ...effectsOf(space)]
}

/** All that a piece plays: its parts, and the effects of those, of its groups, of its spaces and of the mix. */
export function playedInPiece(document: JsonObject): readonly PlayedAt[] {
  const parts = namedIn(document, 'parts')
  return [
    ...parts.flatMap(soundOf),
    ...[...parts, ...namedIn(document, 'groups')].flatMap(effectsOf),
    ...namedIn(document, 'spaces').flatMap(spaceOf),
    ...effectsOf(['mix', document.mix]),
  ]
}

/** What all of a document begins from. It is changed, and none of it is heard as it is. */
const fromIn = (name: JsonValue | undefined): readonly PlayedAt[] =>
  playedAs(name, {}, FROM).map((each) => ({ ...each, takes: 0 }))

/** All that a sound effect plays of what was there before it, and the effects of its layers and of the whole. */
export function playedInSound(document: JsonObject): readonly PlayedAt[] {
  const layers = namedIn(document, 'layers')
  // Each variation plays the next take of what a layer names.
  const takes = typeof document.variations === 'number' ? document.variations : 1
  return [
    ...fromIn(document[FROM]),
    ...layers.flatMap(soundOf).map((each) => ({ ...each, takes })),
    ...[...layers.flatMap(effectsOf), ...effectsOf(['', document])],
  ]
}

/** What a place in a bank names in a field, or all that is played in what is written out there. */
function madeIn(
  [place, its, part]: Place,
  field: string,
  playedIn: (document: JsonObject) => readonly PlayedAt[],
): readonly PlayedAt[] {
  const value = mapIn(its)[field]
  const path = inside(place, field)
  return typeof value === 'string'
    ? playedAs(value, {}, path).map((each) => ({ ...each, part }))
    : playedIn(mapIn(value)).map((each) => ({ ...each, path: inside(path, each.path) }))
}

/** All that the bank of a game plays: its sounds, its beds, its stings and its music. A line is a file that is said for this game alone. */
export function playedInBank(bank: JsonObject): readonly PlayedAt[] {
  const beds = namedIn(bank, 'ambience').flatMap(([place, its]) =>
    namedIn(mapIn(its), 'beds').map(([bed, ...value]): Place => [inside(place, bed), ...value]),
  )
  const stings = namedIn(bank, 'stings')
  return [
    ...[...namedIn(bank, 'sounds'), ...beds, ...stings].flatMap((each) =>
      madeIn(each, 'sound', playedInSound),
    ),
    ...[...namedIn(bank, 'music'), ...stings].flatMap((each) =>
      madeIn(each, 'piece', playedInPiece),
    ),
  ]
}

/** What all of a document begins from: what was named for that beside it, and the recipe that it names itself. */
export const begunFrom = (
  names: readonly string[],
  sent: readonly PlayedAt[] = [],
): readonly PlayedAt[] => [...names.flatMap(fromIn), ...sent.filter(({ path }) => path === FROM)]

/** What a document plays, with how each was asked for in what was sent for it. */
export function playedAsSent(
  found: readonly PlayedAt[],
  sent: readonly PlayedAt[],
): readonly PlayedAt[] {
  const names = new Map(sent.map(({ path, name }) => [path, name]))
  return found.map((each) => ({ ...each, asked: names.get(each.path) }))
}
