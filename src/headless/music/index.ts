// Written music and what it is turned into. The readers answer with a value
// and everything there is to say about the text. What comes after them (a part
// that follows chords, a feel, a motif turned) works on exact notes.

export { barsOfChords, nearestChords, readChord, readChords } from './chords'
export { applyFeel, type Feel } from './feel'
export { follow, type FollowOptions } from './follow'
export { turnMotif, type MotifTurn } from './motif'
export { readNoteList, readNotes, readPhrase } from './notes'
export {
  inKey,
  keyName,
  pitchName,
  plainKey,
  readKey,
  readPitch,
  readPitchClass,
  SCALES,
  stepInKey,
  usesFlats,
} from './pitch'
export { readRhythm, readSteps, type RhythmHit } from './steps'
export {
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
