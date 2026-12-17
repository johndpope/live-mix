// The piece that the music of a bank or a sting is made from: written in the
// bank, or one that was made before, by its name.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type Issue, issueLine } from '../issues'
import { checkPiece, type Piece } from '../piece'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { noSound } from '../tools/memory-works'
import { type KeptWork, MAKERS, readWorkName } from '../tools/works'
import { fromElsewhere, type UsedSound } from './thing'
import { versionOf, versionSaid } from './versions'

export interface FoundPiece {
  /** The piece, checked. Absent where something is wrong with it. */
  readonly piece?: Piece
  /** Their places are counted from where the piece is named. */
  readonly issues: readonly Issue[]
  /** What was asked for, written so that it means the same for good: `harbour-at-six@2` for its title. */
  readonly kept?: string | JsonObject
}

/** Finds the piece that is `asked` for. `title` is what one is called that has no title of its own. */
export async function pieceOf(
  asked: string | JsonObject,
  title: string,
  host: ToolHost,
): Promise<FoundPiece> {
  const finder = soundFinder(host)
  if (typeof asked !== 'string') {
    const { piece, document, issues } = await checkPiece({ title, ...asked }, { finder })
    return { issues, ...(piece && document && { piece, kept: document }) }
  }
  const made = await pieceCalled(asked.trim(), host)
  if ('issue' in made) return { issues: [made.issue] }
  const { piece, issues } = await checkPiece(made.document, { finder })
  if (piece) {
    const said = await versionSaid(asked.trim(), made, host)
    return { piece, issues: said, kept: versionOf(made, undefined) }
  }
  // What was mended in it was told when it was made.
  const wrong = issues.filter(({ kind }) => kind === 'wrong').map(issueLine)
  return { issues: [wrongly(`${made.name} cannot be made again. ${wrong.join('. ')}`)] }
}

const wrongly = (message: string, near?: readonly string[]): Issue => ({
  ...{ kind: 'wrong', path: '', message },
  ...(near && { near }),
})

async function pieceCalled(
  name: string,
  { works }: ToolHost,
): Promise<KeptWork | { readonly issue: Issue }> {
  const found = await works.open(name)
  if ('work' in found && found.work.kind === 'piece') return found.work
  const { version } = readWorkName(name)
  const newest = version === undefined && (await works.newest({ kind: 'piece', title: name }))
  if (newest) return newest
  if ('wrong' in found) return { issue: wrongly(found.wrong, found.near) }
  if ('draft' in found) {
    return { issue: wrongly(noSound(readWorkName(found.draft.name, found.draft.kind).name)) }
  }
  const [, what] = MAKERS[found.work.kind]
  return { issue: wrongly(`${found.work.name} is ${what}, and a piece of music is meant here`) }
}

/** All that decides how a piece sounds. */
export function contentOf(piece: Piece): JsonValue {
  const plain = JSON.stringify({ ...piece, title: undefined }, (_, value: unknown) =>
    value instanceof Map ? [...(value as Map<unknown, unknown>)] : value,
  )
  return JSON.parse(plain) as JsonValue
}

/** The recordings from elsewhere that its parts play. */
export const usedIn = ({ parts }: Piece): readonly UsedSound[] =>
  fromElsewhere(parts.map(({ sound: { id, name, credit } }) => ({ id, name, credit })))
