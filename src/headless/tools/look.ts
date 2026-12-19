// Looking for a sound in both places at once: among what a person owns, and in
// what comes with the package. Each is told apart from what only goes along
// with it, so that an answer can say when nothing is what was asked for.

import { type SearchHit, type SearchResult, type SoundQuery } from '../../library/search'
import { NOT_SAID } from '../../library/search-wish'
import { type LibraryEntry } from '../../library/types'
import {
  type CatalogueEntry,
  type CatalogueHit,
  type CatalogueKind,
  findInBank,
} from '../catalogue'
import { type Unwanted } from '../catalogue/search'
import { recipeNamed } from '../sound'
import { withCalled } from './called-so'
import { type ToolHost } from './host'
import { type LeftOut, leftOutOf, NONE_LEFT_OUT } from './left-out'
import { type LibraryRoot, type LibraryScan, namedFolders, type ToolLibrary } from './library'
import { type Rejected } from './rejected'
import { type Lying, lyingOf, spread, VERY } from './spread'
import { type More, moreTakes } from './takes-more'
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
  /**
   * Absent where it was not looked through. `all` is how many could be told of, `count` how many
   * of those are the very thing as much as every one that is told of, and `takes` how to get at
   * more takes of some of those, by the id of the last of each. `namesakes` are only called so
   * and are something else, where nothing is near. `isAnyMet` says whether a word of it is met
   * by anything, near or not.
   */
  readonly own?: Looked<SearchHit> &
    Pick<SearchResult, 'asked' | 'lacks'> & {
      readonly all: number
      readonly count: number
      readonly namesakes: readonly SearchHit[]
      readonly isAnyMet: boolean
      readonly takes: ReadonlyMap<string, More>
      readonly scan?: LibraryScan
    }
  readonly bank?: Looked<CatalogueEntry>
}

/** How well a thing has to be what was asked for. Under it is what only goes along with that. */
export const WELL = 0.5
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

/**
 * Those that come nearest, the best first. One that meets nothing is as near as any other, and so
 * is one that only does not say that it is something else.
 */
const nearestOf = <T extends { readonly meets: number }>(hits: readonly T[]): T[] =>
  hits.filter(({ meets }) => meets > NOT_SAID).slice(0, NEAREST)

/** Looks in both, or in the one that is meant. What was rejected is left out, and what lies beside it comes later. */
export async function lookFor(
  look: Look,
  host: ToolHost,
  run: ToolRun,
  rejected: Rejected,
): Promise<Found> {
  const { library } = host
  const folders = namedFolders(library)
  const isOwn = library && folders.length > 0 && look.where !== 'built-in'
  // With no words, all that ships is as good as any of it.
  const isShipped = look.text !== undefined && look.where !== 'library'
  return {
    own: isOwn ? await amongOwn(library, folders, look, rejected) : undefined,
    bank: isShipped ? await amongBank(look, host, run, rejected) : undefined,
  }
}

async function amongOwn(
  library: ToolLibrary,
  folders: readonly LibraryRoot[],
  { kind, like, text, seconds, piece, within, limit }: Look,
  rejected: Rejected,
): Promise<NonNullable<Found['own']>> {
  // There is no end to what is like another. The first are the most like it.
  const isAny = like !== undefined && text === undefined
  // Whether something was rejected of what comes nearest is only known of all that there is.
  const { hits, unused, asked, lacks, scan } = await library.search({
    ...{ text, seconds, piece, within, like: like?.id, limit: Infinity },
    ...(kind && OWN_KINDS[kind]),
    ...(!isAny && !rejected.isAny && { least: WELL }),
  })
  const met = isAny ? hits : hits.filter(({ meets }) => meets >= WELL)
  const gone = new Set(rejected.isAny ? hits.filter(({ entry }) => rejected.by(entry)) : [])
  const isLeft = (hit: SearchHit): boolean => !gone.has(hit)
  const outOf = (its: readonly SearchHit[]): LeftOut =>
    leftOutOf(its.filter((hit) => gone.has(hit)).map(entryOf), rejected)
  const asLeft = (hit: SearchHit): SearchHit => {
    const entry = rejected.left(hit.entry)
    return entry === hit.entry ? hit : { ...hit, entry }
  }
  const well = met.filter(isLeft)
  // An instrument stands for all of its recordings, but for one that is asked for by its whole name.
  const whole = new Set(well.map(({ entry }) => entry.id))
  const good = well
    .filter(({ partOf, isNamed }) => isNamed ?? (partOf === undefined || !whole.has(partOf)))
    .map(asLeft)
  const lying = lyingOf(library, good, piece?.bpm)
  const others = hits.filter(isLeft)
  const nearest = nearestOf(others)
  const isNamesake = ({ says }: SearchHit): boolean =>
    asked.thing !== undefined && says.includes(asked.thing)
  const tell = (its: Lying, most: number): readonly SearchHit[] =>
    withCalled(spread(its, most, rejected), [...its.keys()], { asked, lacks }, most)
  const told = tell(lying, limit)
  const isVery = (hit: SearchHit): boolean => hit.told >= VERY
  const wordsOf = ({ met, goes }: SearchHit): number => met & ~goes
  // The words that all of those meet. Where eight closed hats are told of no open one is counted.
  const shared = told.filter(isVery).reduce((bits, hit) => bits & wordsOf(hit), ~0)
  return {
    ...{ good: told, all: good.length },
    takes: moreTakes(library, lying, told, {
      ...{ tell, limit, isWithin: within !== undefined, folders },
    }),
    count: good.filter((hit) => isVery(hit) && (shared & ~wordsOf(hit)) === 0).length,
    ...{ nearest: nearest.map(asLeft), isAny: hits.length > 0 },
    namesakes: nearest.length > 0 ? [] : others.slice(0, NEAREST).filter(isNamesake).map(asLeft),
    isAnyMet: others.some((hit) => wordsOf(hit) !== 0),
    ...{ unused, asked, lacks, scan },
    // Of what is only like another no more is missed than would have been told.
    out: outOf(isAny ? met.slice(0, limit) : met),
    nearestOut: met.length > 0 ? NONE_LEFT_OUT : outOf(nearestOf(hits)),
  }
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
