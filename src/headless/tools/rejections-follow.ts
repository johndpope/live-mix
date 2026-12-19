// What was rejected in a folder of a library, when the folders of that change.
// It is known again where its folder lies then, by what was kept of it. That
// leads over one change and not over two: after the second neither the path nor
// the way from the folder that was named is what it was. So whoever names a
// folder to the library or takes one out does it in here, and what was rejected
// is kept anew by where it lies after that.

import { type JsonObject } from '../../core/json'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { asItLies, entriesIn } from './moved'
import { inTurn, type Records } from './records'
import { keptRejections, ofWhat } from './rejected'
import { type Rejection } from './rejections'
import { type Roots, rootsOf } from './roots'

/** What is rejected in a folder, by the names of the records. Where nobody can say what is kept there is nothing to keep anew. */
async function inFolders(host: ToolHost): Promise<ReadonlyMap<string, Rejection>> {
  const all = await keptRejections(host).catch(() => [])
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

/** Names a folder to the library. */
export async function namingFolder<T>(host: ToolHost, name: () => Promise<T>): Promise<T> {
  const { records, library } = host
  const before = rootsOf(library)
  const found = await name()
  if (!records || !library || (await inFolders(host)).size === 0) return found
  const keeping = inTurn(records, async () =>
    keepAnew(await inFolders(host), { records, library }, before, ({ folder = '' }, now, roots) => {
      const { folder: root = '' } = now
      // The one that it was in was moved. Or that is out of the library, and this one is new there: what lay in the
      // library all the time is only like it.
      return root === folder || (!roots.has(folder) && before.get(root) !== roots.get(root))
    }),
  )
  // Where that cannot be written it counts as it was kept, which leads to where it lies as well.
  await keeping.catch(() => undefined)
  return found
}

/** Takes a folder out of the library. */
export async function takingFolderOut(host: ToolHost, takeOut: () => Promise<void>): Promise<void> {
  const { records, library } = host
  if (!records || !library || (await inFolders(host)).size === 0) return takeOut()
  await inTurn(records, async () => {
    // Once it is out nothing tells any more where what lay in it had gone before.
    const [kept, before] = [await inFolders(host), rootsOf(library)]
    await takeOut()
    const isOut = (folder: string, roots: Roots): boolean =>
      before.has(folder) && !roots.has(folder)
    await keepAnew(kept, { records, library }, before, ({ folder = '' }, _, roots) =>
      isOut(folder, roots),
    ).catch(() => undefined)
  })
}
