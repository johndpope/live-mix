// A person's own sounds, as the tools work with them. Who keeps them, and
// where, is the host's: on a computer it is the `DiskLibrary` of
// `live-mix/node`, which these types are cut to.

import { type SearchResult, type SoundQuery } from '../../library/search'
import {
  type Correction,
  type LibraryEntry,
  type LibraryInstrument,
  type SoundFamily,
  type SoundPlace,
} from '../../library/types'
import { type Shelf } from '../piece'

/** How far it is with the files of a folder that were not read yet. */
export interface LibraryScan {
  /** The whole path of the folder. */
  readonly folder: string
  /** `waiting` is said of files that this program is not reading: another one is at it, or it was broken off. */
  readonly doing: 'listing' | 'reading' | 'waiting'
  readonly done: number
  /** 0 for as long as nobody knows. */
  readonly total: number
}

/** How much there is in a folder. */
export interface LibraryCounts {
  readonly sounds: number
  /** How many of the sounds go round. */
  readonly loops: number
  readonly families: Readonly<Partial<Record<SoundFamily, number>>>
  readonly instruments: number
  /** How many were in it once and whose files are not there now. */
  readonly away: number
}

/** A folder that was named, as it is now. */
export interface LibraryFolder extends LibraryCounts {
  /** What the places of its sounds have it by. */
  readonly id: string
  readonly path: string
  readonly name: string
  readonly there: boolean
  /** When it was last looked through to its end, in milliseconds since 1970. Null when it never was. */
  readonly lookedMs: number | null
  readonly scanning: boolean
  /** How many of its files wait to be read. */
  readonly waiting: number
  /** How many of its files an older version has read, and about how many seconds it takes to read them again. Left out where there are none. */
  readonly older?: { readonly files: number; readonly seconds: number }
}

/** A folder that was named, by where it is and how far it was read alone. It is `there` as it was when it was looked for last. */
export type LibraryRoot = Omit<LibraryFolder, keyof LibraryCounts | 'older'>

/** What looking through a folder came to. */
export interface LibraryFound extends LibraryCounts {
  readonly folder: string
  /** How many files were known already and have not changed, and how many were read. */
  readonly known: number
  readonly read: number
  /** How many of those that were read have not changed either: an older version had read them. */
  readonly again?: number
  /** How many of them were read before and were changed since. */
  readonly changed?: number
  /** How many are instruments whose own files were not changed, and a file that they are made of was, or came or went. */
  readonly anew?: number
  /** What was passed over, with the reason in a sentence and the first few of each kind. */
  readonly passed: readonly {
    /** These are in the library, and only what they name outside of the folder is not. */
    readonly isIn?: boolean
    readonly count: number
    readonly said: string
    readonly examples: readonly {
      readonly path: string
      readonly said?: string
      readonly names?: string
    }[]
  }[]
  readonly seconds: number
}

export interface ToolLibrary extends Shelf {
  /**
   * Takes in what other programs have written since. `folders`, `roots`, `get`,
   * `rejected`, `allowed` and `credit` answer by what was known the last time,
   * so a call asks this first.
   */
  refresh(): Promise<void>
  /** The folders that were named, in that order. */
  folders(): readonly LibraryFolder[]
  /**
   * The same folders with no word of what is in them. That takes a look at every
   * sound there is, and most calls only want to know where one lies, or whether
   * one is being read. Absent where the other takes no time.
   */
  roots?(): readonly LibraryRoot[]
  /**
   * Those of them that an older version has read, each only once for as long as
   * the program runs: whoever asks again is told of none. `among` has the ids of
   * those that are asked for, where that is not all of them.
   */
  newlyOlder?(among?: ReadonlySet<string>): readonly LibraryFolder[]
  /** The entries that come nearest to what is asked for, the best first, and how far it is with what was not read yet. */
  search(query: SoundQuery): Promise<SearchResult & { readonly scan?: LibraryScan }>
  /**
   * The entries that are not to be used again, as somebody said. A search has
   * them too. Absent for one that does not tell of them, and then what is kept
   * beside it counts alone.
   */
  rejected?(): readonly LibraryEntry[]
  /**
   * What a person said can be used, mostly of something that had been turned down.
   * No model turns that down with what plays it. Absent for one that does not tell.
   */
  allowed?(): readonly LibraryEntry[]
  /**
   * The id of the sound at a place, where its file was read and has not changed
   * since. By that a stretch of a recording is known to be of it. Absent for one
   * that does not tell, and then a stretch goes by itself alone.
   */
  known?(place: SoundPlace): string | undefined
  /** Says what an entry is, from then on and wherever its file goes. Answers with it as it is now. */
  correct(id: string, correction: Correction): Promise<LibraryEntry | undefined>
  /** Names a folder and reads what is in it. One that is named already is looked through again. */
  add(
    folder: string,
    run?: {
      readonly onProgress?: (scan: LibraryScan) => void
      readonly signal?: AbortSignal
    },
  ): Promise<LibraryFound>
  /** Takes a folder out with all that is in it alone. Its files stay. */
  forget(folder: string): Promise<void>
  /** The instruments that are made here. A library that keeps none has no such thing. */
  readonly instruments?: OwnInstruments
}

/**
 * All that a library has, or all of one kind. One that cannot be opened is in the
 * way of nothing: that is said where something is looked for in it.
 */
export const entriesIn = (
  library: ToolLibrary,
  type?: LibraryEntry['type'],
): Promise<readonly LibraryEntry[]> =>
  library.search({ ...(type && { type }), limit: Infinity }).then(
    ({ hits }) => hits.map(({ entry }) => entry),
    () => [],
  )

/** A version of an instrument that was made here, or why nothing of it can be played. */
export type OwnVersion = {
  readonly name: string
  readonly version: number
} & ({ readonly entry: LibraryInstrument } | { readonly wrong: string })

/** What a name leads to among them. It can end with a version that there is none of. */
export type FoundOwn = OwnVersion | { readonly wrong: string }

/** What became of one that was to be kept: the version that it is now. */
export interface KeptVersion {
  readonly name: string
  readonly version: number
  /** Whether it was written just now. */
  readonly isNew: boolean
  /** The newest version that there was before one that was written. */
  readonly before?: number
  /** Nothing was kept. This is a version that somebody made since the one that was changed. */
  readonly isOvertaken?: boolean
}

/** The instruments that are made here: each version is a file of its own, which is never written over. */
export interface OwnInstruments {
  /** The folder that the files are in. */
  readonly folder: string
  /**
   * The newest version of a name, or the one that it ends with, as `attic
   * machine@2` does. Undefined where nothing of that name was made here. It
   * answers by what was known the last time.
   */
  named(name: string): FoundOwn | undefined
  /**
   * The version that an entry of the library is, by the id of that, whatever
   * somebody calls it since. Undefined for all that was not made here.
   */
  byId(id: string): Extract<OwnVersion, { readonly entry: unknown }> | undefined
  /** The text of the file of a version. */
  text(its: Pick<OwnVersion, 'name' | 'version'>): Promise<string>
  /**
   * Keeps what `text` gives for the next version, by what that is called:
   * `attic machine@3`. Where the newest one says the same, that is what is
   * answered, and nothing is written. A name that no file can have is made into
   * one that it can, and the answer has it. A change is made to the version
   * `after`: where there is a newer one by now, that is answered, and nothing
   * is written.
   */
  keep(name: string, text: (called: string) => string, after?: number): Promise<KeptVersion>
}

/** The folders that were named to a library, for whoever does not ask how much is in them. */
export const namedFolders = (library: ToolLibrary | undefined): readonly LibraryRoot[] =>
  library?.roots?.() ?? library?.folders() ?? []

/** What a link leads to, and what was read of it where the link was found. */
export interface FetchOrder {
  readonly link: string
  /** What to call it. */
  readonly name: string
  /** Whether it is an archive with a whole library in it. Otherwise it is one sound. */
  readonly library: boolean
  /** Where its makers publish it. */
  readonly page?: string
  /** What its makers want said wherever it is heard. */
  readonly credit?: string
}

/** What came of it, kept in a folder that belongs to nothing but what was fetched. */
export interface FetchedSounds {
  /** The folder to name to the library, which can have more in it that was fetched before. */
  readonly folder: string
  /** The file of one sound. */
  readonly file?: string
  readonly bytes: number
  /** What was left out of an archive, each with its reason. */
  readonly left: readonly string[]
}

/** Gets what a link leads to. It rejects with a sentence for the person, which does not repeat the link. */
export type FetchSounds = (
  order: FetchOrder,
  run?: {
    /** Hears how far it is, 0 to 1, and in a few words. */
    readonly onProgress?: (done: number, said: string) => void
    readonly signal?: AbortSignal
  },
) => Promise<FetchedSounds>

/** A folder that another program keeps sounds in. */
export interface KnownSounds {
  /** What a person calls it. */
  readonly name: string
  readonly path: string
}

/** What an instrument plays, each once. */
export const playedBy = ({ zones }: LibraryInstrument): readonly string[] => [
  ...new Set(zones.map(({ sound }) => sound)),
]
