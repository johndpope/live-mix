// Records on a disk, beside the library's index: a file for each, in a folder
// for each kind. A person can read them, take one away or carry it to another
// computer. Several programs can have them open. Each file is written whole
// beside the old one and then takes its name, so whoever reads finds the one or
// the other, and waits for nobody. Only whoever keeps something that follows
// from what it has read there waits for another that does.

import { mkdir, readdir, readFile, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { isJsonObject } from '../core/json'
import {
  digestOf,
  inOrder,
  type KeptRecord,
  recordName,
  type RecordKind,
  type Records,
  type Unread,
} from '../headless/tools/records'
import { whyUnread } from '../headless/tools/unread'
import { cannotBe, codeOf, Lock } from './library/lock'
import { Room } from './library/room'
import { safeName } from './library/safe-name'
import { writeWhole } from './library/store'

/** The form of a record's file. One with a higher number is not understood here. */
const VERSION = 1
/** How many signs of a name are in that of its file: for a person, who knows it by them. */
const READABLE = 32
/** A name has no ending that is to be taken off. */
const NO_ENDING = /(?!)/
/** What a file is called that holds a record. What an editor or a disk leaves beside one is called something else, or is hidden. */
const OF_A_RECORD = /^[^.].*-[a-z0-9]{12}\.json$/
/** What whoever keeps something that follows from what it has read here holds meanwhile. */
const LOCK = 'records.lock'
/** How many are read at a time. A system lets a program open some hundreds of files, and there can be thousands of records. */
const AT_ONCE = 32

/**
 * Where a record is. Any text can be a name, and a disk takes many of them for
 * a path, for one another or for nothing. So a file is told apart from the
 * others by a digest of the name, and holds the name itself.
 */
function fileOf(kind: RecordKind, name: string): string {
  const readable = [...safeName(name, NO_ENDING, kind)].slice(0, READABLE).join('')
  return `${readable}-${digestOf(name)}.json`
}

/** What a file holds: a record with its name, one that a later version wrote, or nothing that is one. */
function readText(text: string): KeptRecord | 'newer' | 'broken' {
  let its: unknown
  try {
    its = JSON.parse(text)
  } catch {
    return 'broken'
  }
  if (!isJsonObject(its)) return 'broken'
  const { version, name, record } = its
  if (typeof version === 'number' && version > VERSION) return 'newer'
  return version === VERSION && typeof name === 'string' && isJsonObject(record)
    ? { name, record }
    : 'broken'
}

/**
 * What lies at a path: a record, why it cannot be read as one, or undefined
 * where there is none, and also where somebody put a folder there. What fails
 * for another reason than the file itself says nothing of it, and is thrown.
 */
async function lookAt(path: string): Promise<KeptRecord | Unread['why'] | undefined> {
  try {
    return readText(await readFile(path, 'utf8'))
  } catch (error) {
    const code = codeOf(error)
    if (code === 'ENOENT' || code === 'EISDIR') return undefined
    if (code === 'EACCES' || code === 'EPERM') return 'closed'
    throw cannotBe('read', path, error)
  }
}

const unreadable = (path: string, why: Unread['why']): Error => new Error(whyUnread({ path, why }))

/** The names of what is in a folder, or none where there is no such folder. */
async function filesIn(folder: string): Promise<string[]> {
  try {
    return await readdir(folder)
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return []
    throw cannotBe('read', folder, error)
  }
}

/** Keeps records under the folder that live-mix keeps its own in. It makes no folder before something is kept. */
export function diskRecords(home: string): Records {
  const pathOf = (kind: RecordKind, name: string): string => join(home, kind, fileOf(kind, name))
  const list = async (kind: RecordKind): Promise<string[]> =>
    (await filesIn(join(home, kind))).filter((file) => OF_A_RECORD.test(file))
  const room = new Room(AT_ONCE)
  return {
    list,

    async all(kind, unread) {
      const folder = join(home, kind)
      const files = await list(kind)
      const read = await Promise.all(
        files.map((file) => room.for(1, () => lookAt(join(folder, file)))),
      )
      const records = read.flatMap((its, index) => {
        const file = files[index]
        if (typeof its === 'string') unread?.({ path: join(folder, file), why: its })
        // Under another name than its own it is a copy that somebody made. Some disks take an accent off its letter.
        return typeof its === 'object' && fileOf(kind, its.name) === file.normalize('NFC')
          ? [its]
          : []
      })
      return inOrder(records)
    },

    async get(kind, given) {
      const name = recordName(given)
      const path = pathOf(kind, name)
      const its = await lookAt(path)
      if (its === undefined) return undefined
      if (typeof its === 'string') throw unreadable(path, its)
      if (its.name !== name) throw unreadable(path, 'broken')
      return its.record
    },

    async keep(kind, given, record) {
      const name = recordName(given)
      const path = pathOf(kind, name)
      // What nobody can read is written over. What a later version can, or whoever may open it, is not.
      const before = await lookAt(path).catch(() => undefined)
      if (before === 'newer' || before === 'closed') throw unreadable(path, before)
      try {
        await mkdir(dirname(path), { recursive: true })
        await writeWhole(path, JSON.stringify({ version: VERSION, name, record }))
      } catch (error) {
        throw cannotBe('written', path, error)
      }
    },

    async drop(kind, given) {
      const path = pathOf(kind, recordName(given))
      // Nor is that taken away, by somebody who cannot say what goes with it.
      const before = await lookAt(path)
      if (before === 'newer') throw unreadable(path, before)
      try {
        await rm(path)
        return true
      } catch (error) {
        if (codeOf(error) === 'ENOENT') return false
        throw cannotBe('written', path, error)
      }
    },

    where: (kind, name) => pathOf(kind, recordName(name)),

    async alone(work) {
      const lock = await Lock.wait(join(home, LOCK))
      try {
        return await work()
      } finally {
        await lock.release()
      }
    },
  }
}
