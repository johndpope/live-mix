// What the document of a piece says as it is written, for whoever reads it once
// the piece is made: a part, a section with all that it has from the one it is
// like, and whose a move is.

import { type PatchDevice } from '../../core/devices/patch'
import { type JsonObject } from '../../core/json'
import { FieldReader } from '../fields'
import { MIX, type PiecePart } from '../piece/format'
import { readTargetIn } from '../piece/moves'
import { STOCK_DEVICES } from '../piece/sounds'
import { mapIn } from './heard'

/** What the document says of a part. */
export const partIn = (document: JsonObject, name: string): JsonObject =>
  mapIn(mapIn(document, 'parts'), name)

/** A section, the one it is like, the one that is like, and so on. */
export function likeOf(
  document: JsonObject,
  name: string,
  after: readonly string[] = [],
): string[] {
  const { like } = mapIn(mapIn(document, 'sections'), name)
  const trail = [...after, name]
  return typeof like === 'string' && !trail.includes(like) ? likeOf(document, like, trail) : trail
}

/** A section with everything it has from the one it is like. */
export function sectionIn(document: JsonObject, name: string): JsonObject {
  return likeOf(document, name).reduceRight<JsonObject>((from, each) => {
    const own = mapIn(mapIn(document, 'sections'), each)
    const both = (field: string): JsonObject => ({ ...mapIn(from, field), ...mapIn(own, field) })
    return { ...from, ...own, play: both('play'), moves: both('moves'), pedal: both('pedal') }
  }, {})
}

/** The names of all that can move: the parts, the groups, the spaces and the mix. */
export const moversIn = (document: JsonObject): string[] => [
  MIX,
  ...['parts', 'groups', 'spaces'].flatMap((field) => Object.keys(mapIn(document, field))),
]

/** What a move is of. A name can hold dots, so it is the longest of those that the move begins with. */
export const movedBy = (document: JsonObject, move: string): string | undefined =>
  moversIn(document)
    .filter((name) => move.startsWith(`${name}.`))
    .sort((a, b) => b.length - a.length)
    .at(0)

/** What moves of a part, in a section or over the whole piece, each by its name on the part alone: `level`. */
export function movesOf(document: JsonObject, part: string): string[] {
  const sections = mapIn(document, 'sections')
  const inSections = Object.keys(sections)
    .flatMap((name) => Object.keys(mapIn(mapIn(sections, name), 'moves')))
    .filter((move) => movedBy(document, move) === part)
  return [...Object.keys(mapIn(partIn(document, part), 'moves')), ...inSections].map((move) =>
    move.startsWith(`${part}.`) ? move.slice(part.length + 1) : move,
  )
}

/**
 * Those of them that mean nothing, or either of two things, with these effects
 * on the part in place of its own: what moves in an effect that is gone, and a
 * control named alone that two of them have. A change to such effects is refused.
 */
export function movesUnfit(
  document: JsonObject,
  { name, sound: { plays } }: PiecePart,
  effects: readonly PatchDevice[],
): string[] {
  const played =
    plays.kind === 'instrument' ? [plays.patch.instrument, ...plays.patch.effects] : [null]
  const its = { name, pans: true, devices: [...played, ...effects] }
  return movesOf(document, name).filter(
    (move) => !readTargetIn(its, move, '', STOCK_DEVICES, new FieldReader()),
  )
}
