// The piece that the music of a bank or a sting is made from: written in the
// bank, or one that was made before, by its name. A change to one that was made
// can stand beside its name, so that what is to be put right in the music of a
// bank goes into the bank like all the rest.

import { isJsonObject, type JsonObject, type JsonValue } from '../../core/json'
import { type Issue, issueLine } from '../issues'
import { changePiece, checkPiece, type Piece } from '../piece'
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
  /** What a change makes of a piece, whether or not something is wrong with that. */
  readonly changed?: JsonObject
}

/** Finds the piece that is meant by what is `given` in a bank. `title` is what one is called that has no title of its own. */
export async function pieceOf(
  given: string | JsonObject,
  title: string,
  host: ToolHost,
): Promise<FoundPiece> {
  // One of which nothing but its name is said is the piece of that name.
  const asked = isOnlyNamed(given) ? given.from : given
  const finder = soundFinder(host)
  const written = (document: JsonObject, piece: Piece): Pick<FoundPiece, 'written'> => ({
    written: {
      ...{ document, piece },
      read: async (other) => (await checkPiece(other, { finder })).piece ?? undefined,
    },
  })
  if (typeof asked !== 'string') {
    const its = isChanged(asked) ? await changedOf(asked, host) : { document: asked, issues: [] }
    if ('issue' in its) return { issues: [its.issue] }
    const {
      piece,
      document,
      issues: found,
    } = await checkPiece({ title, ...its.document }, { finder })
    const issues = [...its.issues, ...found]
    const isToEnd = document?.loop === false
    const changed = document && isChanged(asked) ? document : undefined
    if (!piece || !document) return { issues, isToEnd, changed }
    return { issues, isToEnd, changed, piece, kept: document, ...written(document, piece) }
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

// --- One that was made, with a change to it ----------------------------------------------

const isOnlyNamed = (its: string | JsonObject): its is { from: string } =>
  isJsonObject(its) && typeof its.from === 'string' && Object.keys(its).length === 1

/** Whether a piece in a bank is written as the two that make_music takes: one that was made, and a change to it. */
export const isChanged = (its: JsonObject): boolean =>
  ['from', 'change'].some((field) => Object.hasOwn(its, field))

/** What is said of a "change" that is no map. */
export const NO_CHANGE = 'names what is to be different in that piece, such as {"form":"A B A"}'

/** What is said of a "from" that is no name. */
export const NO_FROM = 'is the name of the piece that is to be changed, such as "harbour-at-six@2"'

/** The document of such a piece. A rehearsal keeps that in the bank from then on. */
async function changedOf(
  { from, change = {}, ...beside }: JsonObject,
  host: ToolHost,
): Promise<
  { readonly document: JsonObject; readonly issues: readonly Issue[] } | { readonly issue: Issue }
> {
  if (typeof from !== 'string') {
    return { issue: { ...wrongly(NO_FROM), path: 'from' } }
  }
  if (!isJsonObject(change)) return { issue: { ...wrongly(NO_CHANGE), path: 'change' } }
  const made = await pieceCalled(from.trim(), host)
  if ('issue' in made) return { issue: { ...made.issue, path: 'from' } }
  // A sound of a bank has what is different beside its "from", so a piece can be written like that as
  // well. It goes in after the change: what a bake tells of a piece with both is put there by hand.
  const first = changePiece(made.document, change)
  const { document, issues } = changePiece(first.document, beside)
  const message = `is ${made.name} with this change. A rehearsal keeps all of it in the bank, so the next change there needs no "from"`
  const said = await versionSaid(from.trim(), made, host)
  return {
    document,
    issues: [
      { kind: 'mended', path: '', message },
      ...said.map((issue) => ({ ...issue, path: 'from' })),
      ...first.issues,
      ...issues,
    ],
  }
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
