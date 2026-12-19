// The low end of a piece. One part carries it. Whatever else is as strong down
// there takes its place from it: two low sounds beat against each other, and
// neither is clear.

import { type JsonObject } from '../../core/json'
import { FieldReader } from '../fields'
import { BAND_EDGES, BANDS, bandsOf } from '../piece/bands'
import { readEffects } from '../piece/effects'
import { type PiecePart } from '../piece/format'
import { groupOf } from '../piece/roles'
import { dbOf, gainOf, HOP_SEC, loudnessOf } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { quoted } from '../say'
import { movesUnfit, partIn } from './document'
import { weighed } from './ear'
import { type HeardBar, type HeardPiece } from './heard'
import { type Rows } from './masking'
import { holding, joined, type Spot, type Wrong } from './moments'
import { playsIn } from './notes'
import { type PartRows } from './rows'
import { rounded } from './say'
import { type Problem } from './types'

/** The low end ends here, in Hz. */
export const LOW_END = 112
const LOW_BANDS = BAND_EDGES.indexOf(LOW_END)
/** A part is in the way of the bass from this far under it down there, in dB, when it is more than a trace of the whole. */
const IN_THE_WAY = 3
const A_TRACE = 12
/** From this far under it on it is nearly in the way. */
const NEARLY = 3.3
/** Where a part can be cut off below to leave the low end alone, in Hz. Over the last of these it loses its body. */
const CUTS = [150, 200, 250, 300]
/** How much further under the bass than it has to be a cut has to bring it, in dB: it is reckoned here and not tried. */
const SURE = 1

/** The mean power of a part in each band. */
type Spread = readonly number[]

/** The parts that are as strong as the bass where the bass lives. */
export function crowdedLowEnd(heard: HeardPiece): Wrong[] {
  const {
    masking: { parts },
    bars,
    looks,
  } = heard
  const trace = traceIn(heard)
  const all = parts.map(withAll)
  return all.filter(holdsTheLowEnd).flatMap((bass) =>
    all.flatMap((rows): Wrong[] => {
      if (isLow(rows)) return []
      const { part } = rows.part
      const playBoth = bars.filter(
        ({ place: { section } }) => playsIn(part, section) && playsIn(bass.part.part, section),
      )
      // Where the bass rests there is nothing to be in the way of.
      const itsBars = heardLow(bass, playBoth, trace)
      const mine = spreadOf(rows.bands, itsBars)
      const over = decibels(low(mine) / low(spreadOf(bass.bands, itsBars)))
      // Of two that take turns the one is a trace, or less, where the other is heard.
      if (low(mine) <= trace || over <= -NEARLY) return []
      const together = heardLow(rows, itsBars, trace)
      const { name } = bass.part.part
      const parts = [part.name, name]
      const where = spotsIn(looks, together, rows, bass, trace)
      if (over <= -IN_THE_WAY) {
        const said = `${quoted(part.name)} is ${rounded(-over)} dB softer than ${quoted(name)} under ${LOW_END} Hz, and with less than ${IN_THE_WAY} between them it is in its way`
        return [{ its: { code: 'crowded_low_end', said, parts }, where, near: true }]
      }
      const cut = cutThatDoes(heard, rows, bass, itsBars)
      const higher = 'lay it an octave higher'
      return [
        {
          its: {
            code: 'crowded_low_end',
            said: `${quoted(part.name)} is ${over > 1 ? `${Math.round(over)} dB stronger than` : 'as strong as'} ${quoted(name)} under ${LOW_END} Hz, where that one lives`,
            parts,
            sections: [...new Set(together.map(({ place: { section } }) => section.name))],
            ...{ measured: rounded(over), wanted: -IN_THE_WAY },
            ...(cut !== undefined
              ? {
                  ...withLowCut(heard.document, rows.part.part, cut),
                  how: `Cut it off under ${cut} Hz, or ${higher}`,
                }
              : {
                  how: `${higher[0].toUpperCase()}${higher.slice(1)}: no cut-off leaves it its body`,
                }),
          },
          where,
        },
      ]
    }),
  )
}

/** With no more power than this down there a sound is a trace of the whole. */
export const traceIn = ({ measures, places }: HeardPiece): number =>
  low(spreadOf(measures.bands, places), BANDS) * 10 ** (-A_TRACE / 10)

/**
 * Where a part is in the way of the bass, of the bars in which both are heard:
 * worst where the weaker of the two is strong.
 */
function spotsIn(
  looks: HeardPiece['looks'],
  together: readonly HeardBar[],
  { bands }: PartRows,
  { bands: ofBass }: PartRows,
  trace: number,
): Spot[] {
  const each = looks.flatMap(({ from, to, place }) => {
    const bars = together.filter((bar) => bar.from >= from && bar.to <= to)
    if (bars.length === 0) return []
    const [mine, its] = [bands, ofBass].map((all) => low(spreadOf(all, bars)))
    const weight = Math.min(mine, its)
    const over = Math.min(decibels(weight / trace), decibels(mine / its) + IN_THE_WAY)
    const [{ startSec }, { endSec }] = [bars[0], bars[bars.length - 1]]
    return [{ startSec, endSec, place, over, weight }]
  })
  return joined(holding(each, ({ over }) => over))
}

/** The bars in which a part is heard down there. Where it rests, or only rings out, there is no more of it than a trace. */
function heardLow({ bands }: PartRows, bars: readonly HeardBar[], trace: number): HeardBar[] {
  const least = Math.min(trace, low(spreadOf(bands, bars)) * 10 ** (-A_TRACE / 10))
  return bars.filter((bar) => low(spreadOf(bands, [bar])) > least)
}

/** Whether a part carries the low end of a piece. Without one, whatever plays lowest is its bass. */
export const holdsTheLowEnd = ({ part }: PartRows): boolean =>
  part.part.role === 'bass' || part.part.role === 'drone'

/** Whether a part may be strong down there. */
const isLow = (rows: PartRows): boolean =>
  holdsTheLowEnd(rows) || groupOf(rows.part.part.role) === 'drums'

/** A part with all that comes back of it in its bands: what an effect over the whole gives back later is in the way too. */
const withAll = (rows: PartRows): PartRows => ({ ...rows, bands: rows.inAll ?? rows.bands })

export const decibels = (power: number): number => dbOf(Math.sqrt(power))

export const low = (spread: Spread, count = LOW_BANDS): number =>
  spread.slice(0, count).reduce((sum, power) => sum + power, 0)

/** How a part, or the whole, is spread from low to high over some places. */
export function spreadOf(bands: Float32Array, places: readonly Rows[]): Spread {
  const spread = Array.from({ length: BANDS }, () => 0)
  let rows = 0
  for (const { from, to } of places) {
    rows += to - from
    for (let at = from * BANDS; at < to * BANDS; at += 1) spread[at % BANDS] += bands[at]
  }
  return spread.map((sum) => (rows === 0 ? 0 : sum / rows))
}

/**
 * The lowest cut-off that takes a part out of the way of a bass. What is cut
 * away makes it softer, and a part is brought back to its place by its
 * loudness, so what is left of it down there comes up again with all the rest.
 * A group whose effects let less of that through comes up in the same way.
 */
function cutThatDoes(
  heard: HeardPiece,
  { part, bands }: PartRows,
  bass: PartRows,
  bars: readonly Rows[],
): number | undefined {
  const { within } = part
  // The group that comes up. Where the bass is in it too it comes up as well, and the part is no nearer to it.
  const group =
    within?.bands && bass.part.within !== within
      ? heard.masking.parts.filter((each) => each.part.within === within).map(withAll)
      : []
  /** How loud that is where the part is there with so much in each band. */
  const loudWith = (own: Float32Array): number =>
    loudnessIn(
      own.map((power, at) =>
        group.reduce((sum, each) => (each.part === part ? sum : sum + each.bands[at]), power),
      ),
    )
  const made = madeInBands(heard, part)
  return CUTS.find((cut) => {
    // A band is wide beside the slope of a cut, so what is left is measured where the part lies in it.
    const left = madeInBands(heard, part, (hz) => 1 / (1 + (cut / hz) ** 4))
    const up = gainOf(loudnessIn(made) - loudnessIn(left)) ** 2
    const there = bands.map((power, at) => (made[at] > 0 ? (power * left[at] * up) / made[at] : 0))
    const over = decibels(low(spreadOf(there, bars)) / low(spreadOf(bass.bands, bars)))
    const lifted = group.length > 0 ? loudWith(bands) - loudWith(there) : 0
    return over + lifted <= -IN_THE_WAY - SURE
  })
}

/** What was made for a part, in the rows of the piece and before anything set how loud it is, or a share of it. */
function madeInBands(
  { rendered: { prepared }, measures }: HeardPiece,
  { sounds }: PartRows['part'],
  share?: (hz: number) => number,
): Float32Array {
  const startOf = (at: number): number => Math.round(at / prepared.sampleRate / HOP_SEC) * BANDS
  const ends = sounds.map(({ at, made }) => startOf(at) + made.bands.length)
  const { length } = measures.bands
  // What comes past the end of a piece counts for how loud the part is. One that goes round has it at its start.
  const rows = new Float32Array(prepared.lap === undefined ? Math.max(length, ...ends) : length)
  const heard = new Map<string, Float32Array>()
  for (const { at, key, made } of sounds) {
    // A section that comes again has the sound that it had.
    const own = heard.get(key) ?? (share ? bandsOf(made.audio, share) : made.bands)
    heard.set(key, own)
    own.forEach((power, n) => (rows[(startOf(at) + n) % rows.length] += power))
  }
  return rows
}

/** How loud a part is by what it has in each band, in LUFS. */
const loudnessIn = (bands: Float32Array): number =>
  loudnessOf(Array.from({ length: bands.length / BANDS }, (_, row) => weighed(bands, row)))

/** What cuts off all that lies under a frequency. Either does it alike: 12 dB with each octave down. */
const cuttersAt = (hz: number): readonly JsonObject[] => [
  { device: 'parametric-eq', params: { lowCut: hz } },
  { device: 'filter', params: { type: 'High pass', frequency: hz } },
]

/**
 * The change that cuts the low end of a part away, after the effects that its
 * document has. Where one of its moves names a control alone that the first
 * cutter has as well, nobody could tell which is meant, and the other does it.
 * Nothing where neither can stand there.
 */
function withLowCut(document: JsonObject, part: PiecePart, cut: number): Pick<Problem, 'try'> {
  const written = partIn(document, part.name).effects ?? []
  const before = Array.isArray(written) ? written : [written]
  const effects = cuttersAt(cut)
    .map((cutter) => [...before, cutter])
    .find((all) => {
      const reader = new FieldReader()
      const devices = readEffects(all, '', STOCK_DEVICES, reader)
      return !reader.stopped && movesUnfit(document, part, devices).length === 0
    })
  return effects ? { try: { parts: { [part.name]: { effects } } } } : {}
}
