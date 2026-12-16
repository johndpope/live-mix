// The one gate that everything out of an archive goes through. An archive is a
// stranger's word on what to write and where, so this writes plain files and
// folders inside one folder that was empty before, and nothing else. What it
// leaves out is said, and what there is too much of ends the work.
//
// The disk itself tells whether a name is taken: a file is only ever made anew.
// That holds where "Kick" and "kick" are one name too, and since no link is ever
// made, no name can lead anywhere but down.

import { lstat, mkdir, open, readdir, realpath, rename, rmdir } from 'node:fs/promises'
import { basename, join, sep } from 'node:path'

import { cleaned } from '../../../library/words'
import { type Pieces } from './bytes'
import { codeOf } from './error'

/** The most that is taken out of an archive. */
export interface Limits {
  /** Bytes, counted as they are written and not as the archive says. */
  readonly mostBytes: number
  /** Files, with folders and what is left out among them. */
  readonly mostFiles: number
}

/** What came out of an archive. */
export interface Unpacked {
  readonly files: number
  readonly bytes: number
  /** A sentence for everything that was left out, with its name and why. */
  readonly left: string[]
}

/** What the disk answers when it cannot have a name, and what that means. Others end the work. */
const REFUSED_BY_THE_DISK: Readonly<Record<string, string | undefined>> = {
  EEXIST: 'something else has that name already',
  // A drive that is made for several systems takes none of the signs that Windows does not.
  EINVAL: 'this disk takes nothing of that name',
  ENAMETOOLONG: 'its name is too long for this disk',
}

/** No disk takes a path of more letters than this. */
const LONGEST_PATH = 2 ** 15

// On Windows a colon names a drive or a hidden part of a file, and the other signs
// stand for several files. No name there has a line break in it, or any other sign
// that comes before the space. The words are devices under any ending.
const NOT_ON_WINDOWS = /[<>:"|?*]|[^ -\uffff]|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i

/**
 * The parts of a name inside an archive, or a word on why there can be no file
 * of that name. Programs on Windows put a backslash between the parts.
 */
export function readName(name: string, platform = process.platform): string[] | string {
  if (name.length > LONGEST_PATH) return 'its name is longer than any disk takes'
  if (name.includes('\0')) return 'its name holds a byte that no name can have'
  if (/^[/\\]/.test(name)) return 'its name is an absolute path'
  if (/^[a-z]:/i.test(name)) return 'its name begins with a drive letter'
  const parts = name.split(/[/\\]/).filter((part) => part !== '' && part !== '.')
  if (parts.includes('..')) return 'its name leads out of its folder'
  if (platform === 'win32' && parts.some((part) => NOT_ON_WINDOWS.test(part))) {
    return 'Windows takes no file of that name'
  }
  return parts
}

/** Why something is left out that is no file and no folder, by the mode that Unix gives it. */
export function noFile(mode: number): string | undefined {
  switch (mode & 0xf000) {
    case 0x1000:
      return 'it is a pipe'
    case 0x2000:
    case 0x6000:
      return 'it is a device'
    case 0xa000:
      return 'it is a symbolic link'
    case 0xc000:
      return 'it is a socket'
    default:
      return undefined
  }
}

/** An amount of bytes as a person says it. */
function inWords(bytes: number): string {
  const [unit, size] = bytes < 2 ** 30 ? ['MB', 2 ** 20] : ['GB', 2 ** 30]
  return bytes < 2 ** 20
    ? `${bytes.toLocaleString('en-US')} bytes`
    : `${Number((bytes / size).toFixed(1)).toLocaleString('en-US')} ${unit}`
}

/** A folder that is there, with those in it by their names. */
type Folder = Map<string, Folder>

/** A folder that an archive is unpacked into. */
export class Place {
  private files = 0
  private bytes = 0
  /** Files, folders and what was left out, together. */
  private entries = 0
  private readonly left: string[] = []
  /**
   * The folders that are there. One is looked for part by part: a name can have
   * thousands, and an archive can have such a name for every file.
   */
  private readonly top: Folder = new Map()

  private constructor(
    private readonly into: string,
    readonly limits: Limits,
  ) {}

  /** Takes a folder that is empty, or makes it. */
  static async open(into: string, limits: Limits): Promise<Place> {
    const name = `The folder "${basename(into)}" to unpack into`
    try {
      await mkdir(into, { recursive: true })
    } catch (error) {
      if (codeOf(error) === 'EEXIST') throw new Error(`${name} is a file. Name a new folder.`)
      throw error
    }
    if ((await readdir(into)).length > 0) {
      throw new Error(`${name} is not empty. Name a new folder or an empty one.`)
    }
    return new Place(await realpath(into), limits)
  }

  /** Makes a folder. */
  async folder(name: string): Promise<void> {
    const parts = this.partsOf(name)
    // A name with no parts is the folder that everything goes into.
    if (parts) await this.make(name, parts)
  }

  /** Writes a file with what `pieces` holds. When the file is left out nothing is asked of them. */
  async file(name: string, pieces: Pieces): Promise<void> {
    const parts = this.partsOf(name)
    if (!parts) return
    if (parts.length === 0) {
      this.leave(name, 'it has no name')
      return
    }
    if (!(await this.make(name, parts.slice(0, -1)))) return
    this.refuseMoreThan(this.entries + 1)
    const file = await this.orSay(name, () => open(join(this.into, ...parts), 'wx', 0o644))
    if (!file) return
    this.entries += 1
    try {
      for await (const piece of pieces) {
        this.bytes += piece.length
        this.refuseOver(this.bytes)
        await file.appendFile(piece)
      }
    } finally {
      await file.close()
    }
    this.files += 1
  }

  /** Refuses an archive that has `bytes` in it, if that is too much. */
  refuseOver(bytes: number): void {
    const { mostBytes } = this.limits
    if (bytes <= mostBytes) return
    throw new Error(
      `This archive holds more than ${inWords(mostBytes)} once it is unpacked, ` +
        'and that is the most that is taken out of it.',
    )
  }

  /** Refuses an archive that has `count` files in it, if those are too many. */
  refuseMoreThan(count: number): void {
    const { mostFiles } = this.limits
    if (count <= mostFiles) return
    throw new Error(
      `This archive holds more than ${mostFiles.toLocaleString('en-US')} files and folders, ` +
        'and that is the most that is taken out of it.',
    )
  }

  /** What came out. With `dropTop`, what is in a folder that everything is in takes its place. */
  async finish(dropTop = false): Promise<Unpacked> {
    if (dropTop) await this.dropTop()
    const { files, bytes, left } = this
    return { files, bytes, left }
  }

  /** Leaves something out, and keeps a sentence on why. */
  leave(name: string, why: string): void {
    this.refuseMoreThan(this.entries + 1)
    this.entries += 1
    this.left.push(`"${cleaned(name, 100)}" was left out: ${why}.`)
  }

  private partsOf(name: string): string[] | undefined {
    const parts = readName(name)
    if (typeof parts !== 'string') return parts
    this.leave(name, parts)
    return undefined
  }

  /**
   * Makes the folders of `parts`, each inside the one before, and answers
   * whether they are there. It goes down from the top, so that a name of
   * thousands of folders ends where the disk takes no more.
   */
  private async make(name: string, parts: readonly string[]): Promise<boolean> {
    let folder = this.top
    let path = this.into
    for (const part of parts) {
      path += sep + part
      const inside = folder.get(part) ?? (await this.orSay(name, () => this.makeOne(path)))
      if (!inside) return false
      folder.set(part, inside)
      folder = inside
    }
    return true
  }

  /** Makes the folder at `path`, where one can be already that has the same name to the disk. */
  private async makeOne(path: string): Promise<Folder> {
    this.refuseMoreThan(this.entries + 1)
    try {
      await mkdir(path, 0o755)
      this.entries += 1
    } catch (error) {
      if (codeOf(error) !== 'EEXIST' || !(await lstat(path)).isDirectory()) throw error
    }
    return new Map()
  }

  /** Does `work`, and leaves `name` out when the disk cannot have it. */
  private async orSay<T>(name: string, work: () => Promise<T>): Promise<T | undefined> {
    try {
      return await work()
    } catch (error) {
      const why = REFUSED_BY_THE_DISK[codeOf(error)]
      if (why === undefined) throw error
      this.leave(name, why)
      return undefined
    }
  }

  private async dropTop(): Promise<void> {
    const [top, ...others] = await readdir(this.into)
    if (top === undefined || others.length > 0) return
    if (!(await lstat(join(this.into, top))).isDirectory()) return
    const inside = await readdir(join(this.into, top))
    // Something in the folder can have its name, so it makes way under one that nothing in it has.
    let aside = 'top'
    while (inside.some((name) => name.toLowerCase() === aside)) aside += '-'
    await rename(join(this.into, top), join(this.into, aside))
    for (const name of inside) {
      await rename(join(this.into, aside, name), join(this.into, name))
    }
    await rmdir(join(this.into, aside))
  }
}
