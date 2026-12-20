// Which version a name in a bank means. A name alone is that of the newest
// one, and the next version of it can be another sound. So a bank that is kept
// says the version, and is later the same that was heard. What was made since
// is told then, since nobody hears that something older plays.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type GameBank } from '../../game/types'
import { type Issue } from '../issues'
import { quoted } from '../say'
import { type ToolHost } from '../tools/host'
import { type KeptWork, readWorkName } from '../tools/works'
import { type AtPlace } from './thing'

/** What is to be told of a work that was found under a name. */
export async function versionSaid(
  asked: string,
  { kind, title, name }: KeptWork,
  { works }: Pick<ToolHost, 'works'>,
): Promise<Issue[]> {
  const told = (message: string): Issue[] => [{ kind: 'mended', path: '', message }]
  if (readWorkName(asked).version === undefined) return told(`${quoted(asked)} is ${name}`)
  const newest = await works.newest({ kind, title })
  return newest && newest.name !== name
    ? told(
        `is ${name}, and ${newest.name} is newer: to hear that one, change this to ${quoted(newest.name)}`,
      )
    : []
}

/** The name of a work, or of one of its variations, as it means the same for good. */
export const versionOf = ({ name }: KeptWork, variation: number | undefined): string =>
  variation === undefined ? name : `${name}-${variation}`

/** A bank with everything in it written so that it means the same for good. */
export function pinned(bank: GameBank, things: readonly AtPlace[]): JsonObject {
  let its = bank as unknown as JsonObject
  for (const thing of things) {
    if (thing.kept !== undefined) its = withAt(its, placeOf(thing, bank), thing.kept)
  }
  return its
}

/** Where a bank says what a thing is made from. */
function placeOf({ kind, names: [name, bed] }: AtPlace, { stings }: GameBank): readonly string[] {
  switch (kind) {
    case 'sound':
      return ['sounds', name, 'sound']
    case 'bed':
      return ['ambience', name, 'beds', bed, 'sound']
    case 'sting':
      return ['stings', name, stings?.[name].piece === undefined ? 'sound' : 'piece']
    case 'line':
      return ['lines', name, 'file']
    case 'music':
      return ['music', name, 'piece']
  }
}

/** The same with a value put at a place in it that is there. */
const withAt = (
  map: JsonObject,
  [key, ...others]: readonly string[],
  value: JsonValue,
): JsonObject => ({
  ...map,
  [key]: others.length === 0 ? value : withAt(map[key] as JsonObject, others, value),
})
