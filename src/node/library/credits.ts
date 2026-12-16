// What the makers of some sounds ask to be said wherever those are heard. It is
// kept in a file beside them, so that it is still there when the folder was
// moved, or came from another computer. Whoever names a folder may have several
// such libraries in it, each in a folder of its own. So a file speaks for all
// that lies beside and under it, and the nearest one counts.

import { type SoundLibrary } from '../../library/library'
import { directoryOf } from '../../library/sets'
import { type SoundPlace } from '../../library/types'
import { cleaned } from '../../library/words'
import { type FileStamp } from './read-file'
import { type OpenFolder } from './scan-instruments'
import { type Tally } from './scan-report'
import { type Credit, type KeptFolder } from './store'

/** What such a file is called. */
export const NAME = 'credit.txt'
/** How the line begins that a fetched library has in it. */
export const ASKS = 'Wherever it is heard, say: '
/** The words of a licence with a name and an address in them are a tenth of this. */
const LONGEST = 500

/** What such a file says of something that was fetched: a line for where it is from, and one for what its makers ask. */
export const toBeSaid = ({
  name,
  page,
  credit,
}: {
  readonly name: string
  readonly page?: string
  readonly credit?: string
}): string =>
  [
    ...(page === undefined ? [] : [`${name} is from ${page}`]),
    ...(credit === undefined ? [] : [`${ASKS}${credit}`]),
  ]
    .map((line) => `${line.replace(/\s+/g, ' ').trim()}\n`)
    .join('')

/** Whether a file is one that says whom to name. */
export const isCredit = (path: string): boolean => path === NAME || path.endsWith(`/${NAME}`)

/**
 * Reads the files of a folder that say whom to name. One that has not changed
 * since `before` is not opened. What one said counts until it says something
 * else: a licence does not end when its file is thrown away, or is only in a cloud.
 */
export async function readCredits(
  { reader, root, signal }: Pick<OpenFolder, 'reader' | 'root' | 'signal'>,
  files: ReadonlyMap<string, FileStamp>,
  before: readonly Credit[],
  tally: Tally,
): Promise<Credit[]> {
  const credits = new Map(before.map((each) => [each.path, each]))
  for (const { path, size, changedMs } of files.values()) {
    if (!isCredit(path)) continue
    const known = credits.get(path)
    if (known?.size === size && known.changedMs === changedMs) continue
    const read = await reader.text(root, path, { signal })
    if ('passed' in read) {
      tally.add(read.passed, path, read.said === undefined ? {} : { said: read.said })
      continue
    }
    // The makers may have put in a file of that name themselves, with ours after it.
    const line = read.made
      .split(/\r?\n/)
      .filter((each) => each.startsWith(ASKS))
      .at(-1)
    const say = cleaned(line?.slice(ASKS.length) ?? '', LONGEST) || null
    credits.set(path, { ...read.file, path, say })
  }
  return [...credits.values()]
}

/** What an entry asks to be said where it is used, or undefined when it asks for nothing. */
export function creditOf(
  library: SoundLibrary,
  folders: readonly KeptFolder[],
  id: string,
): string | undefined {
  const entry = library.get(id)
  if (!entry) return undefined
  // Whoever has a copy in another folder still has it from its makers.
  const asked = (places: readonly SoundPlace[] = []): string[] =>
    places.flatMap((place) => askedAt(place, folders) ?? []).slice(0, 1)
  if (entry.type === 'sound') return asked(entry.places).at(0)
  // An instrument can be made of the sounds of several makers.
  const recordings = entry.zones.map(({ sound }) => library.get(sound)?.places)
  const words = new Set([entry.places, ...recordings].flatMap((places) => asked(places)))
  return words.size > 0 ? [...words].join('; ') : undefined
}

/** What the nearest file above a place asks for. */
function askedAt({ folder, path }: SoundPlace, folders: readonly KeptFolder[]): string | null {
  const credits = folders.find(({ id }) => id === folder)?.credits ?? []
  let here = path
  while (here !== '' && credits.length > 0) {
    here = directoryOf(here)
    const its = here === '' ? NAME : `${here}/${NAME}`
    const found = credits.find((each) => each.path === its)
    if (found) return found.say
  }
  return null
}
