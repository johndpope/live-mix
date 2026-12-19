// In which order the sounds of a library are told of. The best comes first, but whoever chooses
// wants to see what there is to choose between, so what lies in one folder or is one of a
// series is set back by each of those that was told of before it.

import { planFit } from '../../library/fit'
import { loopOf } from '../../library/loop'
import { type SearchHit } from '../../library/search'
import { type ToolLibrary } from './library'
import { foldersOf } from './named'
import { type Beside, type Rejected } from './rejected'
import { seriesOf } from './series'
import { Takes, takesOf } from './takes'

/** What meets a request over this is the very thing. Under it is what only goes for that. */
export const VERY = 0.7

/** How much a sound is set back by each before it that lies in its folder, and by each of its series. */
const OF_ONE_FOLDER = 0.02
const OF_ONE_SERIES = 0.05
/** More than any score and all that a sound can be set back by. */
const OVER = 10
/** What sets a loop back that cannot be brought to the piece: it comes after all of its kind that can. */
const OFF = OVER / 5
/**
 * What fits as well as another is by no more than this less what was asked for. So much two
 * sounds differ that are only named in another way, or filed with less doubt.
 */
const AS_WELL = 0.08
/** What sets a take back that has to wait: it comes after all else that fits as well. */
const WAITS = OVER / 2
/**
 * What is told in the place of a take that has to wait is by no more than this less what was
 * asked for. Over a library of 20,000 recordings nothing more came in with a wider limit, and
 * what comes in by one is something else.
 */
const AS_ANOTHER = 0.15

/** How much a sound is set back by what was rejected beside it. That is no more than the best score, however much it was. */
export function setBack({ folder, series }: Beside): number {
  return Math.min(1, OF_ONE_FOLDER * folder + OF_ONE_SERIES * series)
}

/** Where a hit lies, which sound it is a take of, and whether it is a loop that cannot be brought to the piece. */
export interface Lies {
  readonly folder: string
  readonly takes: string
  readonly isOff: boolean
}
/** The hits in their order, each with that. It is worked out once, since there can be thousands of them. */
export type Lying = ReadonlyMap<SearchHit, Lies>

/** The same loop is meant at any tempo where it was asked for by its whole name. */
function isOffAt(bpm: number, { entry, isNamed }: SearchHit): boolean {
  const loop = entry.type === 'sound' && !isNamed ? loopOf(entry) : undefined
  return loop !== undefined && loop !== 'bed' && 'refused' in planFit(loop, { bpm })
}

/** `bpm` is the tempo of the piece that they are for, where one was said. */
export function lyingOf(library: ToolLibrary, hits: readonly SearchHit[], bpm?: number): Lying {
  const folderIn = foldersOf(library)
  return new Map(
    hits.map((hit) => {
      const folder = folderIn(hit.entry)
      const isOff = bpm !== undefined && isOffAt(bpm, hit)
      return [hit, { folder, takes: takesOf(folder, hit.entry.name), isOff }]
    }),
  )
}

/** One of those that are not told of yet. */
interface Left {
  readonly hit: SearchHit
  readonly rank: number
  readonly takes: string
  readonly folder: string
  readonly series: string
}

/**
 * Whether something is as much what was asked for as another, but for one word at most that its
 * name does not say. What is known of a sound itself it has to be: no short one is another choice
 * for a long one, and no loop where one stroke was asked for. And it is the thing itself about as
 * much: a street that was made for an effect is no other choice for one that was recorded there.
 */
const isNearly = ({ met, thing }: SearchHit, other: SearchHit): boolean => {
  const less = other.met & ~met
  const isLess = (other.known & less) !== 0 || thing < other.thing - AS_ANOTHER
  return !isLess && (less & (less - 1)) === 0
}

/**
 * What is told in the place of a take that has to wait: the best of those that are nearly as much
 * what was asked for. A pack that has the words of a request in its names scores higher than all
 * others, and would keep every place with takes of one kick.
 */
function inPlaceOf(waiting: Left, left: ReadonlySet<Left>, takes: Takes): Left | undefined {
  let best: Left | undefined
  for (const each of left) {
    if (each.rank < waiting.rank - AS_ANOTHER || takes.isFull(each.takes)) continue
    if (!isNearly(each.hit, waiting.hit)) continue
    if (best === undefined || each.rank > best.rank) best = each
  }
  return best
}

/**
 * The best first, but not eight numbers of one series where others are as good:
 * whoever chooses wants to see what there is to choose between. What lies beside
 * something that was rejected comes later, as if that had been told before it.
 *
 * Nothing comes in that way that is less what was asked for than what it is told before, but for
 * one word where a take has to wait. A loop is no other choice where one stroke was asked for, nor
 * is a sound in another key, or a short one for a long one. Where nothing fits as well, the takes of
 * one sound are told one after another.
 */
export function spread(lying: Lying, limit: number, rejected: Rejected): SearchHit[] {
  const told = new Map<string, number>()
  const left = new Set(
    [...lying].map(([hit, { folder, takes, isOff }]): Left => {
      const { entry, score, meets, away } = hit
      // What is only of the same kind comes after the thing itself, and what is away after all that is here.
      const kind = (away ? 0 : 2 * OVER) + (meets >= VERY ? OVER : 0)
      const rank = kind + score - setBack(rejected.beside(entry)) - (isOff ? OFF : 0)
      const series = seriesOf(entry.name)
      return {
        ...{ hit, rank, takes },
        ...{ folder: `in ${folder}`, series: `as ${series}` },
      }
    }),
  )
  const before = (name: string): number => told.get(name) ?? 0
  const takes = new Takes()
  const chosen: SearchHit[] = []
  while (chosen.length < limit && left.size > 0) {
    let [first] = left
    for (const each of left) if (each.rank > first.rank) first = each
    if (takes.isFull(first.takes)) first = inPlaceOf(first, left, takes) ?? first
    const { rank: highest, hit: its } = first
    let best = first
    let most = -Infinity
    for (const each of left) {
      const { hit, rank, folder, series } = each
      // Whether it fits as well as the best of those that are left.
      if (rank < highest - AS_WELL || (its.met & ~hit.met) !== 0) continue
      const waits = takes.isFull(each.takes) ? WAITS : 0
      const now = rank - waits - OF_ONE_FOLDER * before(folder) - OF_ONE_SERIES * before(series)
      if (now > most) [best, most] = [each, now]
    }
    left.delete(best)
    takes.tell(best.takes)
    chosen.push(best.hit)
    for (const name of [best.folder, best.series]) told.set(name, before(name) + 1)
  }
  return chosen
}
