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
import { type Bar, barsOf, holding, type Spot, type Stretch, strikesOn, tenthFrom } from './moments'
import { barsPlayed } from './notes'
import { type PartRows, rowsOf } from './rows'

/** A section at one of its places in the form, with the tenths of a second it lasts. */
export interface HeardPlace extends Rows {
  readonly place: PlacedSection
}

/** A bar with the tenths of a second it lasts. */
export interface HeardBar extends Bar, Rows {}

/** So long is what is listened to by itself at least, in seconds: a shorter bar is taken together with those after it. */
export const LOOK_SEC = 2

/** Bars of one section that are listened to by themselves. */
export interface Look extends Stretch, HeardPlace {}

/**
 * What a part struck before a bar goes on in it while it is this near to as
 * strong as it ever is, in dB. And what it strikes is something as long as it
 * is this near: a note that only begins at the end of a bar is of the next.
 */
const GOES_ON = 10
const STRIKES = 30

/** Peaks that are held down by more than this lose their edge, in dB. */
export const HELD_HARD = 6

export interface HeardPiece {
  readonly rendered: RenderedPiece
  /** The document it was read from, as it is kept: a change is a change to this. */
  readonly document: JsonObject
  readonly measures: SoundMeasures
  readonly masking: Masking
  readonly places: readonly HeardPlace[]
  readonly bars: readonly HeardBar[]
  /** Where one can stop and listen: from each bar on for as long as it takes, up to the end of its section. */
  readonly looks: readonly Look[]
  readonly crowds: readonly Crowd[]
}

export function heardPiece(
  rendered: RenderedPiece,
  document: JsonObject,
  measures: SoundMeasures,
): HeardPiece {
  const rows = measures.bands.length / BANDS
  const rowAt = (sec: number): number => Math.min(rows, Math.round(sec / HOP_SEC))
  const masking = new Masking(rowsOf(rendered, measures.bands), measures.bands)
  const { timeline } = rendered.prepared
  const inRows = <Its extends Stretch>(its: Its): Its & Rows => ({
    ...its,
    ...{ from: rowAt(its.startSec), to: rowAt(its.endSec) },
  })
  const places = timeline.places.map((place) => {
    const { from, to } = inRows(place)
    return { place, from, to }
  })
  const bars = barsOf(timeline).map(inRows)
  return {
    ...{ rendered, document, measures, masking, places, bars },
    looks: timeline.places.flatMap((place) => looksOf(bars.filter((bar) => bar.place === place))),
    crowds: crowdsIn(masking, places),
  }
}

/** Where one can stop and listen in the bars of a section. One that is shorter than that is listened to whole. */
function looksOf(bars: readonly HeardBar[]): Look[] {
  const looks = bars.flatMap((bar) => {
    const last = bars.find(({ endSec }) => endSec > bar.startSec + LOOK_SEC - 1e-3)
    return last ? [lookFrom(bar, last)] : []
  })
  return looks.length > 0 ? looks : [lookFrom(bars[0], bars[bars.length - 1])]
}

const lookFrom = ({ startSec, from, place }: HeardBar, { endSec, to }: HeardBar): Look => ({
  ...{ startSec, endSec, from, to, place },
})

/**
 * The bars in which a part does something. What it struck before one and has
 * not died away yet is something as well: a chord can be held over many bars.
 * There are none for a part that only leads into the first of them.
 */
export function barsAtWork(
  { bars, rendered: { prepared } }: Pick<HeardPiece, 'bars' | 'rendered'>,
  { part, made }: PartRows,
): HeardBar[] {
  const played = barsPlayed(part, bars, prepared.timeline)
  const strong = bars.map(({ from, to }) => meanOf(made, from, to))
  // What leads into the first one lies in no bar. It is as strong as in one that begins with silence.
  const [{ from, to }] = bars
  const before = (meanOf(made, 0, from) * from) / Math.max(1, to - from)
  const strongest = Math.max(before, ...strong)
  const [goesOn, strikes] = [GOES_ON, STRIKES].map((db) => strongest * 10 ** (-db / 10))
  return bars.filter(
    ({ number }, index) =>
      strong[index] > goesOn || (played.has(number) && strong[index] >= strikes),
  )
}

/** Where the peaks of a piece were held down hard, each on its beat. Where none was, the one that was held down most. */
export function heldDown({ rendered, measures }: HeardPiece): Spot[] {
  const { held = [], prepared } = rendered
  return holding(held, ({ over }) => over - HELD_HARD).map(({ atSec, over }) => {
    const { startSec, beat } = strikesOn(atSec, prepared.timeline)
    return { ...tenthFrom(startSec, measures.whole.seconds, over), beat }
  })
}

/** The mean of a row of numbers from one tenth of a second to another. */
export function meanOf(row: ArrayLike<number>, from: number, to: number): number {
  let sum = 0
  for (let at = from; at < to; at += 1) sum += row[at]
  return to > from ? sum / (to - from) : 0
}

/** What a document keeps under a name, when that is a map. */
export function mapIn(value: JsonValue | undefined, key: string): JsonObject {
  const inside =
    typeof value === 'object' && value !== null && !Array.isArray(value) ? value[key] : undefined
  return typeof inside === 'object' && inside !== null && !Array.isArray(inside) ? inside : {}
}
