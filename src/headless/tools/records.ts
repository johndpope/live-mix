// What is kept from one day to the next besides what was made: what a person's
// recordings measure, what they said of a piece, which sounds they do not want
// again. It is numbers and words, and never a sound. Where it is kept is the
// host's: a folder on a disk, or memory. It never goes where what is made goes
// to, since that can be a folder that others read.

import { canonicalJson, type JsonObject } from '../../core/json'
import { idOfText } from '../../library/entry'
import { type Work } from './works'

/**
 * What is kept. `beside` holds which profile a piece goes by, and each version
 * after it, and `reels` what a person is only told once they have answered:
 * which place of a reel was spoilt, and how.
 */
export type RecordKind = 'profiles' | 'beside' | 'verdicts' | 'rejections' | 'reels'

/** A record under its name. */
export interface KeptRecord {
  readonly name: string
  readonly record: JsonObject
}

/** A record that is there and cannot be read. */
export interface Unread {
  /** Where it lies. */
  readonly path: string
  /** Whether a newer live-mix wrote it, it was cut off or is no record, or this program may not open it. */
  readonly why: 'newer' | 'broken' | 'closed'
}

/**
 * Where records are kept. One is found by the very name it was kept under,
 * whatever signs are in it, and one that is kept again takes the place of the
 * one before.
 */
export interface Records {
  /**
   * All of a kind, in the order of their names. What is there and cannot be read
   * is left out, and `unread` is told of each. It rejects where nobody can say
   * which there are.
   */
  all(kind: RecordKind, unread?: (its: Unread) => void): Promise<readonly KeptRecord[]>
  /**
   * Which of a kind there are, those that cannot be read among them, each by a
   * name of its own and without a look into any. So whoever has read all of them
   * knows whether more were kept since. Absent where to read them is as quick.
   */
  list?(kind: RecordKind): Promise<readonly string[]>
  /** The one of that name, or undefined where there is none. It rejects for one that is there and cannot be read. */
  get(kind: RecordKind, name: string): Promise<JsonObject | undefined>
  keep(kind: RecordKind, name: string, record: JsonObject): Promise<void>
  /** Takes one away, and answers whether it was there. */
  drop(kind: RecordKind, name: string): Promise<boolean>
  /** Where the one of that name lies, for whoever has to look at it. Absent where nobody can. */
  where?(kind: RecordKind, name: string): string
  /**
   * Does something while nobody else does anything alone here, in this program
   * or in another. So nothing is lost of what is read, changed and kept again.
   * Absent where no other program can have them open.
   */
  alone?<T>(work: () => Promise<T>): Promise<T>
}

/** A name in the one spelling it is kept in: a letter with its accent can be written in two ways. */
export const recordName = (name: string): string => name.normalize('NFC')

/** A text as twelve letters and digits, which another text does not have. */
export const digestOf = (text: string): string => idOfText(text).replace(/^lib:/, '')

/** What something was made from in twelve letters and digits. Another one that has its name has others. */
export const digestOfDocument = (document: JsonObject): string =>
  digestOf(JSON.stringify(canonicalJson(document)))

/**
 * What the record beside a work is called. One name can stand for two works:
 * in two folders, or one after the other where the first was thrown away. So
 * a digest of what it was made from comes after it.
 */
export const recordOf = ({
  name,
  document,
}: Pick<Work, 'document'> & { readonly name: string }): string =>
  `${name} ${digestOfDocument(document)}`

/** The last of what is being kept in each place. */
const keeping = new WeakMap<Records, Promise<unknown>>()

/**
 * Does this once all that was begun there before is kept, also by another
 * program that has them open. Several calls can be sent at once.
 */
export function inTurn<T>(records: Records, work: () => Promise<T>): Promise<T> {
  const alone = (): Promise<T> => (records.alone ? records.alone(work) : work())
  const its = (keeping.get(records) ?? Promise.resolve()).then(alone, alone)
  keeping.set(records, its)
  return its
}

/** Records in the order in which they are told. */
export const inOrder = (records: readonly KeptRecord[]): KeptRecord[] =>
  [...records].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

/** Keeps records in memory, for as long as this is held: for an app without a disk, and for tests. */
export function memoryRecords(): Records {
  // As a text, which nobody can change.
  const kinds = new Map<RecordKind, Map<string, string>>()
  const its = (kind: RecordKind): Map<string, string> => {
    const found = kinds.get(kind) ?? new Map<string, string>()
    kinds.set(kind, found)
    return found
  }
  const read = (text: string): JsonObject => JSON.parse(text) as JsonObject
  return {
    all: (kind) =>
      Promise.resolve(
        inOrder([...its(kind)].map(([name, text]) => ({ name, record: read(text) }))),
      ),
    get: (kind, name) => {
      const text = its(kind).get(recordName(name))
      return Promise.resolve(text === undefined ? undefined : read(text))
    },
    keep: (kind, name, record) => {
      its(kind).set(recordName(name), JSON.stringify(record))
      return Promise.resolve()
    },
    drop: (kind, name) => Promise.resolve(its(kind).delete(recordName(name))),
  }
}
