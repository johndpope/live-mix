/**
 * `@kieranklaassen/live-mix/headless` — the engine with no browser: a piece of
 * music written as a document, a recipe of a sound effect, a score or a patch
 * to samples, the same ones every time, with a report on what came out and its
 * notes as text and as a MIDI file. And the tools with which a model makes and
 * measures all of it.
 *
 * Nothing here needs Node either. In Node, import
 * `@kieranklaassen/live-mix/node` as well: it reads the library's own files
 * from disk, where `fetch` cannot.
 *
 * @module live-mix/headless
 */

export {
  asAudioContext,
  HeadlessBuffer,
  HeadlessContext,
  type HeadlessContextOptions,
} from './context'
export {
  bankByWords,
  CATALOGUE_FAMILIES,
  type CatalogueControl,
  type CatalogueDescription,
  catalogueEntries,
  type CatalogueEntry,
  type CatalogueFacts,
  type CatalogueFamily,
  type CatalogueFound,
  type CatalogueHit,
  type CatalogueKind,
  type CatalogueQuery,
  describeEntry,
  type DescribeOptions,
  findInBank,
  type MeasureOptions,
  searchCatalogue,
} from './catalogue'
export { type Encode, type GameFolder, type Games, type PackedFormat } from './game/games'
export { issueLine, type Issue, type IssueKind, type Repeats } from './issues'
export { inline, type JobAsked, type JobRun, type Jobs, type PatchJob, type Workers } from './jobs'
export {
  type AskingPart,
  bankFinder,
  changePiece,
  type CheckedPiece,
  type CheckOptions,
  checkPiece,
  type Finished,
  type FoundSound,
  HeldRenders,
  type InstrumentSound,
  type Made,
  LONGEST_PIECE,
  MIX_PRESETS,
  type MixPreset,
  type PartSound,
  type Piece,
  PIECE_FORMAT,
  type PiecePart,
  type PieceProgress,
  presetSound,
  type RecordedSound,
  type RenderedPiece,
  renderPiece,
  type RenderPieceOptions,
  type Role,
  ROLES,
  type SoundFinder,
  type StruckNote,
} from './piece'
export {
  bounceScore,
  headlessContext,
  seededDevices,
  type BounceScoreOptions,
  type HeadlessRenderOptions,
} from './render'
export {
  type Answers,
  type Close,
  type Compared,
  compareReports,
  type GameReport,
  type Moment,
  type Outline,
  outlinePiece,
  outlineText,
  type PieceReport,
  type Problem,
  type ProblemCode,
  type ProfileReport,
  type Remark,
  type RemarkCode,
  type Report,
  type Reported,
  reportPiece,
  reportSound,
  reportText,
  type Score,
  type Unseen,
  type UnseenCode,
  type WholeReport,
  type WordsOptions,
} from './report'
export {
  type KeyStruck,
  type KeyTone,
  midiOf,
  type RecordingAsked,
  type RecordingRead,
  type Sheet,
  type SheetChord,
  type SheetFoot,
  type SheetNote,
  sheetOf,
  sheetOfRecording,
  type SheetOptions,
  type SheetPart,
  type SheetPedal,
  type SheetPlace,
  type SheetReading,
  type SheetSection,
  type SheetSource,
  type SheetStroke,
  sheetText,
  type SheetTextOptions,
} from './sheet'
export {
  readRecipe,
  type ReadRecipe,
  recipeNamed,
  RECIPES,
  renderSound,
  type RenderSoundOptions,
  type SoundLayer,
  type SoundRecipe,
} from './sound'
export { type FileAudio, type FileRun, type ToolHost } from './tools/host'
export {
  type FetchedSounds,
  type FetchOrder,
  type FetchSounds,
  type FoundOwn,
  type KeptVersion,
  type KnownSounds,
  type LibraryFolder,
  type LibraryFound,
  type LibraryRoot,
  type LibraryScan,
  type OwnInstruments,
  type OwnVersion,
  type ToolLibrary,
} from './tools/library'
export { HEADLESS_TOOLS, TOOL_INSTRUCTIONS } from './tools/list'
export { Making } from './tools/making'
export { memoryWorks } from './tools/memory-works'
export {
  type KeptRecord,
  memoryRecords,
  type RecordKind,
  type Records,
  type Unread,
} from './tools/records'
export {
  callTool,
  type CallRun,
  type HeadlessTool,
  type ToolAnswer,
  type ToolReach,
  type ToolRun,
} from './tools/tool'
export { type Draft, type FoundWork, type KeptWork, type Work, type Works } from './tools/works'
