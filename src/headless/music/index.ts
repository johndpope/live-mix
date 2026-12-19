// Written music and what it is turned into. The readers answer with a value
// and everything there is to say about the text. What comes after them (a part
// that follows chords, a feel, a motif turned) works on exact notes.

export { barsOfChords, nearestChords, readChord, readChords } from './chords'
export { type Arc, arcsOf, endOf, liftAt, strokeOf, weightOf } from './arcs'
export { applyFeel, type Feel, momentOf, swung, unswung } from './feel'
export { follow, type FollowOptions, hasNote } from './follow'
export { goOver } from './go-over'
export { turnMotif, type MotifTurn } from './motif'
export { readNoteList } from './note-list'
export { type Word, type Words } from './note-text'
export { type LaidWord, readNotes, readPhrase, readWords } from './notes'
export {
  inKey,
  keyName,
  pitchName,
  keyToMeet,
  plainKey,
  readKey,
  readPitch,
  readPitchClass,
  SCALES,
  usesFlats,
} from './pitch'
export { readRhythm, readSteps, type RhythmHit } from './steps'
export {
  DYNAMICS,
  VELOCITY,
  type BarShape,
  type BeatNote,
  type Chord,
  type MusicKey,
  type Phrase,
  type Reading,
  type StepHit,
  type TimedChord,
} from './types'
