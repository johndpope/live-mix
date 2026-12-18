// What was sent and is not made yet. It is kept as the draft of its title,
// `harbour-at-six@draft`: what has a mistake in it, so that the next call sends
// only what puts it right, what was only checked, and what is about to be made,
// so that it is not lost where the program is ended first. A title has one
// draft at a time, which stays after it was made, until the next one comes.

import { type JsonObject, sameJson } from '../../core/json'
import { type ToolHost } from './host'
import { isNextDraft, nameInTurn, type Titled } from './memory-works'
import { begunFrom, type PlayedAt } from './played'
import { type Draft, type KeptWork, readWorkName, versionName, type Works } from './works'

/** Where a document comes from, and what it plays. */
interface Origin {
  /** What it begins from, by each name under which that can have been rejected. */
  readonly begins: readonly PlayedAt[]
  /** The name of what it is set against, unless that is only the newest of its title. */
  readonly against?: string
  readonly plays: readonly PlayedAt[]
}

/** Keeps a document in the place of the last draft of its title. */
export async function keepAsDraft(
  { kind, title, document }: Titled & { readonly document: JsonObject },
  { begins, against, plays }: Origin,
  { works, making }: ToolHost,
): Promise<Draft> {
  // The call that puts it right is told of what it begins from, and of nothing that it is only set
  // against. One that still waits for the name of its recipe says that in its document.
  const isSaid = begunFrom([], plays).length > 0
  const from = isSaid ? undefined : begins.at(0)?.name
  const draft = await works.draft({
    ...{ kind, title, document },
    ...(from !== undefined && { from }),
    ...(against !== undefined && against !== from && { against }),
  })
  making.keepsOther(draft.name)
  return draft
}

/** Whether a title has a draft that was never made as it is, and that is another than the one of this name. */
export async function hasOtherDraft(
  its: Titled,
  name: string | undefined,
  works: Works,
): Promise<boolean> {
  const draft = await draftOf(its, works)
  return draft !== undefined && draft.name !== name && !(await wasMade(draft, works))
}

/** Whether a draft was made as it is. It need not be the newest: another can have been made at the same time. */
async function wasMade({ kind, title, document }: Draft, works: Works): Promise<boolean> {
  const newest = await works.newest({ kind, title })
  if (!newest) return false
  const { name, version } = readWorkName(newest.name)
  for (let number = Number(version); number > 0; number -= 1) {
    const found = await works.open(versionName(name, number))
    if ('work' in found && sameJson(found.work.document, document)) return true
  }
  return false
}

/** The change to the newest version of a title that was sent since and never made, where there is one. */
export async function changeNotMade(
  { name, kind, title, document }: KeptWork,
  works: Works,
): Promise<Draft | undefined> {
  const draft = await draftOf({ kind, title }, works)
  return draft?.from === name && !sameJson(draft.document, document) ? draft : undefined
}

/** The draft of a title. Something of another kind can have the first of the names that it could have. */
async function draftOf(its: Titled, works: Works): Promise<Draft | undefined> {
  for (let turn = 1; ; turn += 1) {
    const name = nameInTurn(its, turn)
    const found = await works.open(versionName(name, 'draft'))
    if ('draft' in found && isNextDraft(its, found.draft)) return found.draft
    if ('wrong' in found && 'wrong' in (await works.open(name))) return undefined
  }
}
