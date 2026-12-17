// What the picture shows of a finished piece: where its sections lie, and
// every note of each part as it is played.

import { pitchName, usesFlats } from '../music'
import { HELD_GAIN, type PlayedPart } from '../piece/perform'
import { type RenderedPiece } from '../piece/render'
import { writtenAs } from '../piece/spans'
import { isPiece } from './notes'
import { type PictureLane, type PictureNote, type PictureOf } from './picture'

/** A finished piece as it is drawn. `bands` is what was measured of its sound. */
export function drawnOf(
  { audio, prepared: { piece, timeline }, parts }: RenderedPiece,
  bands: Float32Array,
): PictureOf {
  const { loop, places, seconds } = timeline
  const flats = piece.key !== undefined && usesFlats(piece.key)
  // What is held past the end of a piece that goes round sounds on at its start.
  const around = (note: PictureNote): PictureNote[] =>
    loop && note.atSec + note.durSec > seconds
      ? [note, { ...note, atSec: note.atSec - seconds }]
      : [note]
  return {
    ...{ title: piece.title, audio, bands, flats },
    sections: places.map(
      ({ section: { name, bars, beatsPerBar }, bar, beat, startSec, endSec }) => ({
        ...{ name, bar, bars, startSec, endSec },
        barsSec: Array.from({ length: bars }, (_, n) => timeline.secondsAt(beat + n * beatsPerBar)),
      }),
    ),
    lanes: parts.map((part) => {
      const lane = piecesOf(part, flats) ?? notesOf(part, seconds)
      // A drum is shown where it is struck, and not for as long as it rings.
      return lane.drums ? lane : { ...lane, notes: lane.notes.flatMap(around) }
    }),
  }
}

const notesOf = (
  { part: { name, sound }, notes, held, pedal }: PlayedPart,
  seconds: number,
): PictureLane => ({
  name,
  notes: [...notes, ...held.map((each) => ({ ...each, gain: HELD_GAIN }))],
  ...(sound.drums ? { drums: new Map(Object.entries(sound.drums)) } : {}),
  // From each point where it is down to the next. The last of a piece that loops goes on to its end.
  ...(pedal && {
    pedal: pedal.flatMap(({ atSec, depth }, i) =>
      depth > 0 ? [{ atSec, durSec: (pedal[i + 1]?.atSec ?? seconds) - atSec, depth }] : [],
    ),
  }),
})

/**
 * What is played of a recording, where that is no notes: the pieces it is cut
 * into, by how each is written and from its start up, and under them what is
 * played whole.
 */
function piecesOf(part: PlayedPart, flats: boolean): PictureLane | undefined {
  const { name, sound } = part.part
  const { plays } = sound
  if (sound.drums || plays.kind !== 'recording') return undefined
  const cuts = part.notes.filter(isPiece).map(({ cut }) => cut)
  if (plays.note !== null && cuts.length === 0) return undefined
  const whole = (note: number, what: string): string =>
    plays.note === null ? what : pitchName(note, flats)
  const played = [
    ...part.notes.map((note) => ({
      note,
      row: isPiece(note)
        ? writtenAs(note.cut, note.cut.loop !== undefined)
        : whole(note.note, 'whole'),
    })),
    ...part.held.map((each) => ({
      note: { ...each, gain: HELD_GAIN },
      row: whole(each.note, 'held'),
    })),
  ]
  const pieces = new Set(
    cuts
      .sort((a, b) => a.from - b.from || a.to - b.to)
      .map((cut) => writtenAs(cut, cut.loop !== undefined)),
  )
  const others = played.map(({ row }) => row).filter((row) => !pieces.has(row))
  const rows = new Map([...new Set([...others, ...pieces])].map((row, at) => [row, at]))
  return {
    name,
    notes: played.map(({ note, row }) => ({ ...note, note: rows.get(row) ?? 0 })),
    pieces: rows,
  }
}
