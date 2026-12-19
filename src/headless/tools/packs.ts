// Where in a person's library a call means: a folder that was named to it, one
// inside that by its path, or any folder by what it is called, such as a pack.

import { isAmong, meantAmong } from '../../library/search-within'
import { type LibraryEntry, type SoundPlace } from '../../library/types'
import { listed, nearestNames } from '../names'
import { quoted } from '../say'
import { type Lying } from './folder-tree'
import { namedFolders, type ToolLibrary } from './library'
import { foldersOf, namesIn, placesMeant, placesOf, upFrom, type Within } from './named'
import { lazily } from './rejected'
import { rootsOf } from './roots'

/** The place that is meant, or what folders are called much like it where there is none. */
export type FoundPlace = { readonly within: Within } | { readonly near: readonly string[] }

/** Finds the folder a call means. One that is called just this comes before all that have it in their names. */
export async function placeNamed(library: ToolLibrary, asked: string): Promise<FoundPlace> {
  if (/^[\s\\/]*$/.test(asked)) return { near: [] }
  const places = placesMeant(namedFolders(library), asked)
  const [first] = places
  // A folder that was named is there also before anything in it was read.
  if (first.folder !== undefined && first.path === '') return { within: first }
  for (const within of [...places.map((place) => ({ ...place, whole: true })), ...places]) {
    const { hits } = await library.search({ within, limit: 1 })
    if (hits.length > 0) return { within }
  }
  return { near: await foldersLike(library, namesIn(asked).at(-1) ?? asked) }
}

/** What is said where no folder is meant. */
export const noPlace = (asked: string, near: readonly string[]): string =>
  `The library has no folder ${quoted(asked)}. ${
    near.length === 0
      ? 'sound_folders without "in" tells which there are.'
      : `Was ${listed(near.map(quoted), 'or')} meant?`
  }`

/** Something that lies in a place, and the whole path of the folder that is meant by it there. */
export interface LyingIn extends Lying {
  readonly at: string
  readonly place: SoundPlace
}

/**
 * All that lies in a place, each with the folders it is in from there on. What is there twice is
 * told of twice. What has gone from a folder is no longer in it, but where that is not there
 * itself: its disk can come back with all of it.
 */
export async function lyingIn(library: ToolLibrary, within: Within): Promise<LyingIn[]> {
  const { hits } = await library.search({ within, limit: Infinity })
  const roots = rootsOf(library)
  // All that is in a folder is counted where it is asked for itself, so that is for what has gone alone.
  const there = lazily(
    () => new Set(library.folders().flatMap(({ id, there: isThere }) => (isThere ? [id] : []))),
  )
  const placesIn = (entry: LibraryEntry): readonly SoundPlace[] =>
    placesOf(library, entry).filter(({ folder }) => isAmong(within, folder))
  // It is looked for as a search does, which takes a part of a name for the whole of it.
  const isMeant = meantAmong(
    within,
    hits.flatMap(({ entry }) => placesIn(entry).map(({ path }) => upFrom(path))),
  )
  const inPlace = (entry: LibraryEntry): LyingIn[] =>
    placesIn(entry).flatMap((place) => {
      const { folder, path, away = false } = place
      if (away && there().has(folder)) return []
      const way = path.split('/').slice(0, -1)
      for (let count = 0; count <= way.length; count += 1) {
        const over = way.slice(0, count)
        if (!isMeant(over.join('/'))) continue
        const at = [roots.get(folder) ?? '', ...over].join('/')
        return [{ entry, folders: way.slice(count), at, place }]
      }
      return []
    })
  return hits.flatMap(({ entry }) => inPlace(entry))
}

/** The folders that were named or lie anywhere in those, and are called much like this. */
async function foldersLike(library: ToolLibrary, asked: string): Promise<string[]> {
  const { hits } = await library.search({ limit: Infinity })
  const folderIn = foldersOf(library)
  return nearestNames(asked, [
    ...namedFolders(library).map(({ name }) => name),
    ...hits.flatMap(({ entry }) => folderIn(entry).split('/')),
  ])
}
