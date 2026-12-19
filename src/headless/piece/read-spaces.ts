// The spaces of a piece as its document writes them: a room or an echo that
// several parts are sent to, with what comes after it.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type KnownDevices } from '../devices'
import { type FieldReader, type Fields, inside } from '../fields'
import { allWet, readEffectOrChain, readEffects } from './effects'
import { type PieceSpace } from './format'
import { meansMoves } from './long-moves'

const MOST_SPACES = 8
/** What a space says of its device. The rest is its own. */
const OF_A_DEVICE = ['device', 'preset', 'params']
const LEVEL = { what: 'a level in dB', least: -60, most: 12, bring: true } as const

/** Every space, in the order they are written. */
export function readSpaces(
  value: JsonValue | undefined,
  devices: KnownDevices,
  reader: FieldReader,
): PieceSpace[] {
  const map = reader.map(value, 'spaces', 'spaces by their names') ?? {}
  return reader.named(map, 'spaces', 'a space', MOST_SPACES).flatMap(([name, written]) => {
    const path = inside('spaces', name)
    const short = typeof written === 'string'
    const fields: Fields | undefined = short
      ? { device: written }
      : reader.map(written, path, 'a space')
    if (!fields) return []
    reader.only(fields, path, [...OF_A_DEVICE, 'effects', 'level', 'moves'], (field) =>
      meansMoves(field, 'level'),
    )
    const { level, effects } = fields
    const own = Object.entries(fields).filter(([field]) => OF_A_DEVICE.includes(field))
    const device = Object.fromEntries(own)
    const held = [
      ...readEffectOrChain(short ? written : device, path, devices, reader),
      ...readEffects(effects, inside(path, 'effects'), devices, reader),
    ]
    return {
      name,
      devices: allWet(held, devices),
      level: reader.number(level, inside(path, 'level'), LEVEL) ?? 0,
    }
  })
}

/** Spaces that are written as a name alone, as maps: a change can only add to a map. */
export const spacesInFull = (spaces: JsonObject): JsonObject =>
  Object.fromEntries(
    Object.entries(spaces).map(([name, space]) => [
      name,
      typeof space === 'string' ? { device: space } : space,
    ]),
  )
