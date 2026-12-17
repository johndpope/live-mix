// The moves of a piece where a problem names a change to it. A move names what
// it moves. Where that is taken away it names nothing, and where a part has a
// second effect of one kind it can mean either of the two. Both are refused, so
// the reader of a piece is asked what is left of its moves.

import { type PatchDevice } from '../../core/devices/patch'
import { type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader } from '../fields'
import { movablesOf } from '../piece/check'
import { readMove } from '../piece/moves'
import { STOCK_DEVICES } from '../piece/sounds'
import { type HeardPiece, mapIn } from './heard'

/** The change that takes moves out of the sections that have them written, where `goes` holds for them. */
export function withoutMoves(
  document: JsonObject,
  goes: (move: string, value: JsonValue) => boolean,
): JsonObject {
  const without = Object.entries(mapIn(document, 'sections')).flatMap(([name, section]) => {
    const gone = Object.entries(mapIn(section, 'moves')).filter(([move, value]) =>
      goes(move, value),
    )
    if (gone.length === 0) return []
    return [[name, { moves: Object.fromEntries(gone.map(([move]) => [move, null])) }] as const]
  })
  return Object.fromEntries(without)
}

/** The change that takes away each move that nothing can be made of where a part has these effects. */
export function withoutLostMoves(
  { document, rendered }: HeardPiece,
  part: string,
  effects: readonly PatchDevice[],
): JsonObject {
  const { parts, groups, spaces, mix } = rendered.prepared.piece
  const now = parts.map((each) => (each.name === part ? { ...each, effects } : each))
  const movables = movablesOf(now, groups, spaces, mix)
  return withoutMoves(document, (move, value) => {
    const reader = new FieldReader()
    readMove(move, value, '', movables, STOCK_DEVICES, Infinity, reader)
    return reader.stopped
  })
}
