// What the tools stand on. They know how a piece is written and what is said
// about it, and nothing of where they run: a server on a person's computer, an
// app in a browser and a test each hand them one of these.

import { type PlanarAudio } from '../../core/render/encode'
import { type HeardFile } from '../../library/hear-file'
import { type Games } from '../game/games'
import { type Workers } from '../jobs'
import { type HeldRenders } from '../piece'
import { type FetchSounds, type KnownSounds, type ToolLibrary } from './library'
import { type Making } from './making'
import { type Records } from './records'
import { type Works } from './works'

/** How a file is read: all of it, unless a stretch is asked for. */
export interface FileRun {
  /** Where the stretch begins and where it ends, in seconds. One that goes on past the end of the file stops there. */
  readonly from?: number
  readonly to?: number
  /** Ends the reading. */
  readonly signal?: AbortSignal
}

/** What was read of a file. */
export interface FileAudio extends PlanarAudio {
  /** How long all of the file is, in seconds, where only the stretch of it that was asked for was read. */
  readonly wholeSeconds?: number
}

/** What lies in a folder, and not in the folders inside it, by name. */
export interface InFolder {
  /** The files that have a sound in them, as far as their names tell. */
  readonly sounds: readonly string[]
  readonly folders: readonly string[]
  /** How many more folders are in it, where only those are in `folders` that lead to a sound file. */
  readonly others?: number
  /** How many of those others were not looked into to the end, so that one can lie in them all the same. */
  readonly unseen?: number
}

export interface ToolHost {
  /** Who renders and measures. */
  readonly workers: Workers
  /** The renders of parts that are held, so that a change makes into sound only what it changed. */
  readonly held: HeldRenders
  /** What was made, by name. */
  readonly works: Works
  /** What is being made now. */
  readonly making: Making
  /** The version of live-mix, for works that outlive the program. Absent where none do. */
  readonly liveMix?: string
  /**
   * What a person said, what they do not want again and what they want a piece
   * read beside, kept from one day to the next. Absent where none of it is.
   */
  readonly records?: Records
  /**
   * Reads a sound file from where a call says it is, or a stretch of one, which
   * can be longer than a sound can be. It rejects with a sentence that says what
   * is wrong with it. Absent where there are no files.
   */
  readonly openFile?: (place: string, run?: FileRun) => Promise<FileAudio>
  /** Hears what is in such a file, as a library does. There wherever `openFile` is. */
  readonly hearFile?: (place: string, run?: Pick<FileRun, 'signal'>) => Promise<HeardFile>
  /** Tells what lies in a folder that a call names by its place. Undefined where that is no folder. Absent where there are no files. */
  readonly openFolder?: (place: string) => Promise<InFolder | undefined>
  /** The whole of a place as a call writes it, by which two ways to write one are known for the same. Nothing is opened for that. Absent where a place is written in one way alone. */
  readonly wholePlace?: (place: string) => string
  /** A person's own sounds. Absent where none are kept. */
  readonly library?: ToolLibrary
  /** The folders on this computer that other programs are known to keep sounds in. Only those that are there. */
  readonly knownFolders?: () => readonly KnownSounds[]
  /** Gets sounds from a link. Absent where nothing goes to the network. */
  readonly fetchSounds?: FetchSounds
  /** Where the sound of a game is written for it to ship. Absent where nothing is written to a disk. */
  readonly games?: Games
}
