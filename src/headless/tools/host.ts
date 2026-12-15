// What the tools stand on. They know how a piece is written and what is said
// about it, and nothing of where they run: a server on a person's computer, an
// app in a browser and a test each hand them one of these.

import { type PlanarAudio } from '../../core/render/encode'
import { type HeardFile } from '../../library/hear-file'
import { type Workers } from '../jobs'
import { type HeldRenders } from '../piece'
import { type FetchSounds, type KnownSounds, type ToolLibrary } from './library'
import { type Making } from './making'
import { type Records } from './records'
import { type Works } from './works'

export interface ToolHost {
  /** Who renders and measures. */
  readonly workers: Workers
  /** The renders of parts that are held, so that a change makes into sound only what it changed. */
  readonly held: HeldRenders
  /** What was made, by name. */
  readonly works: Works
  /** What is being made now. */
  readonly making: Making
  /**
   * What a person said, what they do not want again and what they want a piece
   * read beside, kept from one day to the next. Absent where none of it is.
   */
  readonly records?: Records
  /**
   * Reads a sound file from where a call says it is. It rejects with a
   * sentence that says what is wrong with it. Absent where there are no files.
   */
  readonly openFile?: (place: string) => Promise<PlanarAudio>
  /** Hears what is in such a file, as a library does. There wherever `openFile` is. */
  readonly hearFile?: (place: string) => Promise<HeardFile>
  /** A person's own sounds. Absent where none are kept. */
  readonly library?: ToolLibrary
  /** The folders on this computer that other programs are known to keep sounds in. Only those that are there. */
  readonly knownFolders?: () => readonly KnownSounds[]
  /** Gets sounds from a link. Absent where nothing goes to the network. */
  readonly fetchSounds?: FetchSounds
}
