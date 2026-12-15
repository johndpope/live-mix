/**
 * `@kieranklaassen/live-mix/headless` — the engine with no browser: a piece of
 * music written as a document, a score or a patch to samples, the same ones
 * every time.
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
export { issueLine, type Issue, type IssueKind } from './issues'
export { inline, type JobRun, type Jobs, type PatchJob, type Workers } from './jobs'
export {
  bankFinder,
  changePiece,
  type CheckedPiece,
  type CheckOptions,
  checkPiece,
  type Finished,
  type FoundSound,
  HeldRenders,
  type InstrumentSound,
  LONGEST_PIECE,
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
