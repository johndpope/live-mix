// How to get at more takes of a sound than an answer tells of. A number is said only where it
// was counted in the very list that the other call brings: the same call with the highest
// limit, and that one in the folder that the line names. A folder of hundreds has more takes
// than any call tells of, and then no more is promised than what comes.

import { type SearchHit } from '../../library/search'
import { isAmong, meantAmong } from '../../library/search-within'
import { LIMITS } from './find-limits'
import { type LibraryRoot, type ToolLibrary } from './library'
import { placesMeant, placesOf, upFrom } from './named'
import { placeSaid } from './say-entry'
import { type Lying } from './spread'

/** How many more takes of a sound another call brings. */
export interface More {
  /** With a higher limit. */
  readonly higher: number
  /** With that and the folder it lies in, where those are more. */
  readonly inFolder: number
}

/** What the call was. */
interface Asked {
  /** What is told of some of the hits, no more than so many. */
  readonly tell: (its: Lying, most: number) => readonly SearchHit[]
  readonly limit: number
  /** Whether it looks in one folder already. */
  readonly isWithin: boolean
  /** Those that were named to the library. */
  readonly folders: readonly LibraryRoot[]
}

/** A folder with some of the hits right in it. */
interface Shelf {
  /** The folder that was named, and the path from there. */
  readonly folder: string
  readonly path: string
  /** Which of the hits, by where they stand among all. */
  readonly hits: number[]
}

/** The folders that the hits lie in, of which thousands of hits have a few hundred. */
function shelvesOf(library: ToolLibrary, lying: Lying): readonly Shelf[] {
  const shelves = new Map<string, Shelf>()
  for (const [at, { entry }] of [...lying.keys()].entries()) {
    for (const { folder, path: file } of placesOf(library, entry)) {
      const path = upFrom(file)
      const key = `${folder}\n${path}`
      const shelf = shelves.get(key) ?? { folder, path, hits: [] }
      shelf.hits.push(at)
      shelves.set(key, shelf)
    }
  }
  return [...shelves.values()]
}

/** Which of the hits a call brings that has a folder as "in", by how that is said beside one of them. */
function besideOf(
  shelves: readonly Shelf[],
  folders: readonly LibraryRoot[],
  said: string,
): readonly number[] {
  for (const place of placesMeant(folders, said)) {
    const its = shelves.filter(({ folder }) => isAmong(place, folder))
    const isMeant = meantAmong(
      { ...place, whole: true },
      its.map(({ path }) => path),
    )
    const hits = new Set(its.flatMap((shelf) => (isMeant(shelf.path) ? shelf.hits : [])))
    // A folder that was named is meant though nothing of these is in it.
    if (hits.size > 0 || place.path === '') return [...hits].sort((a, b) => a - b)
  }
  return []
}

/** Counts the takes that other calls bring of what is told of, by the id of the last that is told of each. */
export function moreTakes(
  library: ToolLibrary,
  lying: Lying,
  told: readonly SearchHit[],
  { tell, limit, isWithin, folders }: Asked,
): ReadonlyMap<string, More> {
  const isTold = new Set(told)
  const takesOf = (hit: SearchHit): string | undefined => lying.get(hit)?.takes
  const last = new Map(told.map((hit) => [takesOf(hit), hit]))
  const all = new Map<string, number>()
  for (const [hit, { takes }] of lying) {
    if (last.has(takes) && !isTold.has(hit)) all.set(takes, (all.get(takes) ?? 0) + 1)
  }
  if (all.size === 0) return new Map()
  const countIn = (hits: readonly SearchHit[], takes: string): number =>
    hits.filter((hit) => !isTold.has(hit) && takesOf(hit) === takes).length
  const most = limit < LIMITS.most ? tell(lying, LIMITS.most) : told
  // Where all of them lie is read once, and only where a folder is asked for.
  let shelves: readonly Shelf[] | undefined
  const each = [...lying]
  // A folder can have a hundred sounds with a hundred takes each, and is looked through once for all.
  const looked = new Map<string, readonly SearchHit[]>()
  const thereWith = (hit: SearchHit): readonly SearchHit[] => {
    const said = placeSaid(lying.get(hit)?.folder ?? '')
    let its = looked.get(said)
    if (its === undefined) {
      shelves ??= shelvesOf(library, lying)
      its = tell(new Map(besideOf(shelves, folders, said).map((at) => each[at])), LIMITS.most)
      looked.set(said, its)
    }
    return its
  }
  return new Map(
    [...last].flatMap(([takes, hit]): [string, More][] => {
      const many = takes === undefined ? 0 : (all.get(takes) ?? 0)
      if (takes === undefined || many === 0) return []
      const higher = countIn(most, takes)
      const isAll = higher === many || isWithin
      const there = isAll ? [] : thereWith(hit)
      return [[hit.entry.id, { higher, inFolder: Math.max(higher, countIn(there, takes)) }]]
    }),
  )
}
