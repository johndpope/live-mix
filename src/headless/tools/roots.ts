// The folders that were named to a library, and where something lies in them.
// What a person rejected in one is kept by the whole path that the folder had
// and the way from there. Both can change: the folder is moved, it is taken out
// and named again, or the one over it is named in its place. Here it is found
// by what is known of the library now.

import { type SoundPlace } from '../../library/types'
import { namedFolders, type ToolLibrary } from './library'
import { composed } from './likeness'
import { liesIn, upFrom } from './named'
import { type WhatIsOut } from './rejections'

/** The folders that were named to a library, by what a place has them by. */
export type Roots = ReadonlyMap<string, string>
export const rootsOf = (library: ToolLibrary | undefined): Roots =>
  new Map(namedFolders(library).map(({ id, path }) => [id, path] as const))

/** The whole path of a folder: of the one that was named to the library, and the way from there. */
export const pathOf = (within: string, way: string): string =>
  way === '' ? within : `${within}/${way}`

/** What a folder is called: the end of its path. */
export const nameOfFolder = (path: string): string => path.split(/[\\/]/).at(-1) ?? path

/** The whole path of the folder that a sound lies in. */
export const folderAt = (roots: Roots, { folder, path }: SoundPlace): string =>
  pathOf(roots.get(folder) ?? folder, upFrom(path))

/** Whether something lies in a folder, or in one that is in it. In the empty path everything does. */
const isUnder = (path: string, folder: string): boolean =>
  folder === '' || `${composed(path)}/`.startsWith(`${composed(folder)}/`)

/**
 * Where the folder that was named to the library lies now, for something that
 * was rejected in it. Undefined where the path that was kept still says it.
 *
 * What holds is where most of what lay there is by now. An id alone says
 * little: an older live-mix gave that of a folder which was taken out to the
 * next one that was named.
 */
export function movedTo(
  { id, folder = '', within, holds = [] }: WhatIsOut,
  library: ToolLibrary,
  roots: Roots,
): string | undefined {
  const now = roots.get(folder)
  if (within === undefined || now === within) return undefined
  const lay = holds.map((each) => library.get(each)?.places ?? [])
  const isMost = (isThere: (places: readonly SoundPlace[]) => boolean): boolean =>
    2 * lay.filter(isThere).length > lay.length
  // The one over it can have been named in its place, or one that is in it.
  const isStill = (place: SoundPlace): boolean =>
    isUnder(folderAt(roots, place), pathOf(within, id))
  if (isMost((places) => liesIn(places).some(isStill))) return undefined

  const hasIt = (root: string): boolean =>
    isMost((places) => places.some((place) => place.folder === root && isUnder(place.path, id)))
  if (now !== undefined && hasIt(folder)) return now
  // Taken out, moved and named again it is known by another id. What was named by itself has no
  // way to it from there, and goes by its name: a larger folder can have a copy of all of it.
  const isCalledSo = (path: string): boolean => nameOfFolder(path) === nameOfFolder(within)
  return [...roots].find(([root, path]) => (id !== '' || isCalledSo(path)) && hasIt(root))?.[1]
}
