// What a version before this one has read of a folder. Its ear heard some sounds
// as another thing, and made another instrument of some files. Nothing is read
// again by itself, since that can take minutes. So a person is told of it, with
// how long it takes, and says when.

import { HEARING_VERSION } from '../../library/hear/index'
import { type SoundLibrary } from '../../library/library'
import { type SoundPlace } from '../../library/types'
import { type InstrumentFile, isOfOlder } from './store'

/** What the next look through a folder reads again though it has not changed. */
export interface OlderHearing {
  readonly files: number
  /** About how long that takes on this computer, in seconds. */
  readonly seconds: number
}

/** What it costs one thread to hear a file, in seconds, and each second that the file lasts. Measured on files of half a second to 200 s. */
const [FILE_SEC, EACH_SEC] = [0.03, 0.003]

/** Whether an older version has read any of it at all. That is one look over all sounds, and `olderIn` takes one for each folder. */
export const isAnyOlder = (
  library: SoundLibrary,
  folders: readonly { readonly instrumentFiles: ReadonlyMap<string, InstrumentFile> }[],
): boolean =>
  library.sounds().some(({ heard }) => heard.version < HEARING_VERSION) ||
  folders.some(({ instrumentFiles }) => [...instrumentFiles.values()].some(isOfOlder))

/** How much of a folder an older version has read, for as many threads as read it. Undefined where it was this one. */
export function olderIn(
  library: SoundLibrary,
  { id, instrumentFiles }: { id: string; instrumentFiles: ReadonlyMap<string, InstrumentFile> },
  threads: number,
): OlderHearing | undefined {
  const isHere = ({ folder, stretch, away }: SoundPlace): boolean =>
    folder === id && !stretch && !away
  let [files, seconds] = [0, 0]
  for (const { heard, places } of library.sounds()) {
    if (heard.version >= HEARING_VERSION) continue
    const count = places.filter(isHere).length
    files += count
    seconds += count * (FILE_SEC + EACH_SEC * heard.seconds)
  }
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
