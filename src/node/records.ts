// Records on a disk, beside the library's index: a file for each, in a folder
// for each kind. A person can read them, take one away or carry it to another
// computer. Several programs can have them open. Each file is written whole
// beside the old one and then takes its name, so whoever reads finds the one or
// the other, and nobody has to wait for anybody.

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
} from '../headless/tools/records'
import { cannotBe, codeOf } from './library/lock'
import { safeName } from './library/safe-name'
import { writeWhole } from './library/store'

/** The form of a record's file. One with a higher number is not understood here. */
const VERSION = 1
/** How many signs of a name are in that of its file: for a person, who knows it by them. */
const READABLE = 32
/** A name has no ending that is to be taken off. */
const NO_ENDING = /(?!)/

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
function readText(text: string): KeptRecord | 'newer' | undefined {
  let its: unknown
  try {
    its = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!isJsonObject(its)) return undefined
  const { version, name, record } = its
  if (typeof version === 'number' && version > VERSION) return 'newer'
  return version === VERSION && typeof name === 'string' && isJsonObject(record)
    ? { name, record }
    : undefined
}

const ofNewer = (path: string): Error =>
  new Error(
    `"${path}" was written by a newer live-mix, and this one would not understand it. Update this one, or name another folder in LIVE_MIX_HOME.`,
  )

const notUnderstood = (path: string): Error =>
  new Error(
    `"${path}" cannot be understood: it is no record of live-mix, or was cut off. Take it away or mend it, then ask again.`,
  )

/** What is in a file, or undefined where there is none. */
async function textOf(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (codeOf(error) === 'ENOENT') return undefined
    throw cannotBe('read', path, error)
  }
}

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
  return {
    async all(kind) {
      const folder = join(home, kind)
      const read = await Promise.all(
        (await filesIn(folder)).map(async (file) => {
          // What this program may not read, or what is a folder, is nothing that it kept.
          const text = await textOf(join(folder, file)).catch(() => undefined)
          const its = readText(text ?? '')
          // Under another name than its own it is a copy that somebody made. Some disks take an accent off its letter.
          return typeof its === 'object' && fileOf(kind, its.name) === file.normalize('NFC')
            ? [its]
            : []
        }),
      )
      return inOrder(read.flat())
    },

    async get(kind, given) {
      const name = recordName(given)
      const path = pathOf(kind, name)
      const text = await textOf(path)
      if (text === undefined) return undefined
      const its = readText(text)
      if (its === 'newer') throw ofNewer(path)
      if (its?.name !== name) throw notUnderstood(path)
      return its.record
    },

    async keep(kind, given, record) {
      const name = recordName(given)
      const path = pathOf(kind, name)
      // What nobody can read is written over. What only a later version can is not.
      const before = await textOf(path).catch(() => undefined)
      if (before !== undefined && readText(before) === 'newer') throw ofNewer(path)
      try {
        await mkdir(dirname(path), { recursive: true })
        await writeWhole(path, JSON.stringify({ version: VERSION, name, record }))
      } catch (error) {
        throw cannotBe('written', path, error)
      }
    },

    async drop(kind, given) {
      const path = pathOf(kind, recordName(given))
      try {
        await rm(path)
        return true
      } catch (error) {
        if (codeOf(error) === 'ENOENT') return false
        throw cannotBe('written', path, error)
      }
    },
  }
}
