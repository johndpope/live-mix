// The files that say how sounds fit together into an instrument, and who opens
// them. A reader of such a file works on its text or its bytes alone. Whoever
// runs it looks for what the file names, and decides what may be opened.

import { type LibraryInstrument, type LibrarySound, type SoundStretch } from './types'

/** The files of instruments by how their names end, and as what each is handed to its reader. */
export const INSTRUMENT_FILES = {
  sfz: 'text',
  dspreset: 'text',
  /** Racks and presets of Live: a text packed with gzip. It is handed over unpacked. */
  adg: 'packed text',
  adv: 'packed text',
  /** Instruments of the sampler that is in Logic and in GarageBand. */
  exs: 'bytes',
} as const

export type InstrumentFileKind = keyof typeof INSTRUMENT_FILES

/**
 * A sound as the file of an instrument names it. Programs write down different
 * things of where a sound lay when the instrument was saved, and sounds move.
 * So all that is written is handed on, and whoever opens files looks for the
 * sound wherever it can be by now.
 */
export interface NamedSound {
  /** What its file is called, with its ending. One with an id is called by the name that stands beside that. */
  readonly name: string
  /**
   * The sound of the library that it is, where the file has that in place of a
   * path. Nothing else of it is looked at then, and it can lie anywhere.
   */
  readonly id?: string
  /** Its path from the folder that the instrument's own file lies in. */
  readonly beside?: string
  /** Its path from the top of a library or a pack, wherever that lies now. */
  readonly within?: string
  /** What that library or pack is called. */
  readonly pack?: string
  /** Its whole path on the computer where the instrument was saved. */
  readonly whole?: string
  /** What tells two files of one name apart: the size of the file, and what its start says. */
  readonly bytes?: number
  readonly frames?: number
  readonly sampleRate?: number
}

/** A part of a file that an instrument plays as a sound of its own. */
export interface NamedStretch extends SoundStretch {
  /** What the instrument's file calls it, where it does. */
  readonly name?: string
}

/** Who opens files for `readInstrumentFile`. Nothing in a reader works out where a path leads. */
export interface InstrumentHost {
  /** The text of a file that an sfz file includes, by its path as it was written there. */
  include(path: string): Promise<string | undefined>
  /**
   * The sound that a file names, or undefined for one that is nowhere. With a
   * stretch it is that part of the file alone, which was read and heard as if it
   * were a file. So its frames count from where the stretch begins.
   */
  sound(named: NamedSound, stretch?: NamedStretch): Promise<LibrarySound | undefined>
}

/**
 * What an instrument's file comes to: an instrument, or the reason why it makes
 * none. `without` is said of a file that is in order and plays no recordings,
 * such as the preset of a synthesizer: what it is, in a few words.
 */
export type MadeInstrument =
  LibraryInstrument | { readonly refused: string } | { readonly without: string }
