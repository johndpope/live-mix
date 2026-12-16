/**
 * `@kieranklaassen/live-mix/library` — a person's own sounds. A file is read,
 * listened to and told apart: a kick or a pad, a hit or a loop, its note, key
 * and tempo, and how sure each of these is. What was found is kept with what
 * people say of it, and is found again by words.
 *
 * It works on bytes and plain data alone. A page hands in the files a person
 * dropped on it; in Node, `@kieranklaassen/live-mix/node` scans their folders.
 *
 * @module live-mix/library
 */

export {
  decodeSound,
  readSoundHeader,
  sniffSound,
  SoundFileError,
  type SoundFileReason,
} from './decode'
export { type LibraryCorrections, type LibraryIndex, soundId } from './entry'
export { fitLoop, type FitPlan, type LoopFacts, planFit } from './fit'
export { HEARING_VERSION, hearSound } from './hear'
export { type FoundSound, type LibraryCounts, SoundLibrary, UNREADABLE } from './library'
export { type SearchHit, type SearchResult, type SoundQuery } from './search'
export {
  INSTRUMENT_FILES,
  type InstrumentFileKind,
  type InstrumentHost,
  type MadeInstrument,
  type NamedSound,
  type NamedStretch,
} from './instrument-host'
export { readInstrumentFile } from './instrument-file'
export { type FolderFile } from './sets'
export {
  type Correction,
  type DecodedSound,
  type Fact,
  type FactSource,
  type FileFacts,
  type Heard,
  type HeardSound,
  type InstrumentZone,
  type LibraryEntry,
  type LibraryInstrument,
  type LibrarySound,
  SOUND_FAMILIES,
  type SoundFamily,
  type SoundFormat,
  type SoundGroup,
  type SoundHeader,
  type SoundKey,
  type SoundPlace,
  type SoundStretch,
} from './types'
