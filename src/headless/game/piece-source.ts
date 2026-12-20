// The piece that the music of a bank or a sting is made from: written in the
// bank, or one that was made before, by its name.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type Issue, issueLine } from '../issues'
import { checkPiece, type Piece } from '../piece'
import { hasOneVoice } from '../piece/one-voice'
import { soundFinder } from '../tools/finder'
import { type ToolHost } from '../tools/host'
import { noSound } from '../tools/memory-works'
import { type KeptWork, MAKERS, readWorkName } from '../tools/works'
import { inText } from './phrases'
import { fromElsewhere, type UsedSound, type WrittenPiece } from './thing'
import { versionOf, versionSaid } from './versions'

export interface FoundPiece {
  /** The piece, checked. Absent where something is wrong with it. */
  readonly piece?: Piece
  /** Their places are counted from where the piece is named. */
  readonly issues: readonly Issue[]
  /** What was asked for, written so that it means the same for good: `harbour-at-six@2` for its title. */
  readonly kept?: string | JsonObject
  /** Whether it is written in it that it does not go round. One that says nothing of that is not asked. */
  readonly isToEnd?: boolean
  /** The same piece with the document it was read from. */
  readonly written?: WrittenPiece
}

/** Finds the piece that is `asked` for. `title` is what one is called that has no title of its own. */
export async function pieceOf(
  asked: string | JsonObject,
  title: string,
  host: ToolHost,
): Promise<FoundPiece> {
  const finder = soundFinder(host)
  const written = (document: JsonObject, piece: Piece): Pick<FoundPiece, 'written'> => ({
    written: {
      ...{ document, piece },
      read: async (other) => (await checkPiece(other, { finder })).piece ?? undefined,
    },
  })
  if (typeof asked !== 'string') {
    const { piece, document, issues } = await checkPiece({ title, ...asked }, { finder })
    const isToEnd = document?.loop === false
    if (!piece || !document) return { issues, isToEnd }
    return { issues, isToEnd, piece, kept: document, ...written(document, piece) }
  }
  const made = await pieceCalled(asked.trim(), host)
  if ('issue' in made) return { issues: [made.issue] }
  const { piece, issues } = await checkPiece(made.document, { finder })
  if (piece) {
    const said = await versionSaid(asked.trim(), made, host)
    // It is kept as it was mended. What is mended in it now has changed since, such as what an instrument plays.
    const isToEnd = made.document.loop === false
    return {
      ...{ piece, issues: [...said, ...issues], kept: versionOf(made, undefined), isToEnd },
      ...written(made.document, piece),
    }
  }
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

/** All that decides how a piece sounds, with the parts that one player performs, where there are any. */
export function contentOf(piece: Piece): JsonValue {
  const alone = piece.parts.flatMap((part) => (hasOneVoice({ part }) ? [part.name] : []))
  return JSON.parse(
    inText({ ...piece, title: undefined, ...(alone.length > 0 && { alone }) }),
  ) as JsonValue
}

/** The recordings from elsewhere that its parts play. */
export const usedIn = ({ parts }: Piece): readonly UsedSound[] =>
  fromElsewhere(parts.map(({ sound: { id, name, credit } }) => ({ id, name, credit })))
