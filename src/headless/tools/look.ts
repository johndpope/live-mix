// Looking for a sound in both places at once: among what a person owns, and in
// what comes with the package. Each is told apart from what only goes along
// with it, so that an answer can say when nothing is what was asked for.

import { type SearchHit, type SoundQuery } from '../../library/search'
import { type LibraryEntry } from '../../library/types'
import { type CatalogueEntry, type CatalogueKind, findInBank } from '../catalogue'
import { recipeNamed } from '../sound'
import { type ToolHost } from './host'
import { type LibraryScan, type ToolLibrary } from './library'
import { folderOf } from './named'
import { type ToolRun } from './tool'

/** What can be asked for. A sound effect that comes with the package is a `recipe`, and an `effect` is what others go through. */
export const SOUND_KINDS = ['instrument', 'loop', 'one-shot', 'effect', 'recipe'] as const
export type SoundKind = (typeof SOUND_KINDS)[number]

/** What to look for. */
export interface Look {
  /** Absent for both. */
  readonly where?: 'library' | 'built-in'
  readonly text?: string
  readonly kind?: SoundKind
  readonly seconds?: readonly [least: number, most: number]
  readonly piece?: SoundQuery['piece']
  readonly within?: SoundQuery['within']
  /** The sound of the library that others are to be like. */
  readonly like?: LibraryEntry
  /** How many are told of at most. */
  readonly limit: number
}

/** What was found in one of the two. */
export interface Looked<T> {
  /** What is asked for, the best first, and no more of it than is told of. */
  readonly good: readonly T[]
  /** What comes nearest to it, whether it is good or not. None where nothing has anything to do with it. */
  readonly nearest: readonly T[]
  /** Whether there was anything to look at. */
  readonly isAny: boolean
  /** Words that nothing meets. */
  readonly unused: readonly string[]
}

export interface Found {
  /** Absent where it was not looked through. `count` is how many are the very thing. */
  readonly own?: Looked<SearchHit> & { readonly count: number; readonly scan?: LibraryScan }
  readonly bank?: Looked<CatalogueEntry>
}

/** How well a thing has to be what was asked for. Under it is what only goes along with that. */
export const WELL = 0.5
/** Over it, it is the very thing. */
const VERY = 0.7
const NEAREST = 3

const OWN_KINDS: Readonly<Partial<Record<SoundKind, Pick<SoundQuery, 'type' | 'loop'>>>> = {
  instrument: { type: 'instrument' },
  loop: { type: 'sound', loop: true },
  'one-shot': { type: 'sound', loop: false },
}

/** Whether a person can own one. The others are what the package brings. */
export const canBeOwn = (kind: SoundKind): boolean => OWN_KINDS[kind] !== undefined

/** What a kind is called where what ships is looked through. Nothing of that is a recording. */
export const bankKind = (kind: SoundKind): CatalogueKind =>
  kind === 'instrument' ? 'sound' : kind === 'effect' ? 'effect' : 'recipe'

/** Those that come nearest, the best first. One that meets nothing is as near as any other. */
const nearestOf = <T extends { readonly meets: number }>(hits: readonly T[]): T[] =>
  hits.filter(({ meets }) => meets > 0).slice(0, NEAREST)

/** Looks in both, or in the one that is meant. */
export async function lookFor(look: Look, host: ToolHost, run: ToolRun): Promise<Found> {
  const { library } = host
  const isOwn = library && library.folders().length > 0 && look.where !== 'built-in'
  // With no words, all that ships is as good as any of it.
  const isShipped = look.text !== undefined && look.where !== 'library'
  return {
    own: isOwn ? await amongOwn(library, look) : undefined,
    bank: isShipped ? await amongBank(look, host, run) : undefined,
  }
}

async function amongOwn(
  library: ToolLibrary,
  { kind, like, text, seconds, piece, within, limit }: Look,
): Promise<NonNullable<Found['own']>> {
  const { hits, unused, scan } = await library.search({
    ...{ text, seconds, piece, within, like: like?.id, limit: Infinity },
    ...(kind && OWN_KINDS[kind]),
  })
  // There is no end to what is like another. The first are the most like it.
  const isAny = like !== undefined && text === undefined
  const well = isAny ? hits : hits.filter(({ meets }) => meets >= WELL)
  // An instrument stands for all of its recordings.
  const whole = new Set(well.map(({ entry }) => entry.id))
  const good = well.filter(({ partOf }) => partOf === undefined || !whole.has(partOf))
  return {
    good: spread(library, good, limit),
    count: good.filter(({ meets }) => meets >= VERY).length,
    ...{ nearest: nearestOf(hits), isAny: hits.length > 0, unused, scan },
  }
}

/** How much a sound is set back by each before it that lies in its folder, and by each of its series. */
const OF_ONE_FOLDER = 0.02
const OF_ONE_SERIES = 0.05
/** More than any score and all that a sound can be set back by. */
const OVER = 10

/**
 * The best first, but not eight numbers of one series where others are as good:
 * whoever chooses wants to see what there is to choose between.
 */
function spread(library: ToolLibrary, hits: readonly SearchHit[], limit: number): SearchHit[] {
  const told = new Map<string, number>()
  const left = new Set(
    hits.map((hit) => {
      const { entry, score, meets, away } = hit
      // What is only of the same kind comes after the thing itself, and what is away after all that is here.
      const rank = score + (away ? 0 : 2 * OVER) + (meets >= VERY ? OVER : 0)
      const series = entry.name.replace(/\d+/g, '#')
      return { hit, rank, folder: `in ${folderOf(library, entry)}`, series: `as ${series}` }
    }),
  )
  const before = (name: string): number => told.get(name) ?? 0
  const chosen: SearchHit[] = []
  while (chosen.length < limit && left.size > 0) {
    let [best] = left
    let most = -Infinity
    for (const each of left) {
      const { rank, folder, series } = each
      const now = rank - OF_ONE_FOLDER * before(folder) - OF_ONE_SERIES * before(series)
      if (now > most) [best, most] = [each, now]
    }
    left.delete(best)
    chosen.push(best.hit)
    for (const name of [best.folder, best.series]) told.set(name, before(name) + 1)
  }
  return chosen
}

/** Whether a sound effect goes round, where that is asked. The search knows only that it is one. */
export const isOfKind = ({ id }: CatalogueEntry, kind: SoundKind | undefined): boolean =>
  (kind !== 'loop' && kind !== 'one-shot') ||
  (recipeNamed(id)?.recipe.loop === true) === (kind === 'loop')

async function amongBank(
  { text, kind, seconds, limit }: Look,
  { workers }: ToolHost,
  { signal }: ToolRun,
): Promise<Looked<CatalogueEntry>> {
  const isSplit = kind === 'loop' || kind === 'one-shot'
  const found = await findInBank(
    {
      ...{ text, seconds, kind: kind && bankKind(kind) },
      limit: isSplit ? Infinity : Math.max(limit, NEAREST),
    },
    { workers, signal },
  )
  const hits = found.hits.filter(({ entry }) => isOfKind(entry, kind))
  return {
    good: hits.filter(({ meets }) => meets >= WELL).map(({ entry }) => entry),
    nearest: nearestOf(hits).map(({ entry }) => entry),
    ...{ isAny: hits.length > 0, unused: found.unused },
  }
}
