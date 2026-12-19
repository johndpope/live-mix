// What was rejected in a folder of a library, when the folders of that change.
// It is known again where its folder lies then, by what was kept of it. That
// leads over one change and not over two: after the second neither the path nor
// the way from the folder that was named is what it was. So whoever names a
// folder to the library or takes one out does it in here, and what was rejected
// is kept anew by where it lies after that. Where it cannot be, that is told.

import { type JsonObject } from '../../core/json'
import { messageOf } from '../say'
import { type ToolHost } from './host'
import { type LibraryFound, type ToolLibrary } from './library'
import { asItLies, entriesIn } from './moved'
import { inTurn, type Records } from './records'
import { keptRejections, ofWhat } from './rejected'
import { type Rejection } from './rejections'
import { type Roots, rootsOf } from './roots'

/** What is rejected in a folder, by the names of the records. */
async function inFolders(host: ToolHost): Promise<ReadonlyMap<string, Rejection>> {
  const all = await keptRejections(host)
  return new Map(
    all.flatMap(({ name, rejection }) =>
      name === undefined || rejection.within === undefined ? [] : [[name, rejection] as const],
    ),
  )
}

/**
 * Keeps each of these by where it lies now, after the folders of the library lay
 * otherwise before. One that is at another path than it was kept under goes there
 * only where `hasGone` says that this is for good.
 */
async function keepAnew(
  kept: ReadonlyMap<string, Rejection>,
  { records, library }: { readonly records: Records; readonly library: ToolLibrary },
  before: Roots,
  hasGone: (rejection: Rejection, now: Rejection, roots: Roots) => boolean,
): Promise<void> {
  const entries = await entriesIn(library)
  const roots = rootsOf(library)
  for (const [name, rejection] of kept) {
    const its = asItLies(rejection, entries, roots, before)
    const now = ofWhat(its)
    if (now === name) {
      if (its !== rejection) await records.keep('rejections', name, its as unknown as JsonObject)
      continue
    }
    // What is said of that path already stays as it was said.
    if (kept.has(now) || !hasGone(rejection, its, roots)) continue
    await records.keep('rejections', now, its as unknown as JsonObject)
    await records.drop('rejections', name)
  }
}

/** What there is to say then. What was kept of it before can lead to where it lies as well, and over one change at the most. */
const unkeptSaid = (error: unknown): string =>
  `What was turned down in a folder could not be kept with the place it has now, so it may come up again: ${messageOf(error).replace(/\.?$/, '.')}`

/** Where the folders lay before one was named and this could not be kept anew. Whoever names that again goes on from there. */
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
  const roots = rootsOf(library)
  const found = await name()
  if (!records || !library) return { found, unkept: [] }
  const keep = async (): Promise<void> => {
    const [kept, before] = [await inFolders(host), layBefore.get(records) ?? roots]
    await keepAnew(kept, { records, library }, before, ({ folder = '' }, its, now) => {
      const { folder: root = '' } = its
      // The one that it was in was moved. Or that is out of the library, and this one is new there: what lay in the
      // library all the time is only like it.
      return root === folder || (!now.has(folder) && before.get(root) !== now.get(root))
    })
  }
  try {
    if ((await inFolders(host)).size > 0) await inTurn(records, keep)
    layBefore.delete(records)
    return { found, unkept: [] }
  } catch (error) {
    if (!layBefore.has(records)) layBefore.set(records, roots)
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
  if (!records || !library || typeof all === 'string' || all.size === 0) {
    await takeOut()
    return typeof all === 'string' ? [all] : []
  }
  return inTurn(records, async () => {
    // Once it is out nothing tells any more where what lay in it had gone before.
    const [kept, before] = [await inFolders(host), rootsOf(library)]
    await takeOut()
    const isOut = (folder: string, roots: Roots): boolean =>
      before.has(folder) && !roots.has(folder)
    const keeping = keepAnew(kept, { records, library }, before, ({ folder = '' }, _, roots) =>
      isOut(folder, roots),
    )
    return keeping.then(
      () => [],
      (error: unknown) => [unkeptSaid(error)],
    )
  })
}
