// What the tools stand on. They know how a piece is written and what is said
// about it, and nothing of where they run: a server on a person's computer, an
// app in a browser and a test each hand them one of these.

import { type PlanarAudio } from '../../core/render/encode'
import { type Workers } from '../jobs'
import { type HeldRenders, type SoundFinder } from '../piece'
import { type Making } from './making'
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
  /** Finds the sounds that a piece names. Absent where there are none but those of the bank. */
  readonly finder?: SoundFinder
  /**
   * Reads a sound file from where a call says it is. It rejects with a
   * sentence that says what is wrong with it. Absent where there are no files.
   */
  readonly openFile?: (place: string) => Promise<PlanarAudio>
}
