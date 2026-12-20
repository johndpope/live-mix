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
import { madeFrom } from './made-here'
import { asItIsFound } from './moved'
import { type Records, type Unread } from './records'
import { isMadeHere, isOfLibrary, type Rejected, rejectedBy } from './rejected'
import { allOut } from './rejected-parts'
import {
  asRejection,
  eachOnce,
  ofWhat,
  type Rejection,
  type Unit,
  type WhatIsOut,
} from './rejection'
import { type Roots, rootsOf } from './roots'
import { filesIn } from './series'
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
  /** What its record is called. One that was written by hand can have any name. Absent where only the library says it. */
  readonly name?: string
  /** The id that it was kept with, where what it is of has another one by now. */
  readonly was?: string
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
): Promise<readonly Rejection[]> {
  const units = kept.flatMap((each) => [each, ...(each.except ?? [])])
  if (!library || units.length === 0) return kept
  const isOlder = ({ what, files }: WhatIsOut): boolean => what === 'series' && !files
  const roots: Roots = units.some((unit) => unit.folder !== undefined || isOlder(unit))
    ? rootsOf(library)
    : new Map()
  const hasFiles =
    units.some(isOlder) && roots.size > 0 ? await filesIn(library, roots) : () => false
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
  return Promise.all(
    kept.map(async (each) => {
      const found = await asItIsFound(each, library, roots)
      const except = found.except?.map((unit) => newest(renewed(unit)))
      return { ...renewed(found), ...(except && { except: eachOnce(except) }) }
    }),
  )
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
    if (rejection) return [{ name, rejection }]
    unread?.({ path: records?.where?.('rejections', name) ?? name, why: 'broken' })
    return []
  })
  const now = await asItIsNow(
    kept.map(({ rejection }) => rejection),
    library,
  )
  const known = kept.map(({ name, rejection: { id: was } }, index) => ({
    name,
    ...(was !== now[index].id && { was }),
    rejection: withLabel(now[index], labelled.get(ofWhat(now[index]))),
  }))
  for (const { rejection } of known) labelled.delete(ofWhat(rejection))
  return [...known, ...[...labelled.values()].map((rejection) => ({ rejection }))]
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
