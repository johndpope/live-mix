// One writer at a time, among all the programs that have one library open. A
// lock is a file that only one of them can make. It says whose it is from the
// moment it is there, and it is touched for as long as it is held: a program can
// end without letting go, and what it leaves must not keep everybody else out.

import { randomUUID } from 'node:crypto'
import {
  link,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  utimes,
  type FileHandle,
} from 'node:fs/promises'
import { hostname } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { setTimeout as after } from 'node:timers/promises'

import { cleaned } from '../../library/words'

/** A lock that was not touched for so long has been left. */
const LEFT_MS = 60_000
/** Often enough that a few busy seconds of its holder do no harm. */
const TOUCH_MS = 15_000
/** How long to wait before one that is held for a moment is asked for again. */
const AGAIN_MS = 10
/** How the name of a lock ends that is still being written: `scan.lock.<a name of its own>.new`. */
const FRESH = '.new'

/** Who holds a lock. */
export interface Holder {
  readonly pid: number
  /** The computer's name. A library can lie on a disk that several computers have. */
  readonly host: string
  /** When it was taken, as an ISO date. */
  readonly since: string
}

/** Who it is, in words. They are read from a file, which anybody can have written. */
export function holderSaid({ pid, host, since }: Holder): string {
  const where = host === hostname() ? '' : ` on "${cleaned(host, 60)}"`
  return `process ${pid}${where}, since ${cleaned(since, 30)}`
}

/** What the system calls it that went wrong. */
export const codeOf = (error: unknown): string =>
  error instanceof Error && 'code' in error ? String(error.code) : String(error)

/** What to look at when one of the library's own files cannot be read or written. */
const LOOK_AT = {
  read: 'See that this program may read it',
  written: 'See that this program may write there and that the disk has room',
}

/** What is said when the system does not let one of the library's own files be read or written. */
export const cannotBe = (what: 'read' | 'written', path: string, error: unknown): Error =>
  new Error(
    `"${path}" cannot be ${what}: the system says ${codeOf(error)}. ${LOOK_AT[what]}, then ask again.`,
  )

/** A lock that this process holds until it lets go, or is thought to be gone. */
export class Lock {
  private readonly touching: NodeJS.Timeout

  private constructor(
    private readonly path: string,
    private readonly text: string,
  ) {
    // One that is held does not keep a program from ending.
    this.touching = setInterval(() => void this.touch(), TOUCH_MS).unref()
  }

  /** Takes the lock at a path, or says who holds it. */
  static async take(path: string): Promise<Lock | Holder> {
    const holder: Holder = {
      pid: process.pid,
      host: hostname(),
      since: new Date().toISOString(),
    }
    // Two locks of one process are told apart by more than the moment they were taken in.
    const text = JSON.stringify({ ...holder, key: randomUUID() })
    for (;;) {
      const found = await look(path)
      if (!found) {
        // Another can have been quicker.
        if (!(await make(path, text))) continue
        await tidy(path)
        return new Lock(path, text)
      }
      if (isLeft(path, found)) await clear(path, found.text)
      else if (found.holder) return found.holder
      // On some disks it is made first, and whose it is comes next.
      else await after(AGAIN_MS)
    }
  }

  /** Takes a lock that is only ever held for a moment, once it is free. */
  static async wait(path: string): Promise<Lock> {
    for (;;) {
      const got = await Lock.take(path)
      if (got instanceof Lock) return got
      await after(AGAIN_MS)
    }
  }

  /**
   * Whether it is still this one's. A computer that slept for longer than a
   * minute finds that another program has taken over.
   */
  async isHeld(): Promise<boolean> {
    return (await readFile(this.path, 'utf8').catch(() => '')) === this.text
  }

  async release(): Promise<void> {
    clearInterval(this.touching)
    if (await this.isHeld()) await rm(this.path, { force: true })
  }

  private async touch(): Promise<void> {
    try {
      const now = new Date()
      if (await this.isHeld()) await utimes(this.path, now, now)
    } catch {
      // It was let go of meanwhile, or the disk is away: then it counts as left.
    }
  }
}

interface Found {
  readonly text: string
  readonly touchedMs: number
  readonly holder?: Holder
}

/**
 * Makes the file of a lock, and answers whether there was none. It is written
 * under a name of its own first and gets the lock's name when it is whole. A
 * program that is ended in between would leave a lock that says nothing, and
 * that keeps everybody waiting for a minute.
 */
async function make(path: string, text: string): Promise<boolean> {
  const fresh = `${path}.${randomUUID()}${FRESH}`
  try {
    // A person can have thrown the folder away while the library was open.
    await mkdir(dirname(path), { recursive: true })
    await write(fresh, text)
    // Not every disk can have one file under two names.
    return (await named(fresh, path)) ?? (await write(path, text))
  } catch (error) {
    throw cannotBe('written', path, error)
  } finally {
    // Where that fails it takes up room, and does no other harm.
    await rm(fresh, { force: true }).catch(() => undefined)
  }
}

/** Writes a file that was not there, and answers whether its name was free. */
async function write(path: string, text: string): Promise<boolean> {
  let file: FileHandle | undefined
  try {
    file = await open(path, 'wx')
    await file.writeFile(text)
    return true
  } catch (error) {
    if (codeOf(error) === 'EEXIST') return false
    // The disk is full, and half a lock is none.
    if (file) await rm(path, { force: true })
    throw error
  } finally {
    await file?.close()
  }
}

/** Gives a file a second name, and answers whether that was free, or nothing where that cannot be done. */
async function named(file: string, name: string): Promise<boolean | undefined> {
  try {
    await link(file, name)
    return true
  } catch (error) {
    return codeOf(error) === 'EEXIST' ? false : undefined
  }
}

/** Takes away what a program has left that was ended while it asked for this lock. */
async function tidy(path: string): Promise<void> {
  const folder = dirname(path)
  for (const left of await readdir(folder).catch((): string[] => [])) {
    if (!left.startsWith(`${basename(path)}.`) || !left.endsWith(FRESH)) continue
    // Whoever is about to use it finds that the lock is taken.
    await rm(join(folder, left), { force: true }).catch(() => undefined)
  }
}

async function look(path: string): Promise<Found | undefined> {
  try {
    const text = await readFile(path, 'utf8')
    const { mtimeMs } = await stat(path)
    return { text, touchedMs: mtimeMs, holder: holderIn(text) }
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return undefined
    throw cannotBe('read', path, error)
  }
}

function holderIn(text: string): Holder | undefined {
  try {
    const { pid, host, since } = JSON.parse(text) as Partial<Holder>
    if (typeof pid !== 'number' || typeof host !== 'string') return undefined
    return { pid, host, since: String(since) }
  } catch {
    return undefined
  }
}

function isLeft(path: string, found: Found): boolean {
  const { touchedMs, holder } = found
  if (isAsBefore(path, found) || Date.now() - touchedMs > LEFT_MS) return true
  // The number of a process says nothing on another computer.
  return holder?.host === hostname() && !isRunning(holder.pid)
}

/**
 * How each lock that somebody has was found here, and since when it has been like
 * that. The whole program has this, so whoever asks again does not begin anew.
 */
const seen = new Map<string, Pick<Found, 'text' | 'touchedMs'> & { readonly sinceMs: number }>()

/**
 * Whether nobody has touched it in a minute of looking at it here. The time that is
 * on it can lie ahead of this computer's by hours: it is from the clock of another
 * one, or this one was set back since.
 */
function isAsBefore(path: string, { text, touchedMs }: Found): boolean {
  // By a clock that nobody sets.
  const now = performance.now()
  const before = seen.get(path)
  if (before?.text === text && before.touchedMs === touchedMs) return now - before.sinceMs > LEFT_MS
  seen.set(path, { text, touchedMs, sinceMs: now })
  return false
}

function isRunning(pid: number): boolean {
  try {
    // Nothing is sent. It is asked whether something could be.
    return process.kill(pid, 0)
  } catch (error) {
    // Somebody else's process may not be asked, and is there.
    return codeOf(error) !== 'ESRCH'
  }
}

/**
 * Takes a lock away that was left. Another process may be at the same, and have
 * made its own by now. So the file is moved to a name that nobody else knows and
 * looked at there, and one that was not left is given back.
 */
async function clear(path: string, left: string): Promise<void> {
  const aside = `${path}.${randomUUID()}`
  try {
    await rename(path, aside)
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return
    throw cannotBe('written', path, error)
  }
  // Where a third was quicker than that, whoever had it finds out when it looks.
  if ((await readFile(aside, 'utf8')) !== left) await link(aside, path).catch(() => undefined)
  await rm(aside)
}
