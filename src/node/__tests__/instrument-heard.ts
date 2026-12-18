// An instrument that the tool made, as a piece plays it: each part of a small
// document by itself, rendered through the engine.

import { type JsonObject } from '../../core/json'
import { RATE } from '../../headless/__tests__/context-support'
import { heardIn } from '../../headless/__tests__/kit-support'
import { STRICT } from '../../headless/__tests__/piece-support'
import { issueLine } from '../../headless/issues'
import { checkPiece } from '../../headless/piece/check'
import { prepare } from '../../headless/piece/prepare'
import { soundFinder } from '../../headless/tools/finder'
import { type Attic } from './instrument-kit'

/** A document with nothing in it that is not said, 120 beats a minute, and the one it is kept as. */
export async function checked(attic: Attic, document: JsonObject) {
  const {
    piece,
    issues,
    document: kept,
  } = await checkPiece(
    { title: 'A test', tempo: 120, feel: STRICT, ...document },
    { finder: soundFinder(attic.host) },
  )
  if (!piece || !kept) throw new Error(issues.map(issueLine).join('\n'))
  return { piece, kept }
}

/** What the tool says of what it made. A call that fails ends the test with the words of the tool. */
export async function madeBy(attic: Attic, sent: JsonObject): Promise<string> {
  const { text, failed } = await attic.call(sent)
  if (failed) throw new Error(text)
  return text
}

/** One side of each part of it by itself, as it sounds. */
export async function heard(
  attic: Attic,
  document: JsonObject,
): Promise<Record<string, Float32Array>> {
  const { piece } = await checked(attic, document)
  const parts = await heardIn(prepare(piece, RATE))
  return Object.fromEntries(Object.entries(parts).map(([name, { left }]) => [name, left]))
}
