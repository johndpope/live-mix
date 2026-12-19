// What a version before this one has read of a folder. Its ear heard some sounds
// as another thing, and made another instrument of some files. Nothing is read
// again by itself, since that can take minutes. So a person is told of it, with
// how long it takes, and says when.

import { HEARING_VERSION } from '../../library/hear/index'
import { type SoundLibrary } from '../../library/library'
import { type LibrarySound, type SoundPlace } from '../../library/types'
import { type InstrumentFile, isOfOlder } from './store'

/** What the next look through a folder reads again though it has not changed. */
export interface OlderHearing {
  readonly files: number
  /** About how long that takes on this computer, in seconds. */
  readonly seconds: number
}

/** What it costs one thread to hear a file, in seconds, and each second that the file lasts. Measured on files of half a second to 200 s. */
const [FILE_SEC, EACH_SEC] = [0.03, 0.003]

/** So many files, and how long it takes one thread to hear them, in seconds. */
interface Cost {
  readonly files: number
  readonly seconds: number
}
const NOTHING: Cost = { files: 0, seconds: 0 }

/** What an older version has heard, by its folder, for the list of sounds that it was looked for in. That is the same one until something changes. */
const heardBefore = new WeakMap<readonly LibrarySound[], ReadonlyMap<string, Cost>>()

/** The files of each folder whose sound an older version has heard. */
function olderSounds(all: readonly LibrarySound[]): ReadonlyMap<string, Cost> {
  const known = heardBefore.get(all)
  if (known) return known
  const found = new Map<string, Cost>()
  for (const { heard, places } of all) {
    if (heard.version >= HEARING_VERSION) continue
    const counts = new Map<string, number>()
    for (const { folder, stretch, away } of places) {
      if (!stretch && !away) counts.set(folder, (counts.get(folder) ?? 0) + 1)
    }
    for (const [folder, count] of counts) {
      const { files, seconds } = found.get(folder) ?? NOTHING
      const more = count * (FILE_SEC + EACH_SEC * heard.seconds)
      found.set(folder, { files: files + count, seconds: seconds + more })
    }
  }
  heardBefore.set(all, found)
  return found
}

/** How much of a folder an older version has read, for as many threads as read it. Undefined where it was this one. */
export function olderIn(
  library: SoundLibrary,
  { id, instrumentFiles }: { id: string; instrumentFiles: ReadonlyMap<string, InstrumentFile> },
  threads: number,
): OlderHearing | undefined {
  const isHere = ({ folder, stretch, away }: SoundPlace): boolean =>
    folder === id && !stretch && !away
  let { files, seconds } = olderSounds(library.sounds()).get(id) ?? NOTHING
  for (const { places } of library.instruments()) {
    const its = places.filter((place) => {
      const file = instrumentFiles.get(place.path)
      return isHere(place) && file !== undefined && isOfOlder(file)
    })
    files += its.length
    seconds += its.length * FILE_SEC
  }
  return files > 0 ? { files, seconds: seconds / threads } : undefined
}
