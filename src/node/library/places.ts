// Where things lie on a person's computer: the library's own folder, and the
// folders that other programs are known to keep sounds in. Nothing here looks
// into one of those. One that is there is offered to the person, who says
// whether it is to be read.

import { readdirSync, statSync } from 'node:fs'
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

/** A folder that another program keeps sounds in, and whether it is there. */
export interface KnownFolder {
  /** What a person knows it by. */
  readonly name: string
  readonly path: string
  readonly there: boolean
}

type Named = readonly [name: string, path: string]

/** Where they lie when nobody told the program otherwise, where `~` is the person's home. */
const KNOWN: Partial<Record<NodeJS.Platform, readonly Named[]>> = {
  darwin: [
    ['Splice', '~/Splice'],
    ["Live's User Library", '~/Music/Ableton/User Library'],
    ['Packs of Live', '~/Music/Ableton/Factory Packs'],
    ['Logic Pro Library', '~/Music/Logic Pro Library.bundle'],
    ['Sounds and instruments of Logic', '/Library/Application Support/Logic'],
    ['Sounds and instruments of GarageBand', '/Library/Application Support/GarageBand'],
    ['Apple Loops', '/Library/Audio/Apple Loops/Apple'],
    ['Apple Loops of your own', '~/Library/Audio/Apple Loops'],
    ["Instruments of your own for Logic's sampler", '~/Music/Audio Music Apps/Sampler Instruments'],
  ],
  win32: [
    ['Splice', '~\\Documents\\Splice'],
    ["Live's User Library", '~\\Documents\\Ableton\\User Library'],
    ['Packs of Live', '~\\Documents\\Ableton\\Factory Packs'],
  ],
}

/** Where Live is installed, what it is called there, and where in it the library lies that comes with it. */
const LIVE: Partial<
  Record<
    NodeJS.Platform,
    { readonly among: string; readonly called: RegExp; readonly library: string }
  >
> = {
  darwin: {
    among: '/Applications',
    called: /^Ableton (Live \d.*)\.app$/,
    library: 'Contents/App-Resources/Core Library',
  },
  win32: {
    among: 'C:\\ProgramData\\Ableton',
    called: /^(Live \d.*)$/,
    library: 'Resources\\Core Library',
  },
}

/** The library in each Live that is installed. Several editions and versions can be, side by side. */
function inEachLive(computer: Computer): Named[] {
  const live = LIVE[computer.platform]
  if (live === undefined) return []
  const { among, called, library } = live
  return namesIn(among).flatMap((program): Named[] => {
    const edition = called.exec(program)?.[1]
    if (edition === undefined) return []
    const path = pathsOf(computer).join(among, program, library)
    return [[`Core Library of Ableton ${edition}`, path]]
  })
}

/** The names in a folder, and none where it is not there. */
function namesIn(path: string): string[] {
  try {
    return readdirSync(path)
  } catch {
    return []
  }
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
 * The folders in which other programs keep the sounds and the instruments that a
 * person has. It is asked whether each is there, and nothing of what is in it.
 */
export function knownFolders(computer = thisComputer()): KnownFolder[] {
  const all = [...(KNOWN[computer.platform] ?? []), ...inEachLive(computer)]
  return all.map(([name, where]) => {
    const path = wholePath(where, computer)
    return { name, path, there: isFolder(path) }
  })
}
