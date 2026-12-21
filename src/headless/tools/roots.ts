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

/** The way from a folder to one that lies in it. From the empty path it is all of the other one. */
export const wayFrom = (over: string, path: string): string =>
  over === '' ? path : path.split('/').slice(over.split('/').length).join('/')

/** Whether two paths are the same, or two names in one: a letter with its accent is one letter, in whichever way a disk writes it. */
export const isOneText = (text: string, other: string): boolean =>
  composed(text) === composed(other)

/** The way that two begin with. */
export function waySharedBy(way: string, other: string): string {
  const [steps, others] = [way, other].map((each) => each.split('/'))
  const differs = steps.findIndex((step, at) => !isOneText(step, others.at(at) ?? ''))
  return differs < 0 ? way : steps.slice(0, differs).join('/')
}

/** What a folder is called: the end of its path. */
export const nameOfFolder = (path: string): string => path.split(/[\\/]/).at(-1) ?? path

/** The whole path of the folder that a sound lies in. */
export const folderAt = (roots: Roots, { folder, path }: SoundPlace): string =>
  pathOf(roots.get(folder) ?? folder, upFrom(path))

/** Whether something lies in a folder, or in one that is in it. In the empty path everything does. */
export const isUnder = (path: string, folder: string): boolean =>
  folder === '' || `${composed(path)}/`.startsWith(`${composed(folder)}/`)

/**
 * Where a path leads that was right before some of the folders were found at
 * another place. The library itself knows one again that was moved. Undefined
 * where each of them is where it was.
 */
export function leadsOn(before: Roots, now: Roots): ((path: string) => string) | undefined {
  const gone = [...before]
    .map(([folder, was]) => ({ was, is: now.get(folder) ?? was }))
    .filter(({ was, is }) => was !== is)
    .sort((one, other) => other.was.length - one.was.length)
  if (gone.length === 0) return undefined
  return (path) => {
    const its = gone.find(({ was }) => isUnder(path, was))
    return its ? pathOf(its.is, wayFrom(its.was, path)) : path
  }
}

/** Whether two folders lie beside each other, and neither of them in the other one. */
export const isBeside = (path: string, other: string): boolean =>
  !isUnder(path, other) && !isUnder(other, path)

/**
 * Tells of a path whether a library knows what is there. It lies in a folder that
 * was named to it then, which was there and was looked through to its end.
 */
export function lookedAtIn(library: ToolLibrary | undefined): (path: string) => boolean {
  const looked = namedFolders(library).filter(
    ({ there, lookedMs, scanning, waiting }) =>
      there && lookedMs !== null && !scanning && waiting === 0,
  )
  return (path) => looked.some((folder) => isUnder(path, folder.path))
}
