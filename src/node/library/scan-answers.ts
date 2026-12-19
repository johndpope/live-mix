// What a search can answer while files still wait to be read. Those are known by
// name only, so the ones whose names come nearest are read first. And what is in
// an answer has to be there under the same id when the scan is done, so an
// instrument that can still change is left out until then.

import { type SoundLibrary } from '../../library/library'
import { readName, type Named } from '../../library/names'
import { searchLibrary, type SearchResult, type SoundQuery } from '../../library/search'
import { directoryOf } from '../../library/sets'
import {
  type Fact,
  type HeardSound,
  type LibraryInstrument,
  type LibrarySound,
  type SoundFamily,
  type SoundPlace,
} from '../../library/types'
import { type Waiting } from './store'

/** How many of the files that wait are read before a search answers. */
const NEAREST = 20

/**
 * The paths of the files that come nearest to what is looked for by their names.
 * `like` is the family of the sound that others are to be like.
 */
export function nearest(
  sounds: readonly LibrarySound[],
  query: SoundQuery,
  like: SoundFamily | undefined,
): string[] {
  const { hits } = searchLibrary(
    { sounds: () => sounds, instruments: () => [], get: () => undefined },
    {
      ...query,
      // They have only the path in their own folder to go by.
      within: query.within && { ...query.within, folder: undefined },
      family: query.family ?? like,
      limit: NEAREST,
      // Nobody has heard them yet.
      like: undefined,
      seconds: undefined,
      brightness: undefined,
    },
  )
  return hits.flatMap(({ entry, score }) => (score > 0 ? [entry.id] : []))
}

const NOTHING_HEARD: HeardSound = {
  version: 0,
  seconds: 0,
  channels: 0,
  sampleRate: 0,
  silent: false,
  lufs: null,
  loudestDb: null,
  peakDb: null,
  brightnessHz: null,
  shares: [0, 0, 0, 0],
  tonal: 0,
  attackSec: 0,
  tailSec: 0,
  onsetsSec: [],
  pitch: null,
  key: null,
  tempo: null,
  loop: { value: false, sure: 0 },
  family: { value: 'unknown', sure: 0 },
}

const said = <T>({ value, sure }: Named<T>): Fact<T> => ({ value, from: 'name', sure })

/** A file that nobody has read yet, as a search can grade it. Its path stands for its id. */
export function byName(path: string): LibrarySound {
  const { name, family, loop, note, key, tempo, tags } = readName(path)
  const midi = note?.value.midi ?? null
  return {
    type: 'sound',
    id: path,
    name,
    family: said(family ?? NOTHING_HEARD.family),
    loop: said(loop ?? NOTHING_HEARD.loop),
    note: note && midi !== null ? said({ value: midi, sure: note.sure }) : null,
    key: key && said(key),
    tempo: tempo && said(tempo),
    beats: null,
    heard: NOTHING_HEARD,
    format: '',
    bits: null,
    tags,
    doubts: [],
    places: [{ folder: '', path, size: 0, changedMs: 0 }],
  }
}

/**
 * The instruments that will be the same when all that waits has been read. One
 * that names make can grow with each file of its directory, and it is gone when
 * a file of an instrument says better how its sounds fit together.
 */
function finalInstruments(
  library: SoundLibrary,
  waiting: readonly Waiting[],
): readonly LibraryInstrument[] {
  const all = library.instruments()
  const those = (pick: (each: Waiting) => readonly string[]) =>
    new Set(waiting.flatMap((each) => pick(each).map((path) => `${each.folder}\n${path}`)))
  const files = those(({ instruments }) => instruments)
  const directories = those(({ directories }) => directories)
  const folders = new Set(
    waiting.filter(({ instruments }) => instruments.length > 0).map(({ folder }) => folder),
  )
  const isOpen = ({ folder, path }: SoundPlace) =>
    folders.has(folder) || directories.has(`${folder}\n${directoryOf(path)}`)
  return all.filter(({ made, places, zones }) =>
    made === 'names'
      ? !zones.some(({ sound }) => library.get(sound)?.places.some(isOpen))
      : !places.some(({ folder, path }) => files.has(`${folder}\n${path}`)),
  )
}

/** Searches among what will be the same when all that waits has been read. */
export function searchFinal(
  library: SoundLibrary,
  waiting: readonly Waiting[],
  query: SoundQuery,
): SearchResult {
  // What a search reads of a library once is kept with that, and is read again for another one.
  if (waiting.length === 0) return searchLibrary(library, query)
  return searchLibrary(
    {
      sounds: () => library.sounds(),
      instruments: () => finalInstruments(library, waiting),
      get: (id) => library.get(id),
    },
    query,
  )
}
