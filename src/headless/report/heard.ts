// A finished piece with everything about it measured. What is wrong with it
// is looked for in here, and nowhere is it rendered or heard again.

import { type JsonObject, type JsonValue } from '../../core/json'
import { BANDS } from '../piece/bands'
import { type RenderedPiece } from '../piece/render'
import { HOP_SEC } from '../piece/series'
import { type PlacedSection } from '../piece/timeline'
import { type Crowd, crowdsIn } from './crowd'
import { Masking, type Rows } from './masking'
import { type SoundMeasures } from './measure'
import { rowsOf } from './rows'

/** A section at one of its places in the form, with the tenths of a second it lasts. */
export interface HeardPlace extends Rows {
  readonly place: PlacedSection
}

export interface HeardPiece {
  readonly rendered: RenderedPiece
  /** The document it was read from, as it is kept: a change is a change to this. */
  readonly document: JsonObject
  readonly measures: SoundMeasures
  readonly masking: Masking
  readonly places: readonly HeardPlace[]
  readonly crowds: readonly Crowd[]
}

export function heardPiece(
  rendered: RenderedPiece,
  document: JsonObject,
  measures: SoundMeasures,
): HeardPiece {
  const rows = measures.bands.length / BANDS
  const rowAt = (sec: number): number => Math.min(rows, Math.round(sec / HOP_SEC))
  const masking = new Masking(rowsOf(rendered), measures.bands, rendered.prepared.piece.spaces)
  const places = rendered.prepared.timeline.places.map((place) => ({
    place,
    from: rowAt(place.startSec),
    to: rowAt(place.endSec),
  }))
  return {
    ...{ rendered, document, measures, masking, places },
    crowds: crowdsIn(masking, places),
  }
}

/** What a document keeps under a name, when that is a map. */
export function mapIn(value: JsonValue | undefined, key: string): JsonObject {
  const inside =
    typeof value === 'object' && value !== null && !Array.isArray(value) ? value[key] : undefined
  return typeof inside === 'object' && inside !== null && !Array.isArray(inside) ? inside : {}
}
