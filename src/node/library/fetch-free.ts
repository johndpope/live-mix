// A free library, fetched when a person asks for it by its name: one archive,
// from the address that the list has for it and from no other.
//
// That can take minutes, and a computer may be shut in the middle. So all of it
// is put together in a hidden folder, which gives its files the library's name
// once everything is there and not before. Whatever has that name is whole. What
// a try that was broken off has left has a name of its own, and the next try
// clears it.

import { randomUUID } from 'node:crypto'
import { access, appendFile, mkdir, open, readdir, rename, rm } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'

import { download, type Request } from './download'
import { type FreeLibrary } from './free-libraries'
import { walk } from './inside'
import { unpack } from './unpack/index'

/** How far a fetch is, in bytes of the archive. */
export interface FetchProgress {
  readonly doing: 'fetching' | 'unpacking'
  readonly done: number
  /** While it is fetched, what the list says: about right, or 0 where it says nothing. */
  readonly total: number
}

/** Where a library goes, and what goes on beside the fetching. */
export interface FetchOptions {
  /** The folder that the library gets a folder in. It is made when it is not there. */
  readonly into: string
  /** In place of `request` of `node:https`. The checks of where a link leads run before it. */
  readonly request?: Request
  /** Told with every piece that comes, which is thousands of times for a large library. */
  readonly onProgress?: (progress: FetchProgress) => void
  readonly signal?: AbortSignal
}

/** A free library that is on this computer. */
export interface Fetched {
  readonly folder: string
  /** How many files are in it but hidden ones, and how large they are together. */
  readonly files: number
  readonly bytes: number
  /** What was left out of the archive, each with its reason. Empty for one that was there already. */
  readonly left: readonly string[]
}

/** The most that is fetched where the list does not say how large a library is. */
const MOST_UNSAID = 4 * 2 ** 30

/** Far more than any library needs, since recorded sound gets little smaller in an archive. */
const mostUnpacked = (archive: number) => Math.max(2 ** 30, 10 * archive)
const MOST_FILES = 100_000

/** What this process is fetching. A second try for one of them would take the folder of the first. */
const going = new Set<string>()

const isThere = (path: string) =>
  access(path).then(
    () => true,
    () => false,
  )

/**
 * What has to be known of a library by whoever uses it, for a file beside its
 * sounds. Its makers may have put in one of that name themselves, and not ended
 * its last line.
 */
function creditOf({ title, page, licence, licencePage, credit }: FreeLibrary): string {
  return [
    '',
    `${title} is from ${page}`,
    `Its licence is ${licence}: ${licencePage}`,
    credit === null ? 'It asks for no credit.' : `Wherever it is heard, say: ${credit}`,
    '',
  ].join('\n')
}

/** Counts what is in a folder. */
async function countIn(folder: string): Promise<Pick<Fetched, 'files' | 'bytes'>> {
  let files = 0
  let bytes = 0
  for await (const file of walk(folder)) {
    if ('passed' in file) continue
    files += 1
    bytes += file.size
  }
  return { files, bytes }
}

/** Makes the folder of a library, all of it or nothing, and answers what its archive had that was left out. */
async function make(
  library: FreeLibrary,
  folder: string,
  { request, onProgress, signal }: FetchOptions,
): Promise<readonly string[]> {
  const into = dirname(folder)
  const part = join(into, `.${library.id}.${randomUUID()}.part`)
  await mkdir(into, { recursive: true })
  try {
    for (const name of await readdir(into)) {
      if (!name.startsWith(`.${library.id}.`) || !name.endsWith('.part')) continue
      // Another process may still be at this one. Taken as a whole it ends there,
      // where without some of its files it would go on, and name what it has.
      await rename(join(into, name), part)
      await rm(part, { recursive: true })
    }
    await mkdir(part)
    const archive = join(part, 'archive')
    const files = join(part, 'files')
    const to = await open(archive, 'wx')
    const { bytes } = await download(library.address, to, {
      maxBytes: library.bytes > 0 ? 2 * library.bytes : MOST_UNSAID,
      request,
      signal,
      onBytes: (done) => onProgress?.({ doing: 'fetching', done, total: library.bytes }),
    }).finally(() => to.close())
    const { left } = await unpack(archive, files, {
      mostBytes: mostUnpacked(bytes),
      mostFiles: MOST_FILES,
      dropTop: true,
      signal,
      onProgress: (done) =>
        onProgress?.({ doing: 'unpacking', done: Math.round(done * bytes), total: bytes }),
    })
    await appendFile(join(files, 'credit.txt'), creditOf(library))
    await rename(files, folder)
    return left
  } finally {
    await rm(part, { recursive: true, force: true })
  }
}

/**
 * Fetches a free library into a folder of its own, named by its id, with a
 * `credit.txt` beside its files. One that is there already is answered as it is,
 * and nothing is asked of the network.
 */
export async function fetchFree(library: FreeLibrary, options: FetchOptions): Promise<Fetched> {
  const { id, title, address, page } = library
  const folder = resolve(options.into, id)
  if (going.has(folder)) {
    throw new Error(`"${title}" is being fetched already. Once that is done it is in ${folder}.`)
  }
  going.add(folder)
  try {
    const there = await isThere(folder)
    if (there && !(await isThere(join(folder, 'credit.txt')))) {
      throw new Error(`Something else is at ${folder}. Move it away, or name another folder.`)
    }
    const left = there ? [] : await make(library, folder, options)
    return { folder, ...(await countIn(folder)), left }
  } catch (error) {
    options.signal?.throwIfAborted()
    // What the system says ends without a full stop.
    const why = (error instanceof Error ? error.message : String(error)).replace(/\.?$/, '.')
    throw new Error(
      `"${title}" could not be fetched from ${address}. ${why} Its makers publish it at ${page}.`,
    )
  } finally {
    going.delete(folder)
  }
}
