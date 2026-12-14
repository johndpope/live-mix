// Where things lie on a person's computer: the library's own folder, and the
// folders that other programs are known to save sounds in. Nothing here looks
// into a folder. One that is known is offered to the person, who says whether
// it is to be read.

import { statSync } from 'node:fs'
import { homedir } from 'node:os'
import { posix, win32, type PlatformPath } from 'node:path'

/** Whose computer it is, and of what kind. */
export interface Computer {
  /** The person's home folder. */
  readonly home: string
  readonly platform: NodeJS.Platform
}

/** The computer this runs on. */
export function thisComputer(): Computer {
  return { home: homedir(), platform: process.platform }
}

/** How paths are written on a computer. */
export function pathsOf({ platform }: Computer): PlatformPath {
  return platform === 'win32' ? win32 : posix
}

/**
 * The whole path of a folder as a person writes it, where `~` is their home.
 * What is typed into a chat or a settings file has been over no shell that
 * would have put the home in its place.
 */
export function wholePath(folder: string, computer = thisComputer()): string {
  const paths = pathsOf(computer)
  const named = folder.replace(/^~(?=$|[\\/])/, () => computer.home)
  // To Windows a drive with no slash is the folder on it that this program is in.
  return paths.resolve(paths === win32 && /^[a-z]:$/i.test(named) ? `${named}\\` : named)
}

/**
 * The folder live-mix keeps its own files in: what `LIVE_MIX_HOME` names, or
 * `~/.live-mix`. The library is in `library` under it.
 */
export function home(env: NodeJS.ProcessEnv = process.env): string {
  const named = env.LIVE_MIX_HOME
  return wholePath(named === undefined || named === '' ? '~/.live-mix' : named)
}

/** A folder that another program saves sounds in, and whether it is there. */
export interface KnownFolder {
  readonly name: string
  readonly path: string
  readonly there: boolean
}

/** Whether a folder is there. One that cannot be asked about is of no more use than none. */
function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory()
  } catch {
    return false
  }
}

/**
 * Where the desktop app of a sample service saves what a person downloads, when
 * nobody told it otherwise. It is asked whether the folder is there, and nothing
 * of what is in it.
 */
export function knownFolders(computer = thisComputer()): KnownFolder[] {
  const under: Partial<Record<NodeJS.Platform, string[]>> = {
    darwin: ['Splice'],
    win32: ['Documents', 'Splice'],
  }
  const parts = under[computer.platform]
  if (parts === undefined) return []
  const path = pathsOf(computer).join(computer.home, ...parts)
  return [{ name: 'Splice', path, there: isFolder(path) }]
}
