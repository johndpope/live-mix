// What is left of a piece: between the strokes of its chords, between those of
// its kick, and in a small speaker. None of it is wrong by itself, so each of
// these is a figure that stands in the report wherever it can be measured.

import { type HeardPiece } from './heard'
import { holesOf } from './holes'
import { kickOverOf } from './kick-over'
import { bassIn, smallIn } from './small-speaker'
import { type PartReport, type PieceReport, type SectionReport } from './types'

/** What a report says of it, of the whole and of each section and each part. */
export interface Left {
  readonly piece: Pick<PieceReport, 'kickOver'>
  readonly sections: readonly Pick<SectionReport, 'hole' | 'small'>[]
  readonly parts: readonly Pick<PartReport, 'low' | 'higher'>[]
}

export function leftOf(heard: HeardPiece): Left {
  const kickOver = kickOverOf(heard)
  const small = smallIn(heard)
  const { parts } = heard.masking
  return {
    piece: kickOver === undefined ? {} : { kickOver },
    sections: holesOf(heard).map((hole, n) => ({ ...(hole && { hole }), small: small[n] })),
    parts: parts.map((rows) => bassIn(rows, parts)),
  }
}
