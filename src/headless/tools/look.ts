// Looking for a sound in both places at once: among what a person owns, and in
// what comes with the package. Each is told apart from what only goes along
// with it, so that an answer can say when nothing is what was asked for.

import { type SearchHit, type SoundQuery } from '../../library/search'
import { type LibraryEntry } from '../../library/types'
import {
  type CatalogueEntry,
  type CatalogueHit,
  type CatalogueKind,
  findInBank,
} from '../catalogue'
import { type Unwanted } from '../catalogue/search'
import { recipeNamed } from '../sound'
import { type ToolHost } from './host'
import { type LibraryScan, namedFolders, type ToolLibrary } from './library'
import { folderOf } from './named'
import { type Beside, type LeftOut, leftOutOf, NONE_LEFT_OUT, type Rejected } from './rejected'
import { seriesOf } from './series'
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
  /** What was rejected of what is asked for. */
  readonly out: LeftOut
  /** What was rejected of what comes nearest, where nothing is what is asked for. */
  readonly nearestOut: LeftOut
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

const entryOf = <T>({ entry }: { readonly entry: T }): T => entry

/** Those that come nearest, the best first. One that meets nothing is as near as any other. */
const nearestOf = <T extends { readonly meets: number }>(hits: readonly T[]): T[] =>
  hits.filter(({ meets }) => meets > 0).slice(0, NEAREST)

/** Looks in both, or in the one that is meant. What was rejected is left out, and what lies beside it comes later. */
export async function lookFor(
  look: Look,
  host: ToolHost,
  run: ToolRun,
  rejected: Rejected,
): Promise<Found> {
  const { library } = host
  const isOwn = library && namedFolders(library).length > 0 && look.where !== 'built-in'
  // With no words, all that ships is as good as any of it.
  const isShipped = look.text !== undefined && look.where !== 'library'
  return {
    own: isOwn ? await amongOwn(library, look, rejected) : undefined,
    bank: isShipped ? await amongBank(look, host, run, rejected) : undefined,
  }
}

async function amongOwn(
  library: ToolLibrary,
  { kind, like, text, seconds, piece, within, limit }: Look,
  rejected: Rejected,
): Promise<NonNullable<Found['own']>> {
  const { hits, unused, scan } = await library.search({
    ...{ text, seconds, piece, within, like: like?.id, limit: Infinity },
    ...(kind && OWN_KINDS[kind]),
  })
  // There is no end to what is like another. The first are the most like it.
  const isAny = like !== undefined && text === undefined
  const met = isAny ? hits : hits.filter(({ meets }) => meets >= WELL)
  const gone = new Set(hits.filter(({ entry }) => rejected.by(entry)))
  const isLeft = (hit: SearchHit): boolean => !gone.has(hit)
  const outOf = (its: readonly SearchHit[]): LeftOut =>
    leftOutOf(its.filter((hit) => gone.has(hit)).map(entryOf), rejected)
  const asLeft = (hit: SearchHit): SearchHit => ({ ...hit, entry: rejected.left(hit.entry) })
  const well = met.filter(isLeft)
  // An instrument stands for all of its recordings.
  const whole = new Set(well.map(({ entry }) => entry.id))
  const good = well.filter(({ partOf }) => partOf === undefined || !whole.has(partOf)).map(asLeft)
  return {
    good: spread(library, good, limit, rejected),
    count: good.filter(({ meets }) => meets >= VERY).length,
    ...{ nearest: nearestOf(hits.filter(isLeft)).map(asLeft), isAny: hits.length > 0 },
    ...{ unused, scan },
    // Of what is only like another no more is missed than would have been told.
    out: outOf(isAny ? met.slice(0, limit) : met),
    nearestOut: met.length > 0 ? NONE_LEFT_OUT : outOf(nearestOf(hits)),
  }
}

/** How much a sound is set back by each before it that lies in its folder, and by each of its series. */
const OF_ONE_FOLDER = 0.02
const OF_ONE_SERIES = 0.05
/** More than any score and all that a sound can be set back by. */
const OVER = 10

/** How much a sound is set back by what was rejected beside it. That is no more than the best score, however much it was. */
export function setBack({ folder, series }: Beside): number {
  return Math.min(1, OF_ONE_FOLDER * folder + OF_ONE_SERIES * series)
}

/**
 * The best first, but not eight numbers of one series where others are as good:
 * whoever chooses wants to see what there is to choose between. What lies beside
 * something that was rejected comes later, as if that had been told before it.
 */
function spread(
  library: ToolLibrary,
  hits: readonly SearchHit[],
  limit: number,
  rejected: Rejected,
): SearchHit[] {
  const told = new Map<string, number>()
  const left = new Set(
    hits.map((hit) => {
      const { entry, score, meets, away } = hit
      // What is only of the same kind comes after the thing itself, and what is away after all that is here.
      const kind = (away ? 0 : 2 * OVER) + (meets >= VERY ? OVER : 0)
      const rank = kind + score - setBack(rejected.beside(entry))
      const series = seriesOf(entry.name)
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
  rejected: Rejected,
): Promise<Looked<CatalogueEntry>> {
  const isSplit = kind === 'loop' || kind === 'one-shot'
  const query = {
    ...{ text, seconds, kind: kind && bankKind(kind) },
    limit: isSplit ? Infinity : Math.max(limit, NEAREST),
  }
  const search = async (unwanted?: Unwanted) => {
    const { hits, unused } = await findInBank(query, { workers, signal }, unwanted)
    return { hits: hits.filter(({ entry }) => isOfKind(entry, kind)), unused }
  }
  // What would be told if nothing was rejected says how many were left out.
  const all = await search()
  const { hits } = rejected.ofBank ? await search(rejected.ofBank) : all
  const goodOf = (its: readonly CatalogueHit[]) => its.filter(({ meets }) => meets >= WELL)
  const met = goodOf(all.hits)
  return {
    good: goodOf(hits).map(entryOf),
    nearest: nearestOf(hits).map(entryOf),
    ...{ isAny: all.hits.length > 0, unused: all.unused },
    out: leftOutOf(met.map(entryOf), rejected),
    nearestOut:
      met.length > 0 ? NONE_LEFT_OUT : leftOutOf(nearestOf(all.hits).map(entryOf), rejected),
  }
}
