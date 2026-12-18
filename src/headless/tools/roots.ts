// The folders that were named to a library, and where something lies in them.

import { type SoundPlace } from '../../library/types'
import { namedFolders, type ToolLibrary } from './library'
import { composed } from './likeness'
import { upFrom } from './named'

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
export const isUnder = (path: string, folder: string): boolean =>
  folder === '' || `${composed(path)}/`.startsWith(`${composed(folder)}/`)
