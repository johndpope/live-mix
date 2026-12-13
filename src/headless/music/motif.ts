// A short tune that comes back changed: higher, upside down, back to front,
// slower. The steps are those of the key, so that a tune that is moved is
// still in it, which moving every note by the same semitones would undo.

import { mod } from '../../core/makers/key'
import { stepInKey, stepUnder } from './pitch'
import { type BeatNote, type MusicKey, type Phrase } from './types'

/** What is done to a motif: whatever it says, in the order flip, back, stretch, up, semitones. */
export interface MotifTurn {
  /** Steps of the key to move by, down when under 0. Semitones where there is no key. */
  readonly up?: number
  readonly semitones?: number
  /** Upside down around its first note: what went up two steps goes down two. */
  readonly flip?: boolean
  /** From its end to its start. */
  readonly back?: boolean
  /** How many times as long every note and every rest is, over 0. */
  readonly stretch?: number
}

/** A note past either end of the notes there are, taken back in by octaves. */
function within(note: number): number {
  if (note < 0) return mod(note, 12)
  return note > 127 ? 116 + mod(note - 116, 12) : note
}

/** Each note where the end of the motif is its start. One that rings past the end is cut there first. */
function backwards(notes: readonly BeatNote[], beats: number): BeatNote[] {
  return notes
    .map((note) => {
      const length = Math.min(note.beats, beats - note.beat)
      return { ...note, beat: beats - note.beat - length, beats: length }
    })
    .sort((a, b) => a.beat - b.beat)
}

/** A motif turned: its notes, and how many beats it is long now. */
export function turnMotif(motif: Phrase, turn: MotifTurn, key: MusicKey | null): Phrase {
  const { up = 0, semitones = 0, flip = false, back = false, stretch = 1 } = turn
  const moved = (note: number, steps: number): number =>
    key ? stepInKey(key, note, steps) : note + steps
  const place = (note: number): number => (key ? stepUnder(key, note) : note)

  let notes = [...motif.notes]
  if (flip && notes.length > 0) {
    const first = place(notes[0].note)
    notes = notes.map((note) => ({
      ...note,
      note: moved(note.note, 2 * (first - place(note.note))),
    }))
  }
  if (back) notes = backwards(notes, motif.beats)
  return {
    notes: notes.map((note) => ({
      ...note,
      beat: note.beat * stretch,
      beats: note.beats * stretch,
      note: within(moved(note.note, up) + semitones),
    })),
    beats: motif.beats * stretch,
  }
}
