// What the picture shows of a finished piece: where its sections lie, and
// every note of each part as it is played.

import { usesFlats } from '../music'
import { HELD_GAIN } from '../piece/perform'
import { type RenderedPiece } from '../piece/render'
import { type PictureNote, type PictureOf } from './picture'

/** A finished piece as it is drawn. `bands` is what was measured of its sound. */
export function drawnOf(
  { audio, prepared: { piece, timeline }, parts }: RenderedPiece,
  bands: Float32Array,
): PictureOf {
  const { loop, places, seconds } = timeline
  // What is held past the end of a piece that goes round sounds on at its start.
  const around = (note: PictureNote): PictureNote[] =>
    loop && note.atSec + note.durSec > seconds
      ? [note, { ...note, atSec: note.atSec - seconds }]
      : [note]
  return {
    ...{ title: piece.title, audio, bands },
    flats: piece.key !== undefined && usesFlats(piece.key),
    sections: places.map(({ section: { name, bars, tempo }, bar, startSec, endSec }) => ({
      ...{ name, bar, bars, startSec, endSec, tempo },
    })),
    lanes: parts.map(({ part: { name, sound }, notes, held }) => {
      const all = [...notes, ...held.map((each) => ({ ...each, gain: HELD_GAIN }))]
      // A drum is shown where it is struck, and not for as long as it rings.
      return sound.drums
        ? { name, notes: all, drums: new Map(Object.entries(sound.drums)) }
        : { name, notes: all.flatMap(around) }
    }),
  }
}
