// What plays in something that goes by one name: the recordings of an
// instrument of a person's own, what the layers of a sound effect play, and what
// the parts of a piece do that a game has as its music.

import { type JsonObject } from '../../core/json'
import { insideBank } from './bank-inside'
import { type ToolHost } from './host'
import { type PlayedAt, playedInBank, playedInPiece, playedInSound } from './played'
import { playedBy } from './rejected'
import { type Meant, soundOf } from './sound-names'
import { readWorkName, type Works } from './works'

/** What a document plays, but for what it only begins from: that is changed, and is not heard as it is. */
const heardOf = (played: readonly PlayedAt[]): readonly PlayedAt[] =>
  played.filter(({ takes }) => takes !== 0)

export const heardInPiece = (document: JsonObject): readonly PlayedAt[] =>
  heardOf(playedInPiece(document))
export const heardInSound = (document: JsonObject): readonly PlayedAt[] =>
  heardOf(playedInSound(document))
export const heardInBank = (bank: JsonObject): readonly PlayedAt[] => heardOf(playedInBank(bank))

/** What something plays that was made here. */
async function ofMade(id: string, works: Pick<Works, 'open'>): Promise<readonly PlayedAt[]> {
  if (readWorkName(id).version === undefined) return []
  const found = await works.open(id).catch(() => undefined)
  if (!found || !('work' in found)) return []
  const { kind, document } = found.work
  return kind === 'piece' ? heardInPiece(document) : kind === 'sound' ? heardInSound(document) : []
}

/** All that plays in something, each by itself. Nothing for what is one recording or one instrument of the package. */
export async function playedInside(
  { entry, ...its }: Meant,
  host: Pick<ToolHost, 'works' | 'library' | 'hearFile'>,
): Promise<readonly Meant[]> {
  const { works, library } = host
  const { id, kind } = its
  if (entry) {
    const recordings = entry.type === 'instrument' ? playedBy(entry) : []
    return recordings.flatMap((each) => {
      const its = library?.get(each)
      return its ? [{ id: each, name: its.name, entry: its }] : []
    })
  }
  if (kind === 'sound' || kind === 'recipe') return insideBank(its).its
  const played = await ofMade(id, works)
  return Promise.all(played.map((each) => soundOf(each, host)))
}
