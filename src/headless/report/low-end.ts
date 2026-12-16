// The low end of a piece. One part carries it. Whatever else is as strong down
// there takes its place from it: two low sounds beat against each other, and
// neither is clear.

import { type JsonObject, type JsonValue } from '../../core/json'
import { BAND_EDGES, BANDS } from '../piece/bands'
import { groupOf } from '../piece/roles'
import { dbOf } from '../piece/series'
import { quoted } from '../say'
import { BAND_MIDDLES, BAND_WEIGHTS } from './ear'
import { type HeardPiece, mapIn } from './heard'
import { playsIn } from './notes'
import { type PartRows } from './rows'
import { rounded } from './say'
import { type Problem } from './types'

/** The low end ends here, in Hz. */
const LOW_END = 112
const LOW_BANDS = BAND_EDGES.indexOf(LOW_END)
/** A part is in the way of the bass from this far under it down there, in dB, when it is more than a trace of the whole. */
const IN_THE_WAY = 3
const A_TRACE = 12
/** Where a part can be cut off below to leave the low end alone, in Hz. Over the last of these it loses its body. */
const CUTS = [150, 200, 250, 300]
/** How much further under the bass than it has to be a cut has to bring it, in dB: it is reckoned here and not tried. */
const SURE = 1

/** The mean power of a part in each band. */
type Spread = readonly number[]

/** The parts that are as strong as the bass where the bass lives. */
export function crowdedLowEnd(heard: HeardPiece): Problem[] {
  const {
    masking: { parts },
    places,
    measures,
  } = heard
  const trace = low(spreadOf(measures.bands, places), BANDS) * 10 ** (-A_TRACE / 10)
  return parts.filter(holdsTheLowEnd).flatMap((bass): Problem[] =>
    parts.flatMap((rows) => {
      if (isLow(rows)) return []
      const { part } = rows.part
      const both = places.filter(
        ({ place: { section } }) => playsIn(part, section) && playsIn(bass.part.part, section),
      )
      const mine = spreadOf(rows.bands, both)
      const over = decibels(low(mine) / low(spreadOf(bass.bands, both)))
      if (low(mine) <= trace || over <= -IN_THE_WAY) return []
      const cut = cutThatDoes(mine, spreadOf(rows.bands, places), over)
      const { name } = bass.part.part
      const higher = 'lay it an octave higher'
      return [
        {
          code: 'crowded_low_end',
          said: `${quoted(part.name)} is ${over > 1 ? `${Math.round(over)} dB stronger than` : 'as strong as'} ${quoted(name)} under ${LOW_END} Hz, where that one lives`,
          parts: [part.name, name],
          sections: [...new Set(both.map(({ place: { section } }) => section.name))],
          ...{ measured: rounded(over), wanted: -IN_THE_WAY },
          ...(cut !== undefined
            ? {
                try: {
                  parts: { [part.name]: { effects: withLowCut(heard.document, part.name, cut) } },
                },
                how: `Cut it off under ${cut} Hz, or ${higher}`,
              }
            : {
                how: `${higher[0].toUpperCase()}${higher.slice(1)}: no cut-off leaves it its body`,
              }),
        },
      ]
    }),
  )
}

/** Whether a part carries the low end of a piece. Without one, whatever plays lowest is its bass. */
const holdsTheLowEnd = ({ part }: PartRows): boolean =>
  part.part.role === 'bass' || part.part.role === 'drone'

/** Whether a part may be strong down there. */
const isLow = (rows: PartRows): boolean =>
  holdsTheLowEnd(rows) || groupOf(rows.part.part.role) === 'drums'

const decibels = (power: number): number => dbOf(Math.sqrt(power))

const low = (spread: Spread, count = LOW_BANDS): number =>
  spread.slice(0, count).reduce((sum, power) => sum + power, 0)

/** How a part, or the whole, is spread from low to high over some places. */
function spreadOf(bands: Float32Array, places: HeardPiece['places']): Spread {
  const spread = Array.from({ length: BANDS }, () => 0)
  let rows = 0
  for (const { from, to } of places) {
    rows += to - from
    for (let at = from * BANDS; at < to * BANDS; at += 1) spread[at % BANDS] += bands[at]
  }
  return spread.map((sum) => (rows === 0 ? 0 : sum / rows))
}

/**
 * The lowest cut-off that takes a part out of the way. What is cut away makes
 * it softer, and a part is brought back to its place by its loudness, so what
 * is left of it down there comes up again with all the rest.
 */
function cutThatDoes(mine: Spread, whole: Spread, over: number): number | undefined {
  return CUTS.find((cut) => {
    const left = (spread: Spread): Spread =>
      spread.map((power, band) => power / (1 + (cut / BAND_MIDDLES[band]) ** 4))
    const heard = (spread: Spread): number =>
      spread.reduce((sum, power, band) => sum + power * BAND_WEIGHTS[band], 0)
    const then =
      over + decibels(low(left(mine)) / low(mine)) + decibels(heard(whole) / heard(left(whole)))
    return then <= -IN_THE_WAY - SURE
  })
}

/** The effects of a part as its document has them, with the low end cut away after them. */
function withLowCut(document: JsonObject, part: string, cut: number): JsonValue {
  const written = mapIn(mapIn(document, 'parts'), part).effects ?? []
  const effects = Array.isArray(written) ? written : [written]
  return [...effects, { device: 'parametric-eq', params: { lowCut: cut } }]
}
