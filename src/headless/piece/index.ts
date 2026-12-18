/**
 * Pieces of music as a model writes them: a document is checked, changed, and
 * rendered into sound. The format is in `docs/pieces.md`.
 */

export { changePiece } from './change'
export { checkPiece, type CheckedPiece, type CheckOptions } from './check'
export { type Finished } from './finish'
export {
  type InstrumentSound,
  type Made,
  LONGEST_PIECE,
  type PartSound,
  type Piece,
  PIECE_FORMAT,
  type PieceGroup,
  type PiecePart,
  type PieceSpace,
  type RecordedSound,
  type StruckNote,
} from './format'
export { HeldRenders } from './held'
export { MIX_PRESETS, MIX_PRESETS_SAID, type MixPreset } from './mix-presets'
export { USUAL_MIX } from './read-mix'
export {
  type PieceProgress,
  type RenderedPiece,
  renderPiece,
  type RenderPieceOptions,
} from './render'
export { type Role, ROLES } from './roles'
export { type Shelf, shelfSound } from './shelf'
export {
  type AskingPart,
  bankFinder,
  type FoundSound,
  presetSound,
  type SoundFinder,
} from './sounds'
