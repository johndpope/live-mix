// What is in a folder: what the disk says when its files are listed, and what an
// index had there the last time.

import { stat } from 'node:fs/promises'

import { type LibraryIndex } from '../../library/entry'
import { type SoundPlace } from '../../library/types'
import { walk } from './inside'
import { type FileStamp } from './read-file'
import { type Tally } from './scan-report'

/** What is said where the folder has a name, and behind it no file or folder that can be looked at. */
const NOTHING_HERE =
  'Nothing can be read here. It may be a link that leads to nothing, or closed to this program.'
/** The same where the name is why: what was read of it is not what the disk has, and leads nowhere. */
const NO_NAME =
  'Its name is not in UTF-8, as older programs leave one, so it cannot be opened here. Give it another name.'
/** What stands in a name where a letter could not be read. */
const NO_LETTER = '\ufffd'

/** Lists the files of a folder by their paths, and counts what is passed over. */
export async function list(
  root: string,
  tally: Tally,
  signal: AbortSignal,
  onFound: (files: number) => void,
): Promise<Map<string, FileStamp>> {
  const files = new Map<string, FileStamp>()
  for await (const found of walk(root, { signal })) {
    if ('passed' in found) {
      const { passed, path } = found
      const said = path.includes(NO_LETTER) ? NO_NAME : NOTHING_HERE
      tally.add(passed, path, passed === 'unreadable' ? { said } : {})
      continue
    }
    const { path, size, changedMs } = found
    files.set(path, { path, size, changedMs })
    onFound(files.size)
  }
  return files
}

/** Whether a folder is there. */
export const isFolder = (path: string): Promise<boolean> =>
  stat(path).then(
    (found) => found.isDirectory(),
    () => false,
  )

/**
 * The files of a folder that were there when an index was kept, by their paths.
 * Parts of a file can be sounds as well, and one of those can be of a file that
 * was written over since. So what is known of a whole file comes after them, and
 * counts.
 */
export function filesOf(
  { sounds, instruments, unreadable }: LibraryIndex,
  folder: string,
): ReadonlyMap<string, SoundPlace> {
  const places = [
    ...[...sounds, ...instruments].flatMap(({ places }) => places),
    ...unreadable.map(({ place }) => place),
  ].filter((place) => place.folder === folder && !place.away)
  const parts = places.filter(({ stretch }) => stretch)
  const whole = places.filter(({ stretch }) => !stretch)
  return new Map([...parts, ...whole].map((place) => [place.path, place]))
}
