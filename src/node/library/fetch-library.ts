// A library that somebody publishes as one archive, fetched from a link and kept
// in a folder of its own. This package has no sounds in it and recommends none:
// which library is worth having is for whoever asks for one.
//
// That can take minutes, and a computer may be shut in the middle. So all of it
// is put together in a hidden folder, which gives its files the library's name
// once everything is there and not before. Whatever has that name is whole. What
// a try that was broken off has left has a name of its own, and the next try
// clears it.

import { randomUUID } from 'node:crypto'
import { access, appendFile, mkdir, open, readdir, rename, rm } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'

import { ASKS, NAME as CREDIT } from './credits'
import { download, type Request } from './download'
import { walk } from './inside'
import { safeName } from './safe-name'
import { unpack } from './unpack/index'

/** A library in one archive, as whoever asks for it read of it on its makers' page. */
export interface PublishedLibrary {
  /** What its folder is called. Signs that a folder's name cannot have are left out. */
  readonly name: string
  /** A link to the archive. It is kept nowhere, and no message repeats it. */
  readonly address: string
  /** Where its makers publish it. */
  readonly page?: string
  /** What its makers want said wherever it is heard. */
  readonly credit?: string
}

/** How far a fetch is, in bytes of the archive. */
export interface FetchProgress {
  readonly doing: 'fetching' | 'unpacking'
  readonly done: number
  /** While it is fetched, what the server says: 0 where it says nothing. */
  readonly total: number
}

/** Where a library goes, and what goes on beside the fetching. */
export interface FetchOptions {
  /** The folder that the library gets a folder in. It is made when it is not there. */
  readonly into: string
  /** The largest archive that is taken, 4 GB when nothing is said. */
  readonly maxBytes?: number
  /** In place of `request` of `node:https`. The checks of where a link leads run before it. */
  readonly request?: Request
  /** Told with every piece that comes, which is thousands of times for a large library. */
  readonly onProgress?: (progress: FetchProgress) => void
  readonly signal?: AbortSignal
}

/** A library that was fetched. */
export interface Fetched {
  readonly folder: string
  /** How many files are in it but hidden ones, and how large they are together. */
  readonly files: number
  readonly bytes: number
  /** What was left out of the archive, each with its reason. */
  readonly left: readonly string[]
}

/** Far more than any library needs, since recorded sound gets little smaller in an archive. */
const mostUnpacked = (archive: number) => Math.max(2 ** 30, 10 * archive)
const MOST_FILES = 100_000

const ENDING = /(\.(zip|7z|tar|tgz|txz|gz|xz))+$/i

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
function creditOf({ name, page, credit }: PublishedLibrary): string {
  const line = (begin: string, text?: string) =>
    text === undefined ? '' : `\n${begin}${text.replace(/\s+/g, ' ').trim()}`
  return `${line(`${name} is from `, page)}${line(ASKS, credit)}\n`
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

/** Whether a hidden folder is one that a try for this library has left, and not for another that begins alike. */
const isLeft = (name: string, folder: string) =>
  name.startsWith(`.${folder}.`) && /^[\da-f-]{36}\.part$/.test(name.slice(folder.length + 2))

/** Makes the folder of a library, all of it or nothing, and answers what its archive had that was left out. */
async function make(
  library: PublishedLibrary,
  folder: string,
  { maxBytes = 4 * 2 ** 30, request, onProgress, signal }: FetchOptions,
): Promise<readonly string[]> {
  const into = dirname(folder)
  const part = join(into, `.${basename(folder)}.${randomUUID()}.part`)
  await mkdir(into, { recursive: true })
  try {
    for (const name of await readdir(into)) {
      if (!isLeft(name, basename(folder))) continue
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
      maxBytes,
      request,
      signal,
      onBytes: (done, total) => onProgress?.({ doing: 'fetching', done, total }),
    }).finally(() => to.close())
    const { left } = await unpack(archive, files, {
      mostBytes: mostUnpacked(bytes),
      mostFiles: MOST_FILES,
      dropTop: true,
      signal,
      onProgress: (done) =>
        onProgress?.({ doing: 'unpacking', done: Math.round(done * bytes), total: bytes }),
    })
    await appendFile(join(files, CREDIT), creditOf(library))
    await rename(files, folder)
    return left
  } finally {
    await rm(part, { recursive: true, force: true })
  }
}

/**
 * Fetches a library into a folder of its own, with a `credit.txt` beside its
 * files. Where there is a folder of that name already it is left as it is, and
 * nothing is asked of the network. Every error is a sentence to show to the
 * person, and none has a part of the link in it but its host.
 */
export async function fetchLibrary(
  library: PublishedLibrary,
  options: FetchOptions,
): Promise<Fetched> {
  const folder = resolve(options.into, safeName(library.name, ENDING, 'library'))
  const name = basename(folder)
  if (going.has(folder)) {
    throw new Error(`"${name}" is being fetched already. Once that is done it is in ${folder}.`)
  }
  going.add(folder)
  try {
    if (await isThere(folder)) {
      throw new Error(
        `There is a folder of that name already, ${folder}. Use what is in it, or give this library another name.`,
      )
    }
    const left = await make(library, folder, options)
    return { folder, ...(await countIn(folder)), left }
  } catch (error) {
    options.signal?.throwIfAborted()
    // What the system says ends without a full stop.
    const why = (error instanceof Error ? error.message : String(error)).replace(/\.?$/, '.')
    const where = library.page === undefined ? '' : ` Its makers publish it at ${library.page}.`
    throw new Error(`"${name}" could not be fetched. ${why}${where}`)
  } finally {
    going.delete(folder)
  }
}
