// What was rejected in a folder of a library, when the folders of that change.
// It is known again where its folder lies then, by what was kept of it. What the
// library was asked for says what is new in it and what has left it, and nothing
// tells that later. So whoever names a folder to the library or takes one out does
// it in here, and what was rejected is kept anew by where it lies after that,
// together with where it lay before. Where it cannot be, that is told.

import { type JsonObject, sameJson } from '../../core/json'
import { messageOf } from '../say'
import { type ToolHost } from './host'
import { asItLies, type Done } from './kept-anew'
import { entriesIn, type LibraryFound, type ToolLibrary } from './library'
import { lyingOf } from './lying'
import { knownAs, layingAt } from './moved'
import { inTurn, type Records } from './records'
import { asRejection, isSame, ofWhat, type Rejection, type WhatIsOut } from './rejection'
import { isToldBy, keepRejection, type KeptRejection, keptRejections } from './rejections-kept'
import { leadsOn, type Roots, rootsOf } from './roots'

const isInFolder = ({ rejection }: KeptRejection): boolean => rejection.within !== undefined

/** What is rejected in a folder, and kept beside the library. */
const inFolders = async (host: ToolHost): Promise<readonly KeptRejection[]> =>
  (await keptRejections(host)).filter(isInFolder)

/** What is known of the folders of a library, once these lie otherwise. */
interface Change extends Done {
  /** Whether one that lies at another path now than it was kept by does so for good, whatever else says it. */
  readonly hasGone?: (rejection: Rejection) => boolean
}

/** Whether a record says of a rejection all that there is to say. */
const isKeptSo = (its: Rejection, record: JsonObject | undefined): boolean =>
  record !== undefined && sameJson(JSON.parse(JSON.stringify(its)) as JsonObject, record)

/**
 * Keeps where the copies of each lie, and a part that was found by itself, once the
 * library has found the folder around those at another place. They are what they were.
 */
async function keepLeadingOn(records: Records, before: Roots, now: Roots): Promise<void> {
  const leads = leadsOn(before, now)
  if (!leads) return
  const led = <Its extends WhatIsOut>(unit: Its): Its =>
    unit.elsewhere ? { ...unit, elsewhere: unit.elsewhere.map(leads) } : unit
  for (const { name, record } of await records.all('rejections')) {
    const its = asRejection(record)
    if (its?.within === undefined) continue
    const { part, except, twins } = its
    const on = {
      ...led(its),
      ...(part !== undefined && { part: leads(part) }),
      ...(except && { except: except.map(led) }),
      ...(twins && { twins: twins.map(led) }),
    }
    if (!isKeptSo(on, record)) await keepRejection(records, name, on)
  }
}

/**
 * Keeps each of these by where it lies now, and a copy that has come in sight by
 * itself. One of which only a part is known to be somewhere stays as it is kept:
 * the rest can come in sight as well.
 */
async function keepAnew(
  kept: readonly KeptRejection[],
  { records, library }: { readonly records: Records; readonly library: ToolLibrary },
  { hasGone = () => false, ...done }: Change = {},
): Promise<void> {
  const roots = rootsOf(library)
  const lying = lyingOf(library, await entriesIn(library), roots)
  const names = new Set(
    kept.flatMap(({ name, also = [] }) => [name, ...also.map((each) => each.name)]),
  )
  // A word on a larger folder is kept by itself, whatever else says the same of a part of that.
  const all = kept.flatMap((each) => [each, ...(each.also ?? []).filter(({ whole }) => whole)])
  for (const { name, record, rejection, whole, hasLeft = false, isStoodIn, also = [] } of all) {
    const its = asItLies(whole ?? rejection, lying, done)
    const now = ofWhat(its)
    const isAtName = now === name
    // Where no more than a copy stands in for it, it stays as it is kept.
    const isGone = !isStoodIn && (name === undefined || hasLeft || hasGone(whole ?? rejection))
    // What is said of that path already stays as it was said.
    const isToKeep = isAtName ? !isKeptSo(its, record) : isGone && !names.has(now)
    // As long as the record is there that it has at another path, this one says that it lay there.
    const old = isToKeep && !isAtName && record ? asRejection(record) : undefined
    const { lay = [] } = its
    const wasAt = old && !lay.some((each) => isSame(each, old)) ? [knownAs(old)] : []
    if (isToKeep) {
      await keepRejection(records, now, wasAt.length > 0 ? layingAt(its, [...lay, ...wasAt]) : its)
      names.add(now)
    }
    const isKept = isAtName || isToKeep
    const more = isKept ? also.filter((each) => isToldBy(each, its)).map((each) => each.name) : []
    for (const each of isToKeep && !isAtName ? [name, ...more] : more) {
      if (each !== undefined) await records.drop('rejections', each)
    }
    if (wasAt.length > 0) await keepRejection(records, now, its)
  }
}

/**
 * All rejections there are, with a record for each. A copy that has come in sight
 * since a folder was named has none before that, and what is said of it alone
 * would be said of the other one as well.
 */
export async function keptApart(
  host: ToolHost,
  records: Records,
): Promise<readonly KeptRejection[]> {
  const { library } = host
  const kept = await keptRejections(host)
  const all = kept.filter(isInFolder)
  if (!library || all.every(({ name }) => name !== undefined)) return kept
  await keepAnew(all, { records, library })
  return keptRejections(host)
}

/** What there is to say then. What was kept of it before can lead to where it lies as well, and over one change at the most. */
const unkeptSaid = (error: unknown): string =>
  `What was turned down in a folder could not be kept with the place it has now, so it may come up again: ${messageOf(error).replace(/\.?$/, '.')}`

/** How the folders lay before one was named and this could not be kept anew. Whoever names that again goes on from there. */
const layBefore = new WeakMap<Records, Roots>()

/** What a folder came to that was named to the library, and what there is to say of what was rejected in one. */
export interface NamedFolder {
  readonly found: LibraryFound
  readonly unkept: readonly string[]
}

/** Names a folder to the library. */
export async function namingFolder(
  host: ToolHost,
  name: () => Promise<LibraryFound>,
): Promise<NamedFolder> {
  const { records, library } = host
  if (!records || !library) return { found: await name(), unkept: [] }
  const lay = rootsOf(library)
  const found = await name()
  const keep = async (): Promise<void> => {
    const [now, before] = [rootsOf(library), layBefore.get(records) ?? lay]
    // The library has found the folder that it was in at another place.
    const hasGone = ({ folder = '', within }: Rejection): boolean =>
      within === before.get(folder) && within !== now.get(folder)
    await keepLeadingOn(records, before, now)
    const kept = await inFolders(host)
    await keepAnew(kept, { records, library }, { before, named: found.folder, hasGone })
  }
  try {
    if ((await inFolders(host)).length > 0) await inTurn(records, keep)
    layBefore.delete(records)
    return { found, unkept: [] }
  } catch (error) {
    if (!layBefore.has(records)) layBefore.set(records, lay)
    const again = JSON.stringify({ folder: found.folder })
    return {
      found,
      unkept: [`${unkeptSaid(error)} Once that is mended, add_sounds with ${again} keeps it.`],
    }
  }
}

/** Takes a folder out of the library, and answers with what there is to say of what was rejected in one. */
export async function takingFolderOut(
  host: ToolHost,
  takeOut: () => Promise<void>,
): Promise<readonly string[]> {
  const { records, library } = host
  const all = await inFolders(host).catch(unkeptSaid)
  if (!records || !library || typeof all === 'string' || all.length === 0) {
    await takeOut()
    return typeof all === 'string' ? [all] : []
  }
  return inTurn(records, async () => {
    // Once it is out nothing tells any more where what lay in it had gone before.
    const [kept, before] = [await inFolders(host), rootsOf(library)]
    await takeOut()
    const roots = rootsOf(library)
    const hasGone = ({ folder = '' }: Rejection): boolean =>
      before.has(folder) && !roots.has(folder)
    return keepAnew(kept, { records, library }, { before, hasGone }).then(
      () => [],
      (error: unknown) => [unkeptSaid(error)],
    )
  })
}
