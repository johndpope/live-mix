// What there is in an output folder, by its names, at the moment it is asked
// for. Nothing is written from here. A folder is ours when there is a document
// in it that is, whatever else lies beside it.

import { join } from 'node:path'

import {
  isSameTitle,
  nameInTurn,
  type Shelf,
  type Shelves,
  type Titled,
} from '../../headless/tools/memory-works'
import { readWorkName, versionName, type WorkFiles } from '../../headless/tools/works'
import { isCutOff, readVersion } from './document'
import { IS_A_LINK, isDenied, look, namesIn, notRead, unlessDenied } from './files'

/** What there is under a name on the disk. */
export interface DiskShelf extends Shelf {
  readonly name: string
  /** Whether anything stands there, ours or not. */
  readonly isThere: boolean
  /** The names of what is in its folder. */
  readonly files: ReadonlySet<string>
}

/** What the file of a sound has after the name of its version: a number where there are several. */
export const soundEnd = (variation: number, variations: number): string =>
  variations === 1 ? '.wav' : `-${variation}.wav`

/**
 * The file that holds a number while its version gets its files. A work with one
 * sound and one with several have no file name in common but the last. Without
 * this two programs could take one number for them, and one that is killed would
 * leave its sound beside those of the other.
 */
export const markOf = (version: string): string => `.${version}.new`

/** Whether a file is of a version, by its name: `rain@1-2.wav` is of `rain@1`, and `rain@10.wav` is not. */
export const isFileOf = (version: string, file: string): boolean =>
  /^[.-]/.test(restOf(file, version))

/** What the name of a file goes on with after a start, or nothing where it starts otherwise. */
const restOf = (file: string, start: string): string =>
  file.startsWith(start) ? file.slice(start.length) : ''

/** How many of the names that a title can have are looked at for the one it has. */
const MOST_TURNS = 99

/** All there is in an output folder. */
export class DiskShelves implements Shelves<DiskShelf> {
  readonly drafts: string

  constructor(readonly folder: string) {
    this.drafts = join(folder, '.drafts')
  }

  /** The folder of a name. */
  folderOf(name: string): string {
    return join(this.folder, name)
  }

  /** Where the document of a version is, or that of a draft. */
  documentOf(name: string, version: number | 'draft'): string {
    const folder = version === 'draft' ? this.drafts : this.folderOf(name)
    return join(folder, `${versionName(name, version)}.json`)
  }

  /** Whether drafts are kept: a link in the place of their folder is not followed either. */
  async hasDrafts(): Promise<boolean> {
    return (await look(this.drafts))?.isDirectory() === true
  }

  async at(name: string): Promise<DiskShelf> {
    const folder = this.folderOf(name)
    const hasDraft =
      (await this.hasDrafts()) &&
      (await unlessDenied(look(this.documentOf(name, 'draft')))) !== undefined
    const none = { name, isThere: true, versions: [], hasDraft, files: new Set<string>() }
    const closed = (why: string) => ({ ...none, closed: `"${name}" is not opened. ${why}` })
    try {
      const there = await look(folder)
      if (!there) return { ...none, isThere: false }
      if (there.isSymbolicLink()) {
        return closed(`"${folder}" ${IS_A_LINK} Put the folder itself in the place of the link.`)
      }
      const files = new Set(await namesIn(folder))
      return { ...none, files, versions: await this.versionsIn(name, files) }
    } catch (error) {
      if (isDenied(error)) return closed(`${notRead(folder, error)}.`)
      throw error
    }
  }

  private async versionsIn(name: string, files: ReadonlySet<string>): Promise<number[]> {
    const versions: number[] = []
    for (const file of files) {
      const number = /^@([1-9]\d{0,5})\.json$/.exec(restOf(file, name))?.[1]
      if (number === undefined) continue
      const version = Number(number)
      // Where a disk has no hard links a document is there before all that is in it. Its number is held then.
      const isHeld = files.has(markOf(versionName(name, version)))
      if (!isHeld || !(await isCutOff(this.documentOf(name, version)))) versions.push(version)
    }
    return versions.sort((a, b) => a - b)
  }

  async names(): Promise<readonly string[]> {
    const files = (await this.hasDrafts()) ? await unlessDenied(namesIn(this.drafts)) : undefined
    const drafts = files?.flatMap((file) => /^(.+)@draft\.json$/su.exec(file)?.[1] ?? []) ?? []
    return [...(await namesIn(this.folder)), ...drafts]
      .filter((name) => readWorkName(name).name === name)
      .sort()
  }

  /**
   * Whether the versions on a shelf are of this title. Where none of them can
   * be read, it is somebody else's.
   */
  async isOf({ name, versions }: DiskShelf, its: Titled): Promise<boolean> {
    for (const version of versions) {
      const there = await readVersion(this.documentOf(name, version))
      if (typeof there !== 'string') return isSameTitle(there, its)
    }
    return false
  }

  /**
   * The turn of the name under which a title has its versions, or the first
   * where it has none. A name before that one can be free again by now, and
   * with the next version there they would be in two folders.
   */
  async turnOf(its: Titled): Promise<number> {
    const names = new Set(await unlessDenied(namesIn(this.folder)))
    for (let turn = 1; turn <= MOST_TURNS; turn += 1) {
      const name = nameInTurn(its, turn)
      if (names.has(name) && (await this.isOf(await this.at(name), its))) return turn
    }
    return 1
  }

  /**
   * Where the files of a version are: its document, and those of its sounds, its
   * notes and its picture that are among `files`.
   */
  filesOf(
    name: string,
    version: number,
    variations: number,
    files: ReadonlySet<string>,
  ): WorkFiles {
    const full = versionName(name, version)
    const path = (file: string) => join(this.folderOf(name), file)
    const variationOf = (file: string) =>
      Number(/-([1-9]\d*)\.wav$/.exec(restOf(file, full))?.[1] ?? 1)
    const sounds = [...files]
      .filter((file) => variationOf(file) <= variations)
      .filter((file) => file === full + soundEnd(variationOf(file), variations))
      .sort((a, b) => variationOf(a) - variationOf(b))
    return {
      audio: sounds.map(path),
      ...(files.has(`${full}.mid`) ? { midi: path(`${full}.mid`) } : {}),
      ...(files.has(`${full}.png`) ? { picture: path(`${full}.png`) } : {}),
      document: path(`${full}.json`),
    }
  }
}
