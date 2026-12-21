// All rejections there are, as they were kept and as they hold now. A folder can
// lie elsewhere since, an instrument can go by another id, and a library says of
// its own sounds what was said of them. What cannot be read is told, and is not left
// out in silence.

import { type JsonObject } from '../../core/json'
import { reasonKept } from '../../library/library'
import { type LibraryInstrument } from '../../library/types'
import { type ToolHost } from './host'
import { entriesIn, playedBy, type ToolLibrary } from './library'
import { composed } from './likeness'
import { lyingOf } from './lying'
import { madeFrom } from './made-here'
import { asTheyAreFound, type Found } from './moved'
import { type Records, type Unread } from './records'
import { isMadeHere, isOfLibrary, lazily, type Rejected, rejectedBy } from './rejected'
import { allOut } from './rejected-parts'
import {
  asRejection,
  eachOnce,
  isSame,
  ofWhat,
  type Rejection,
  type Unit,
  type WhatIsOut,
  wordOn,
} from './rejection'
import { lookedAtIn, type Roots, rootsOf } from './roots'
import { filesIn } from './series'
import { type Asked } from './trail'
import { asRead, type AsRead } from './unread'
import { type FoundWork, type Works } from './works'

/** What was made under a name, with nothing that was rejected among what is near where nothing was. */
export async function openLeft(
  name: string,
  host: Pick<ToolHost, 'works' | 'records' | 'library'>,
): Promise<FoundWork> {
  const { works } = host
  const found = await works.open(name)
  if (!('wrong' in found)) return found
  const rejected = await rejectedIn(host)
  const near = await namesLeft(found.near, works, rejected)
  const others = found.others && (await namesLeft(found.others, works, rejected))
  return { ...found, near, others }
}

/** Those of some names that lead to nothing that was rejected: of what was made here, and of recipes. */
export async function namesLeft(
  names: readonly string[],
  works: Works,
  rejected: Rejected,
): Promise<readonly string[]> {
  if (!rejected.isAny) return names
  const out = await Promise.all(
    names.map(async (name) => {
      const its = await works.open(name)
      const near =
        'work' in its ? madeFrom({ id: its.work.name }, its.work.document, rejected) : { id: name }
      return (await allOut(near, rejected, works)).length > 0
    }),
  )
  return names.filter((_, index) => !out[index])
}

// --- What is kept ----------------------------------------------------------------------------------

/** A rejection, and where it is kept. */
export interface KeptRejection {
  readonly rejection: Rejection
  /** What its record is called. One that was written by hand can have any name. Absent where only the library says it, and for a copy that was found where the folder lay before. */
  readonly name?: string
  /** What that record says. */
  readonly record?: JsonObject
  /** The id that it was kept with, where what it is of has another one by now. */
  readonly was?: string
  /** The whole of it as it is kept, where no more than a part is known to be anywhere. */
  readonly whole?: Rejection
  /** Whether the library knows that it is not where it was kept by any more. */
  readonly hasLeft?: boolean
  /** Whether no more than a copy of it was found, which stands in for it as long as nobody knows where it is. */
  readonly isStoodIn?: boolean
  /** Whether another one that was rejected lies where it was kept by, and it is not known by what is there. */
  readonly isReplaced?: boolean
  /** The same word on the same folder once more, each with its record where it has one. A change that was broken off leaves one, and so does a word on a larger folder of which only this is in sight. */
  readonly also?: readonly KeptRejection[]
}

/** Whether a record says nothing that another one of the same word does not. One is left so where a change was broken off. */
export const isToldBy = ({ rejection, whole }: KeptRejection, its: Rejection): boolean =>
  !whole &&
  (rejection.lay ?? []).every((each) => (its.lay ?? []).some((other) => isSame(each, other)))

/** A rejection with what they allowed of any of some more that say the same. What it says itself of one thing counts. */
function leftInAny(its: Rejection, others: readonly KeptRejection[]): Rejection {
  const all = [...others.map(({ rejection }) => rejection), its]
  const except = all.flatMap((each) => each.except ?? [])
  return except.length > 0 ? { ...its, except: eachOnce(except) } : its
}

/**
 * Each word on what lies in a folder once: the one that is kept by where that
 * lies now, where there is one. What they allowed of any of them is allowed.
 * One of a larger folder says the same of a part of that, and more. And one that
 * lay there before what lies there now is a word on something else.
 */
function eachWordOnce(kept: readonly KeptRejection[]): readonly KeptRejection[] {
  const wordOf = ({ rejection, isReplaced = false }: KeptRejection): string =>
    JSON.stringify([wordOn(rejection), isReplaced])
  const words = new Map<string, readonly KeptRejection[]>()
  for (const each of kept) {
    const word = wordOf(each)
    words.set(word, [...(words.get(word) ?? []), each])
  }
  return kept.flatMap((each) => {
    // What lies in no folder is taken back by each record of it, under whatever id that was kept.
    if (each.rejection.within === undefined) return [each]
    const same = words.get(wordOf(each)) ?? []
    const own = same.filter(({ whole }) => !whole)
    const all = own.length > 0 ? own : same
    // A copy that has no record yet comes before the one that it is a copy of.
    const its = all.find(({ name, rejection }) => name === ofWhat(rejection)) ?? all.at(-1)
    if (each !== its) return []
    if (same.length === 1) return [each]
    const also = same.filter((other) => other !== its)
    return [{ ...each, rejection: leftInAny(each.rejection, also), also }]
  })
}

/**
 * What an instrument is now that had another id: the one that plays the most of
 * its recordings, where that is more than half of them. One with a file of its
 * own has that kind of file and that name still. Any other is another one,
 * whatever it plays.
 */
function nowOf(
  { plays = [], made, name }: WhatIsOut,
  instruments: readonly LibraryInstrument[],
): LibraryInstrument | undefined {
  const asked = new Set(plays)
  const canBe = (each: LibraryInstrument): boolean =>
    each.made === (made ?? 'names') &&
    !isMadeHere(each) &&
    (made === undefined || composed(each.name) === composed(name))
  let [most, best]: [number, LibraryInstrument | undefined] = [asked.size / 2, undefined]
  for (const each of instruments.filter(canBe)) {
    const count = playedBy(each).filter((id) => asked.has(id)).length
    if (count > most) [most, best] = [count, each]
  }
  return best
}

/**
 * What was kept of a library, by what is known of it now. A folder that was
 * named to it can lie elsewhere since. An instrument has another id once a
 * recording comes into its folder, or its file is changed. And a series was kept
 * once by what its sounds were called, which can be the name of files or of none.
 */
async function asItIsNow(
  kept: readonly Rejection[],
  library: ToolLibrary | undefined,
): Promise<readonly Found[]> {
  const units = kept.flatMap((each) => [each, ...(each.except ?? [])])
  if (!library || units.length === 0) {
    return kept.map((rejection) => ({ rejection, copies: [] }))
  }
  const isOlder = ({ what, files }: WhatIsOut): boolean => what === 'series' && !files
  const roots: Roots = units.some((unit) => unit.folder !== undefined || isOlder(unit))
    ? rootsOf(library)
    : new Map()
  const hasFiles =
    units.some(isOlder) && roots.size > 0 ? await filesIn(library, roots) : () => false
  const asked: Asked = {
    ...{ library, roots, isLooked: lookedAtIn(library) },
    lying: lazily(async () => lyingOf(library, await entriesIn(library), roots)),
  }
  const isGone = ({ id, plays }: WhatIsOut): boolean => plays !== undefined && !library.get(id)
  const entries = units.some(isGone) ? await entriesIn(library, 'instrument') : []
  const instruments = entries.flatMap((entry) => (entry.type === 'instrument' ? [entry] : []))
  const renewed = <T extends WhatIsOut>(unit: T): T => ({
    ...unit,
    // The library can know what took its place. One that was taken out and named again it does not.
    id:
      library.get(unit.id)?.id ??
      (isGone(unit) ? nowOf(unit, instruments)?.id : undefined) ??
      unit.id,
    ...(isOlder(unit) && hasFiles(unit) && { files: true }),
  })
  /** One that was made here, by its newest version. What a person changed in its file has left no more than its name. */
  function newest(unit: WhatIsOut): WhatIsOut {
    const own = library?.instruments
    if (!own || unit.what !== 'instrument' || !isOfLibrary(unit)) return unit
    const isLost = unit.plays === undefined && !library.get(unit.id)
    const { name } = own.byId(unit.id) ?? (isLost ? unit : {})
    const its = name === undefined ? undefined : own.named(name)
    return its && 'entry' in its ? { ...unit, id: its.entry.id } : unit
  }
  function byNow(rejection: Rejection): Rejection {
    const except = rejection.except?.map((unit) => newest(renewed(unit)))
    return { ...renewed(rejection), ...(except && { except: eachOnce(except) }) }
  }
  const found = await asTheyAreFound(kept, asked)
  return found.map(({ rejection, copies, whole, hasLeft, isStoodIn, isReplaced }) => ({
    ...{ whole, hasLeft, isStoodIn, isReplaced },
    ...{ rejection: byNow(rejection), copies: copies.map(byNow) },
  }))
}

/** What the library itself says is not to be used again. It knows neither when that was said nor what it was heard in. */
export const labelledIn = (library: ToolLibrary | undefined): readonly Rejection[] =>
  (library?.rejected?.() ?? []).map(({ type: what, id, name, rejected }) => ({
    ...{ what, id, name, why: rejected?.value ?? '', when: '' },
    ...(rejected?.from === 'model' && { by: 'model' }),
  }))

/** A rejection with what the library says of the same thing now. The word of a model takes the place of no word of the person. */
function withLabel(kept: Rejection, label: Rejection | undefined): Rejection {
  if (!label || (label.by === 'model' && kept.by === undefined)) return kept
  const { why, by } = label
  // The library has no more than the beginning of a long one, and that says nothing else.
  return by === kept.by && why === reasonKept(kept.why) ? kept : { ...kept, why, by }
}

/**
 * All rejections there are. One of a sound in the library stands beside that
 * sound as well, and whoever labels it can have given another reason since.
 * `unread` is told of each that cannot be read, or says none any more.
 */
export async function keptRejections(
  { records, library }: Pick<ToolHost, 'records' | 'library'>,
  unread?: (its: Unread) => void,
): Promise<readonly KeptRejection[]> {
  // Nothing is known of a library before it is asked. One that cannot be opened is in nobody's way.
  await library?.refresh().catch(() => undefined)
  const labelled = new Map(labelledIn(library).map((each) => [ofWhat(each), each]))
  const kept = ((await records?.all('rejections', unread)) ?? []).flatMap(({ name, record }) => {
    const rejection = asRejection(record)
    if (rejection) return [{ name, record, rejection }]
    unread?.({ path: records?.where?.('rejections', name) ?? name, why: 'broken' })
    return []
  })
  const now = await asItIsNow(
    kept.map(({ rejection }) => rejection),
    library,
  )
  const known = kept.flatMap(
    ({ name, record, rejection: { id: was, within } }, index): readonly KeptRejection[] => {
      const { rejection, copies, whole, hasLeft, isStoodIn, isReplaced } = now[index]
      const its = {
        ...{ name, record, whole, hasLeft, isStoodIn, isReplaced },
        ...(was !== rejection.id && within === undefined && { was }),
        rejection: withLabel(rejection, labelled.get(ofWhat(rejection))),
      }
      // A copy gets a record of its own before this one no longer tells of the place that it is at.
      return [...copies.map((copy) => ({ rejection: copy })), its]
    },
  )
  for (const { rejection } of known) labelled.delete(ofWhat(rejection))
  return [...eachWordOnce(known), ...[...labelled.values()].map((rejection) => ({ rejection }))]
}

export const keepRejection = (records: Records, name: string, its: Rejection): Promise<void> =>
  records.keep('rejections', name, its as unknown as JsonObject)

/**
 * Those of the rejections which cannot be read that count for nothing here, and
 * of which nothing else is said. A sound that the library itself says is
 * rejected stays out, whatever lies beside it. `said` are told of by themselves.
 */
export function uncounted(
  missed: readonly Unread[],
  { records, library }: Pick<ToolHost, 'records' | 'library'>,
  said: readonly Unit[] = [],
): readonly Unread[] {
  if (missed.length === 0) return missed
  const others = new Set(
    [...labelledIn(library), ...said].map((each) => records?.where?.('rejections', ofWhat(each))),
  )
  return missed.filter(({ path }) => !others.has(path))
}

/** All rejections that can be read, with the line on what cannot. What the library itself says is among them in any case. */
export const rejectionsRead = (
  host: Pick<ToolHost, 'records' | 'library'>,
  said?: readonly Unit[],
): Promise<AsRead<readonly KeptRejection[]>> =>
  asRead<readonly KeptRejection[]>(
    'rejections',
    async (unread) => {
      const missed: Unread[] = []
      const kept = await keptRejections(host, (each) => missed.push(each))
      for (const each of uncounted(missed, host, said)) unread(each)
      return kept
    },
    () => labelledIn(host.library).map((rejection) => ({ rejection })),
  )

/**
 * Answers for all that was rejected so far. It is read once for each question
 * that is asked of all sounds. What cannot be read is in the way of nobody who
 * makes, plays or looks for something, and `unread` says that it does not count,
 * but for what whoever asks says by itself.
 */
export async function rejectedIn(
  host: Pick<ToolHost, 'records' | 'library'>,
  said?: readonly Unit[],
): Promise<Rejected> {
  const { its, unread } = await rejectionsRead(host, said)
  const all = its.map(({ rejection }) => rejection)
  return { ...rejectedBy(all, host.library), unread }
}
