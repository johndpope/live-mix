// The one way into a folder that a person named. Nothing outside it is opened,
// whatever a link or an instrument's file says. It is not even asked about: on
// some systems the question whether a file is there already goes out over a
// network. And nothing is ever written: no call in this file could.

import { realpathSync, statSync, type Stats } from 'node:fs'
import { lstat, readdir, readlink, realpath } from 'node:fs/promises'
import { dirname, isAbsolute, join, posix, sep } from 'node:path'

import { pathsOf, thisComputer, wholePath, type Computer } from './places'

// --- Folders that are not read whole ---------------------------------------------------

const HINT = 'Name the folder your samples are in, such as ~/Music/Samples.'

/**
 * What is said of a folder. One sentence holds for all that is in it. A list
 * says it of the folder itself first, and then of each that is right in it.
 */
type Said = string | readonly string[]

const SYSTEM = 'belongs to the system'
const PROGRAMS = ['is where programs keep their files']
const HOMES = ['holds whole home folders', 'is a whole home folder']
const DISKS = ['holds whole disks', 'is a whole disk']

const each = (said: Said, ...paths: string[]) => paths.map((path) => [path, said] as const)

/** Folders by their path from the top of the disk. The nearest one above a folder decides. */
const POSIX = [
  ...each(SYSTEM, 'System', 'bin', 'boot', 'dev', 'etc', 'lib', 'lib64', 'private', 'proc'),
  ...each(SYSTEM, 'run', 'sbin', 'sys', 'usr', 'var'),
  ...each(PROGRAMS, 'Applications', 'Library', 'opt', 'tmp', 'usr/local', 'usr/share'),
  // Among what is the system's, a Mac has the folders for what is temporary.
  ...each(PROGRAMS, 'private/tmp', 'private/var/folders', 'private/var/tmp'),
  ...each(PROGRAMS, 'var/folders', 'var/tmp'),
  // Each person has one in this folder, where a desktop shows them the disks of other computers.
  ...each([...PROGRAMS, ...PROGRAMS], 'run/user'),
  ...each(HOMES, 'Users', 'home', 'var/home'),
  ...each(DISKS, 'Volumes', 'media', 'mnt', 'run/media', 'var/mnt'),
]
const WINDOWS = [
  ...each(SYSTEM, '$Recycle.Bin', 'System Volume Information', 'Windows'),
  ...each(PROGRAMS, 'Program Files', 'Program Files (x86)', 'ProgramData'),
  ...each(HOMES, 'Users'),
]
/** The same by their path in a person's home. */
const IN_A_HOME: Partial<Record<NodeJS.Platform, readonly string[]>> = {
  darwin: ['Library'],
  win32: ['AppData', 'AppData/Local', 'AppData/Roaming'],
}

/**
 * A name in the one form that it comes to in every case and in both forms of its
 * accents. Some small letters have a capital in common, and one has two.
 */
export const folded = (name: string): string => name.normalize('NFD').toLowerCase().toUpperCase()

/** A name as the disks of a system take it. Those of these two do not tell cases apart. */
const onDisk = (name: string, platform = process.platform) =>
  platform === 'darwin' || platform === 'win32' ? folded(name) : name

/** Where a path really leads, or the path itself when nothing is there. */
function realOf(path: string): string {
  try {
    return realpathSync.native(path)
  } catch {
    return path
  }
}

/** What a folder is that is not to be read whole, or undefined for one that may be. */
function whatItIs(path: string, computer: Computer): string | undefined {
  const paths = pathsOf(computer)
  const { home, platform } = computer
  const asTaken = (path: string) => onDisk(path, platform)
  const keyOf = (whole: string) =>
    asTaken(whole.slice(paths.parse(whole).root.length).replaceAll(paths.sep, '/'))

  const key = keyOf(path)
  const homes = [home, realOf(home)].map(keyOf)
  const user = paths.basename(home)
  const said = new Map<string, Said>([
    ['', ['is a whole disk']],
    ...(platform === 'win32' ? WINDOWS : POSIX).map(([at, words]) => [asTaken(at), words] as const),
    ...each(DISKS, ...[`media/${user}`, `run/media/${user}`].map(asTaken)),
    ...homes.flatMap((at) => [
      ...each(['is a whole home folder'], at),
      ...each(PROGRAMS, ...(IN_A_HOME[platform] ?? []).map((inner) => `${at}/${asTaken(inner)}`)),
    ]),
  ])
  const parts = key.split('/')
  for (let deep = 0; deep <= parts.length; deep++) {
    const words = said.get(parts.slice(0, parts.length - deep).join('/'))
    if (words === undefined) continue
    const here = typeof words === 'string' ? words : words.at(deep)
    if (here !== undefined) return here
    break
  }
  return homes.some((at) => at.startsWith(`${key}/`)) ? HOMES[0] : undefined
}

/** Why a folder could not be opened, in a sentence that says what to look at. */
function notOpened(path: string, error: unknown): string {
  const code = error instanceof Error && 'code' in error ? String(error.code) : String(error)
  return code === 'ENOENT' || code === 'ENOTDIR'
    ? `There is no folder at "${path}". Look at how it is written, and whether the disk it is on is connected.`
    : `"${path}" cannot be read: the system says ${code}. Allow this program to read it, or name another folder.`
}

/**
 * Why a folder is not one to look for sounds in, in a sentence that says what
 * to name instead. Null for a folder that is.
 */
export function refusal(folder: string, computer = thisComputer()): string | null {
  const path = wholePath(folder, computer)
  const why = whatItIs(path, computer)
  if (why !== undefined) return `"${path}" ${why}. ${HINT}`
  try {
    if (!statSync(path).isDirectory()) return `"${path}" is a file. Name the folder it lies in.`
    const real = realpathSync.native(path)
    const really = whatItIs(real, computer)
    return really === undefined ? null : `"${path}" leads to "${real}", which ${really}. ${HINT}`
  } catch (error) {
    return notOpened(path, error)
  }
}

// --- Where a path leads --------------------------------------------------------------------

/** A file inside the folder that was named. */
export interface InsideFile {
  /** Its path under the folder, with `/` between the parts. */
  readonly path: string
  readonly size: number
  /** When it was last changed, in milliseconds since 1970. */
  readonly changedMs: number
  /**
   * Where it really is, which is what to open. It is so when it is said: for a
   * file that has waited since then, ask `openInside` again.
   */
  readonly real: string
}

type Look = (path: string) => Promise<Stats>

/** The folder as it was named, and where that really is. */
interface Root {
  readonly named: string
  readonly real: string
}

interface Reached {
  readonly real: string
  readonly stats: Stats
  /** How many links it took to get there. */
  readonly links: number
}

/** As many links as a system follows before it says that they lead round in a circle. */
const MOST_LINKS = 40

async function rootOf(folder: string): Promise<Root> {
  const named = wholePath(folder)
  try {
    return { named, real: await realpath(named) }
  } catch (error) {
    throw new Error(notOpened(named, error))
  }
}

/** The rest of a path that lies in a folder, empty for the folder itself. */
export function under(folder: string, path: string): string | undefined {
  if (path === folder) return ''
  const start = folder.endsWith(sep) ? folder : folder + sep
  return path.startsWith(start) ? path.slice(start.length) : undefined
}

/** The parts of a path, but those that say nothing. Windows takes either slash between them. */
const partsOf = (path: string) =>
  path.split(sep === '\\' ? /[\\/]/ : sep).filter((part) => part !== '' && part !== '.')

/** The parts of a path that a person wrote, behind those that name a folder it is in. */
function behind(folder: string, path: string): string[] | undefined {
  const parts = partsOf(path)
  const its = parts.splice(0, partsOf(folder).length)
  return onDisk(its.join(sep)) === onDisk(partsOf(folder).join(sep)) ? parts : undefined
}

/**
 * Says where in a folder a whole path leads, as it is written, or undefined when
 * that is elsewhere. The folder counts by the name it was given and by where it
 * really is. The disk is asked about the folder alone, and once.
 */
export async function leadsInto(folder: string): Promise<(path: string) => string | undefined> {
  const { named, real } = await rootOf(folder)
  return (path) => (behind(named, path) ?? behind(real, path))?.join('/')
}

/**
 * Goes along a path from a real folder inside the root, one part at a time, and
 * follows links by what they say. So a link that leads out is known by its
 * words, and the disk is asked about nothing outside. Throws when nothing is there.
 */
async function follow(
  root: Root,
  from: { readonly real: string; readonly links: number },
  parts: readonly string[],
  look: Look = lstat,
): Promise<Reached | 'outside'> {
  const left = [...parts].reverse()
  let { real: at, links } = from
  let stats: Stats | undefined
  for (let part = left.pop(); part !== undefined; part = left.pop()) {
    const next = part === '..' ? dirname(at) : join(at, part)
    if (under(next, root.real) !== undefined) {
      // A link may go up past the folder and come back in by its name.
      at = next
      stats = undefined
      continue
    }
    if (under(root.real, next) === undefined) return 'outside'
    const seen = await look(next)
    if (!seen.isSymbolicLink()) {
      at = next
      stats = seen
      continue
    }
    links += 1
    if (links > MOST_LINKS) throw new Error('The links lead round in a circle.')
    const leads = await readlink(next)
    const whole = isAbsolute(leads)
    const inner = whole ? (behind(root.named, leads) ?? behind(root.real, leads)) : partsOf(leads)
    if (inner === undefined) return 'outside'
    if (whole) at = root.real
    left.push(...inner.reverse())
  }
  if (under(root.real, at) === undefined) return 'outside'
  return { real: at, stats: stats ?? (await look(at)), links }
}

/**
 * Whether a file has a size and takes no room here. Then only its name is on
 * this disk and the rest is in a cloud, and to open it would fetch it. Disks
 * other than a Mac's keep what is smaller than a block in their own table, and
 * say of it as well that it takes no room.
 */
export function onlyInCloud(
  { size, blocks }: Pick<Stats, 'size' | 'blocks'>,
  platform = process.platform,
): boolean {
  return blocks === 0 && size >= (platform === 'darwin' ? 1 : 512)
}

// --- Walking ---------------------------------------------------------------------------------

/** Something in the folder that is not given, and why. */
export interface PassedOver {
  readonly path: string
  /** `cloud` is a file that is only in a cloud, and `outside` a link that leads out of the folder. */
  readonly passed: 'hidden' | 'cloud' | 'outside' | 'unreadable'
}

interface Folder {
  readonly path: string
  readonly real: string
  /** How many links it took to get there. */
  readonly links: number
}

const top = ({ real }: Root): Folder => ({ path: '', real, links: 0 })
const pathIn = (here: Folder, name: string) => (here.path === '' ? name : `${here.path}/${name}`)

/** How many names are looked at together: all of most folders, since each lot has a check before it. */
const TOGETHER = 64

/**
 * Whether the way to a folder still stays inside, or a link that leads out has
 * taken its place since it was seen, or that of a folder above it. Whoever is
 * given the files may take long over each, which is time enough for that.
 */
async function isStillInside(root: Root, { real }: Folder): Promise<boolean> {
  const parts = partsOf(real.slice(root.real.length))
  return (await follow(root, top(root), parts)) !== 'outside'
}

/**
 * The files of a folder and of all folders in it, one by one as they are found,
 * and between them what was passed over. Each folder is walked once: one that
 * several links lead to is known by its own place, or by the first link when its
 * own place is hidden.
 */
export async function* walk(
  folder: string,
  { signal, stat = lstat }: { signal?: AbortSignal; stat?: Look } = {},
): AsyncGenerator<InsideFile | PassedOver> {
  const root = await rootOf(folder)
  const walked = new Set<string>()
  const folders: Folder[] = [top(root)]
  // Those that a link leads to wait until the others are through.
  const linked: Folder[] = []
  for (let here = folders.pop(); here; here = folders.pop() ?? linked.shift()) {
    if (walked.has(here.real)) continue
    walked.add(here.real)
    signal?.throwIfAborted()
    const inner: Folder[] = []
    let names: string[] | undefined
    let why: PassedOver['passed'] | undefined
    for (let i = 0; !names || i < names.length; i += TOGETHER) {
      try {
        if (await isStillInside(root, here)) names ??= (await readdir(here.real)).sort()
        else why = 'outside'
      } catch (error) {
        if (here.path === '') throw new Error(notOpened(root.named, error))
        why = 'unreadable'
      }
      if (why || !names) break
      const some = names.slice(i, i + TOGETHER)
      for (const found of await Promise.all(some.map((name) => lookAt(root, here, name, stat)))) {
        signal?.throwIfAborted()
        if (!('links' in found)) yield found
        else if (found.links === here.links) inner.push(found)
        else linked.push(found)
      }
    }
    if (why) yield { path: here.path, passed: why }
    for (const found of inner.reverse()) folders.push(found)
  }
}

/** What one name in a folder is: a file, a folder to walk, or something to pass over. */
async function lookAt(
  root: Root,
  here: Folder,
  name: string,
  look: Look,
): Promise<InsideFile | PassedOver | Folder> {
  const path = pathIn(here, name)
  if (name.startsWith('.') || name === '__MACOSX') return { path, passed: 'hidden' }
  try {
    const found = await follow(root, here, [name], look)
    if (found === 'outside') return { path, passed: 'outside' }
    const { stats, links } = found
    // A link may write a name in another case than the disk has it in.
    const real = links > here.links ? await realpath(found.real) : found.real
    if (under(root.real, real) === undefined) return { path, passed: 'outside' }
    if (stats.isDirectory()) return { path, real, links }
    if (stats.isFile()) {
      if (onlyInCloud(stats)) return { path, passed: 'cloud' }
      return { path, size: stats.size, changedMs: stats.mtimeMs, real }
    }
  } catch {
    // It went away meanwhile, its link leads to nothing, or it may not be read.
  }
  return { path, passed: 'unreadable' }
}

// --- What an instrument's file names ----------------------------------------------------------

/** Why a path that an instrument's file names is not opened. */
export type Refused =
  | 'null byte'
  | 'network place'
  | 'drive letter'
  | 'absolute path'
  | 'climbs out'
  | 'leads outside'
  | 'only in a cloud'
  | 'not there'

/**
 * No sample has a longer path. An instrument's file may name one of millions of
 * signs, and it can take minutes to work out where that would lead.
 */
const LONGEST_PATH = 4096

/** What a path says by itself that no file inside the folder can be named by. */
function refusedAsWritten(path: string): Refused | undefined {
  if (/^[\\/]{2}/.test(path)) return 'network place'
  if (/^[\\/]/.test(path)) return 'absolute path'
  return /^[a-z]:/i.test(path) ? 'drive letter' : undefined
}

type Found = Reached & { readonly path: string }

/** The file at a path under the root, as that is written. */
async function exactly(root: Root, path: string): Promise<Found | 'outside' | undefined> {
  try {
    const found = await follow(root, top(root), partsOf(path))
    if (found === 'outside') return found
    return found.stats.isFile() ? { ...found, path } : undefined
  } catch {
    return undefined
  }
}

/**
 * The file at a path whose parts may be written in another case. A disk that
 * minds the case can hold two folders whose names differ in nothing else, so on
 * the way every folder that could be meant is kept in mind.
 */
async function inAnyCase(root: Root, path: string): Promise<Found | 'outside' | undefined> {
  let outside = false
  const named = async (here: Folder, name: string): Promise<Found[]> => {
    const found = await follow(root, here, [name]).catch(() => undefined)
    if (found === 'outside') outside = true
    return !found || found === 'outside' ? [] : [{ ...found, path: pathIn(here, name) }]
  }
  const likeIt = async (here: Folder, part: string): Promise<Found[]> => {
    const its = folded(part)
    // One that could be meant may be a file, or not to be read. Another may still have it.
    const names = await readdir(here.real).catch((): string[] => [])
    const like = names.filter((name) => folded(name) === its).sort()
    return (await Promise.all(like.map((name) => named(here, name)))).flat()
  }
  const parts = path.split('/')
  const last = parts.pop() ?? ''
  let folders: Folder[] = [top(root)]
  for (const part of parts) {
    const next = new Map<string, Folder>()
    for (const here of folders) {
      for (const found of await likeIt(here, part)) next.set(found.real, found)
    }
    folders = [...next.values()]
  }
  for (const look of [named, likeIt]) {
    for (const here of folders) {
      const file = (await look(here, last)).find(({ stats }) => stats.isFile())
      if (file) return file
    }
  }
  return outside ? 'outside' : undefined
}

/**
 * The file that an instrument's file names, when it lies inside the folder, and
 * otherwise a word for why not. `from` is the folder the instrument's file is
 * in, under the one that was named: its paths start there. A name that is not
 * there as written is looked for in another case.
 */
export async function openInside(
  folder: string,
  path: string,
  from = '',
): Promise<InsideFile | { readonly refused: Refused }> {
  if (path.length > LONGEST_PATH) return { refused: 'not there' }
  if (path.includes('\0')) return { refused: 'null byte' }
  const inner = posix.join(from, path.replaceAll('\\', '/'))
  const refused = refusedAsWritten(path)
  try {
    const root = await rootOf(folder)
    // A walk gives names as the disk has them, and outside Windows one may hold
    // a backslash or begin like a drive. So what is there as written comes first.
    const asWritten = sep === '/' && !path.startsWith('/')
    let found = asWritten ? await exactly(root, posix.join(from, path)) : undefined
    if (typeof found !== 'object' && refused) return { refused }
    found ??= await exactly(root, inner)
    if (typeof found !== 'object' && /^\.\.(\/|$)/.test(inner)) return { refused: 'climbs out' }
    found ??= await inAnyCase(root, inner)
    if (!found) return { refused: 'not there' }
    if (found === 'outside') return { refused: 'leads outside' }
    if (onlyInCloud(found.stats)) return { refused: 'only in a cloud' }
    const real = await realpath(found.real)
    const its = under(root.real, real)
    if (its === undefined) return { refused: 'leads outside' }
    return {
      // The disk's own spelling, where no link stands between it and the path.
      path: found.links > 0 ? found.path : its.replaceAll(sep, '/'),
      size: found.stats.size,
      changedMs: found.stats.mtimeMs,
      real,
    }
  } catch {
    return { refused: 'not there' }
  }
}
