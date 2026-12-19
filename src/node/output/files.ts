// What the output folder asks of a disk. Files are written where nobody else
// looks and are then given their names, which never takes the place of a file
// that is there. What is read is looked at first, and no link is followed.

import { randomUUID } from 'node:crypto'
import { type Stats } from 'node:fs'
import {
  link,
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
  type FileHandle,
} from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'

import { codeOf } from '../library/lock'

// --- What the system says ----------------------------------------------------------------

/** Whether it was the system that did not do something. */
export const isOfSystem = (error: unknown): boolean => error instanceof Error && 'errno' in error

const isMissing = (error: unknown) => /^(ENOENT|ENOTDIR)$/.test(codeOf(error))

/** Whether the system knows of it and does not let this program at it. */
export const isDenied = (error: unknown): boolean => /^(EACCES|EPERM)$/.test(codeOf(error))

/** What the system answers, or nothing where it does not let this program at it. */
export async function unlessDenied<T>(asking: Promise<T>): Promise<T | undefined> {
  try {
    return await asking
  } catch (error) {
    if (isDenied(error)) return undefined
    throw error
  }
}

/** Why a folder is not read, and what to do. The sentence is left open for what else there is to do. */
export function notRead(folder: string, error: unknown): string {
  const start = `"${folder}" cannot be read: the system says ${codeOf(error)}.`
  return isDenied(error)
    ? `${start} Allow this program to read it`
    : `${start} Look at whether the disk it is on is connected`
}

function notWritten(folder: string, error: unknown): string {
  const code = codeOf(error)
  const start = `Nothing can be kept in "${folder}":`
  if (code === 'ENOSPC' || code === 'EDQUOT') {
    return `${start} its disk is full. Make room on it, or name another folder.`
  }
  return isDenied(error) || code === 'EROFS'
    ? `${start} the system says ${code}. Allow this program to write there, or name another folder.`
    : `${start} the system says ${code}. Look at whether it is a folder, and whether the disk it is on is connected.`
}

/** Does what writes into a folder. Where the system does not let it, the folder is named with what to do. */
export async function writingInto<T>(folder: string, write: () => Promise<T>): Promise<T> {
  try {
    return await write()
  } catch (error) {
    throw isOfSystem(error) ? new Error(notWritten(folder, error), { cause: error }) : error
  }
}

// --- Reading -------------------------------------------------------------------------------

/** What is said of a link that stands where something of ours should. */
export const IS_A_LINK =
  'is a link to another place, and only what lies in the output folder itself is read.'

/**
 * Where a path really is: without links, and written as the disk has it, which on
 * some is one in every case. What is not there yet will be in the nearest folder
 * above it that is.
 */
export async function realPlace(path: string): Promise<string> {
  try {
    return await realpath(path)
  } catch {
    const above = dirname(path)
    return above === path ? path : join(await realPlace(above), basename(path))
  }
}

/** What stands at a path. A link is taken for the link it is, and not for what it leads to. */
export async function look(path: string): Promise<Stats | undefined> {
  try {
    return await lstat(path)
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
}

/**
 * The names of what is in a folder, or none where there is no such folder. They
 * come in one spelling, since some disks take syllables apart into their signs.
 */
export async function namesIn(folder: string): Promise<string[]> {
  try {
    return (await readdir(folder)).map((name) => name.normalize('NFC'))
  } catch (error) {
    if (isMissing(error)) return []
    throw error
  }
}

const MB = 2 ** 20
/** The most that a document takes up. It is read whole. */
export const DOCUMENT_MB = 64

/** What is in a file, or why that cannot be read, in a sentence that begins with its path. */
export async function contentOf(path: string, mostMb = Infinity): Promise<Uint8Array | string> {
  try {
    const there = await look(path)
    if (!there) return `"${path}" is not there any more: it was moved, renamed or deleted.`
    if (there.isSymbolicLink()) return `"${path}" ${IS_A_LINK}`
    if (!there.isFile()) return `"${path}" is not a file.`
    if (there.size > mostMb * MB) {
      return `"${path}" is ${Math.ceil(there.size / MB)} MB large, and a document has ${mostMb} at most.`
    }
    return await readFile(path)
  } catch (error) {
    return `"${path}" cannot be read: the system says ${codeOf(error)}.`
  }
}

// --- Names that are given once ----------------------------------------------------------------

/** Makes what cannot be made twice, and answers whether it was not there. */
export async function unlessTaken(making: Promise<unknown>): Promise<boolean> {
  try {
    await making
    return true
  } catch (error) {
    if (codeOf(error) === 'EEXIST') return false
    throw error
  }
}

/** Makes a file, whole or not at all, and answers whether there was none of that name. */
export async function make(path: string, content: string | Uint8Array): Promise<boolean> {
  let file: FileHandle | undefined
  try {
    file = await open(path, 'wx')
    await file.writeFile(content)
    await file.sync()
    return true
  } catch (error) {
    if (codeOf(error) === 'EEXIST') return false
    if (file) await clear(path)
    throw error
  } finally {
    await file?.close()
  }
}

/** Gives a file its name, and answers whether that was free. */
export async function claim(file: string, name: string): Promise<boolean> {
  try {
    await link(file, name)
    return true
  } catch (error) {
    if (codeOf(error) === 'EEXIST') return false
    // Not every disk can have one file under two names. Those have it twice for a moment.
    return make(name, await readFile(file))
  }
}

/**
 * Takes away what is of no more use. Where that fails it takes up room, and does
 * no other harm.
 */
export async function clear(path: string, recursive = false): Promise<void> {
  await rm(path, { recursive, force: true }).catch(() => undefined)
}

// --- Files that wait for their names --------------------------------------------------------------

/** What a stage is called. No name of what was made begins with a dot. */
const STAGE = /^\.[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.new$/
/** Nobody takes a day to keep something. A stage that is older was left. */
const LEFT_MS = 24 * 60 * 60 * 1000

/**
 * The files of one version before it is there, in a folder of their own among
 * those of the names. Each is known by what follows the name in it, such as
 * `-2.wav`.
 */
export class Stage {
  private name = 'new'
  private readonly ends: string[] = []

  private constructor(private readonly folder: string) {}

  /** Makes a stage in a folder, and first the folder where it is not there yet. */
  static async in(folder: string): Promise<Stage> {
    await mkdir(folder, { recursive: true })
    const path = join(folder, `.${randomUUID()}.new`)
    await mkdir(path)
    await sweep(folder, path).catch(() => undefined)
    return new Stage(path)
  }

  /** Where a file is that waits here. */
  path(end: string, name = this.name): string {
    return join(this.folder, name + end)
  }

  /** What the files are called. */
  files(): string[] {
    return this.ends.map((end) => this.name + end)
  }

  /** Writes a file, or writes it anew. */
  async write(end: string, content: string | Uint8Array): Promise<void> {
    // Without the flush a computer that loses its power can have the name and not what is in it.
    await writeFile(this.path(end), content, { flush: true })
    if (!this.ends.includes(end)) this.ends.push(end)
  }

  /** Calls the files what they are to be called where they go. */
  async rename(name: string): Promise<void> {
    for (const end of this.ends) await rename(this.path(end), this.path(end, name))
    this.name = name
  }

  /** Becomes a folder that is not there yet, with all its files at once. Answers whether it could. */
  async become(folder: string): Promise<boolean> {
    try {
      await rename(this.folder, folder)
      return true
    } catch {
      return false
    }
  }

  /**
   * Puts the files into a folder, the one that was written last after all
   * others. Where the name of one of them is taken, none stays there.
   */
  async claimIn(folder: string): Promise<boolean> {
    const claimed: string[] = []
    let isWhole = false
    try {
      for (const end of this.ends) {
        const path = join(folder, this.name + end)
        if (!(await claim(this.path(end), path))) return false
        claimed.push(path)
      }
      isWhole = true
      return true
    } finally {
      if (!isWhole) for (const path of claimed) await clear(path)
    }
  }

  /** Takes away the stage with what is still in it. */
  async leave(): Promise<void> {
    await clear(this.folder, true)
  }
}

/**
 * Takes away the stages of programs that were killed. How old they are is told
 * by the clock of their disk.
 */
async function sweep(folder: string, own: string): Promise<void> {
  const { mtimeMs: now } = await lstat(own)
  for (const name of await readdir(folder)) {
    if (!STAGE.test(name)) continue
    const path = join(folder, name)
    const there = await look(path)
    if (there?.isDirectory() && now - there.mtimeMs > LEFT_MS) await clear(path, true)
  }
}
