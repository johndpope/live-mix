// What is kept beside the library of a sound that a label turns down, or says
// can be used again. The label goes by the id of the sound. An instrument has
// another id once a recording comes into its folder or its file is changed, and
// is known again by what it plays. So a no to one is kept with that as well, the
// way a verdict keeps it, unless it was made here: that goes by its name. And
// whoever takes a no back takes it away under every id that it was kept by.

import { type JsonObject } from '../../core/json'
import { type Correction, type LibraryEntry } from '../../library/types'
import { type ToolHost } from './host'
import { type ToolLibrary } from './library'
import { thingOf } from './named-units'
import { inTurn } from './records'
import {
  allowedAs,
  eachOnce,
  isMadeHere,
  isSame,
  type KeptRejection,
  keptRejections,
  ofWhat,
  playedBy,
  recordingsOf,
  rejectedBy,
} from './rejected'
import { leftIn } from './rejected-parts'
import { type Rejection, type WhatIsOut } from './rejections'

/** What a label says of whether a sound can be used: why it cannot, or null where it can. */
export interface SaidOfUse extends Pick<Correction, 'by'> {
  readonly rejected: string | null
}

/** What is kept against an entry, by whatever id and under whatever name that was. */
async function keptAgainst(
  { type, id }: LibraryEntry,
  host: ToolHost,
): Promise<readonly KeptRejection[]> {
  const kept = await keptRejections(host)
  return kept.filter(({ rejection }) => isSame(rejection, { what: type, id }))
}

/**
 * The entry as it is once the library has heard what is kept against it. That
 * can be kept beside a library that could not be told, that was made anew since,
 * or that has another id for it by now. Whose word stands is read off the entry.
 */
export async function withKeptNo(
  entry: LibraryEntry,
  library: ToolLibrary,
  host: ToolHost,
): Promise<LibraryEntry> {
  if (entry.rejected?.from === 'person') return entry
  const kept = (await keptAgainst(entry, host)).map(({ rejection }) => rejection)
  // What a model says of it by now stands in the place of what one said before.
  const no = kept.find(({ by }) => by === undefined) ?? (entry.rejected ? undefined : kept.at(0))
  if (!no) return entry
  const { why, by = 'person' } = no
  return (await library.correct(entry.id, { by, rejected: why })) ?? entry
}

/** What of an entry is offered since the person asked for it by itself, with all that it plays. */
export interface AskedFor {
  /** Whether that is the entry, or an instrument that plays it. */
  readonly isIt: boolean
  /** That instrument. */
  readonly playedIn?: WhatIsOut
  /** What goes with the entry where it is turned down: its recordings, and other instruments that play them. */
  readonly parts: readonly WhatIsOut[]
}

export const NOTHING_ASKED: AskedFor = { isIt: false, parts: [] }

export async function askedFor(entry: LibraryEntry, host: ToolHost): Promise<AskedFor> {
  const { library } = host
  const all = (await keptRejections(host)).map(({ rejection }) => rejection)
  const rejected = rejectedBy(all, library)
  const left = all.flatMap((each) => leftIn(each, rejected))
  // What had been turned down by itself is left out of nothing now. Only the library has that they allowed it.
  const allowed = library?.allowed?.() ?? []
  const except = allowed.map(({ type: what, id, name }) => ({ what, id, name }))
  const asked = eachOnce([...leftIn({ except }, rejected), ...left])

  const its = allowedAs({ what: entry.type, id: entry.id }, library)
  const isEntry = (unit: WhatIsOut): boolean => isSame(allowedAs(unit, library), its)
  const others = asked.filter((unit) => !isEntry(unit))
  const soundsOf = (unit: WhatIsOut): readonly string[] =>
    unit.what === 'instrument' ? recordingsOf(unit, library) : [unit.id]
  const isIt = left.some(isEntry)
  const playedIn = isIt ? undefined : others.find((unit) => soundsOf(unit).includes(entry.id))
  const plays = entry.type === 'instrument' && !isMadeHere(entry) ? playedBy(entry) : []
  return {
    isIt: isIt || playedIn !== undefined,
    ...(playedIn && { playedIn }),
    parts: others.filter((unit) => soundsOf(unit).some((id) => plays.includes(id))),
  }
}

/** The record of a no to an instrument. What of it was allowed before is offered still. */
function recordOf(
  entry: LibraryEntry,
  { rejected: why = '', by }: Correction,
  except: readonly WhatIsOut[],
): Rejection {
  return {
    ...thingOf({ id: entry.id, name: entry.name, entry }).alone,
    ...{ why: why ?? '', when: new Date().toISOString() },
    ...(by === 'model' && { by }),
    ...(except.length > 0 && { except }),
  }
}

/**
 * Keeps what a label says against an entry beside the library as well, where
 * the library cannot hold it: its id is not the same for ever, or the person
 * asked for some of what goes with it. And it takes away what the label takes
 * back. It rejects where that cannot be done. The label itself is written by then.
 */
export async function keepLabelled(
  entry: LibraryEntry,
  { by, rejected }: SaidOfUse,
  asked: readonly WhatIsOut[],
  host: ToolHost,
): Promise<void> {
  const { records, library } = host
  const isByPlays = entry.type === 'instrument' && !isMadeHere(entry)
  if (!records || (rejected !== null && !isByPlays && asked.length === 0)) return
  await inTurn(records, async () => {
    const before = await keptAgainst(entry, host)
    const own = ofWhat({ what: entry.type, id: entry.id })
    if (rejected !== null) {
      const except = eachOnce([...(before.at(-1)?.rejection.except ?? []), ...asked])
      const record = recordOf(entry, { by, rejected }, except)
      await records.keep('rejections', own, record as unknown as JsonObject)
    }
    const others = before.flatMap(({ name }) => (name === undefined || name === own ? [] : [name]))
    // One that nobody can read is under the name that it has now.
    for (const name of [...others, ...(rejected === null ? [own] : [])]) {
      await records.drop('rejections', name)
    }
    for (const { was } of before) {
      if (was !== undefined) await library?.correct(was, { by, rejected: null })
    }
  })
}
