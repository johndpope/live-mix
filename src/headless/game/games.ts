// What a bake needs of where it runs: a folder for the sound of each game,
// and something that packs sound. A bake knows nothing of a disk or of another
// program. A computer fills this in with folders and ffmpeg, and a test with
// what it holds in memory.

/** What the longer sounds of a game can be packed as. */
export type PackedFormat = 'opus' | 'mp3'

/** Packs a whole WAV file as another kind. It rejects with a sentence that says why it could not. */
export type Encode = (
  wav: Uint8Array,
  options: {
    readonly format: PackedFormat
    /** How many kilobits a second of it takes. */
    readonly kbps: number
    readonly signal?: AbortSignal
  },
) => Promise<Uint8Array>

/** Where the sound of games is written to. */
export interface Games {
  /** The folder of a game by its name, as `nameOfTitle` makes one. It is there once a file is written to it. */
  readonly folder: (name: string) => GameFolder
  /** Absent where nothing packs sound. */
  readonly encode?: Encode
}

/** The folder of one game. A file in it is known by its place there, such as `sounds/door.wav`. */
export interface GameFolder {
  /** Its whole path, for a person to open. */
  readonly path: string
  /**
   * Has it for one bake alone until that lets go of it, or says who is at it.
   * Two at once would each go by a record that the other writes over.
   */
  readonly hold: () => Promise<
    { readonly release: () => Promise<void> } | { readonly wrong: string }
  >
  /** All that lies in it. */
  readonly files: () => Promise<readonly string[]>
  /** What is in one of them, as a text. */
  readonly read: (file: string) => Promise<string>
  /** Writes a file whole or not at all, in the place of the one that is there. */
  readonly write: (file: string, content: string | Uint8Array) => Promise<void>
  /** Takes a file away, and answers how many bytes it had. What is no file is left, and answered with undefined. */
  readonly remove: (file: string) => Promise<number | undefined>
}
