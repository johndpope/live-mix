// What the makers of some sounds ask to be said wherever those are heard. It is
// kept in a file beside them, so that it is still there when the folder was
// moved, or came from another computer. Whoever names a folder may have several
// such libraries in it, each in a folder of its own. So a file speaks for all
// that lies beside and under it, and the nearest one counts.

import { textOf } from '../../library/decode/facts'
import { type SoundLibrary } from '../../library/library'
import { directoryOf } from '../../library/sets'
import { type SoundPlace } from '../../library/types'
import { cleaned } from '../../library/words'
import { type FileStamp } from './read-file'
import { type OpenFolder } from './scan-instruments'
import { type Tally } from './scan-report'
import { type Credit, isOfOlder, type KeptFolder, READERS } from './store'

/** What such a file is called. */
export const NAME = 'credit.txt'
/** How the line begins that a fetched library has in it. */
export const ASKS = 'Wherever it is heard, say: '
/** The words of a licence with a name and an address in them are a tenth of this. */
const LONGEST = 500

/**
 * Refuses words that are longer than what is repeated of them. The end would be
 * cut off, and the licence stands there as often as not.
 */
export function checkCredit(credit = ''): void {
  const { length } = cleaned(credit, Infinity)
  if (length <= LONGEST) return
  throw new Error(
    `What its makers want said is ${length} letters long, and ${LONGEST} is the most that is repeated. Give the words that they ask for, and not all of a licence.`,
  )
}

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
 * The last line of such a file that asks for something. Its makers may have put
 * in a file of that name themselves, with ours after it, and theirs can be
 * written another way. So a line is found by how it begins, which has the same
 * bytes in all of them but UTF-16, and is then read by itself.
 */
function askedIn(content: string | Uint8Array): string | undefined {
  const lastIn = (text: string) =>
    text
      .split(/\r?\n/)
      .filter((each) => each.startsWith(ASKS))
      .at(-1)
  if (typeof content === 'string') return lastIn(content)
  const line = lastIn(Buffer.from(content).toString('latin1'))
  return line === undefined ? lastIn(textOf(content)) : textOf(Buffer.from(line, 'latin1'))
}

/**
 * Reads the files of a folder that say whom to name. One that has not changed
 * since `before` is not opened, but where an older version read it: that one can
 * have lost letters of it. What one said counts until it says something else: a
 * licence does not end when its file is thrown away, or is only in a cloud.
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
    if (known?.size === size && known.changedMs === changedMs && !isOfOlder(known)) continue
    const read = await reader.instrument(root, path, 'bytes', { signal })
    if ('passed' in read) {
      tally.add(read.passed, path, read.said === undefined ? {} : { said: read.said })
      continue
    }
    const say = cleaned(askedIn(read.made)?.slice(ASKS.length) ?? '', LONGEST) || null
    credits.set(path, { ...read.file, path, say, readers: READERS })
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
