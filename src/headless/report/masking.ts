// How much of a part is heard beside everything else. Two sounds that lie in
// the same place from low to high at the same time are not heard side by
// side: the stronger one hides the other. So each part is set against the
// rest of the finished piece, band by band and moment by moment, and what is
// left of its loudness is counted.

import { BAND_EDGES, BANDS } from '../piece/bands'
import { type PieceSpace } from '../piece/format'
import { gainOf } from '../piece/series'
import { BAND_WEIGHTS } from './ear'
import { type PartRows } from './rows'

/** How loudness grows with power: ten times as much of it is twice as loud. */
export const GROWS = 0.3
/** What a space still holds of what it was sent a tenth of a second ago, as power: it is gone in about six seconds. */
const LINGERS = 0.8
/** The same of one that holds it long. A change is worked out with this, so that it is not taken for more than comes of it. */
const LINGERS_LONG = 0.9

/** A stretch of a piece, in tenths of a second. */
export interface Rows {
  readonly from: number
  readonly to: number
}

/** How much louder a part would be in a tenth of a second than it is, as a factor. */
export type GainAt = (row: number) => number

/** What is heard of a part. */
export interface HeardShare {
  /** What is left of its loudness, 0 to 1. */
  readonly share: number
  /** How loud it is by itself, in no unit: what weighs one stretch of a piece against another. */
  readonly alone: number
}

/** What a part loses its loudness to. */
export interface Loss {
  /** The part that takes most of it. */
  readonly to: PartRows
  /** The smallest range of bands in which most of it is lost, in Hz. */
  readonly between: readonly [low: number, high: number]
}

/** How much of what is lost has to lie in the range that is named. */
const MOST_OF_IT = 0.6

/** The parts of a finished piece beside each other. */
export class Masking {
  /** Each part with what its spaces give back of it. */
  private readonly own: readonly Float32Array[]
  /** All there is: the parts, and what none of them explains. */
  private readonly all: Float32Array

  /** `file` is the finished piece in rows of `BANDS`, as its parts are. */
  constructor(
    readonly parts: readonly PartRows[],
    file: Float32Array,
    spaces: readonly Pick<PieceSpace, 'name' | 'level'>[] = [],
  ) {
    const levels = new Map(spaces.map(({ name, level }) => [name, level]))
    /** What the spaces are to give back of each part beside it, as a factor of its power. */
    const sent = parts.map(({ part: { part } }) =>
      [...part.sends].reduce(
        (sum, [space, db]) => sum + gainOf(db + (levels.get(space) ?? 0)) ** 2,
        0,
      ),
    )
    this.own = parts.map(({ bands }) => bands.slice())
    this.all = new Float32Array(file.length)
    /** What the spaces hold of each part in each band. */
    const held = parts.map(() => new Float64Array(BANDS))
    for (let at = 0; at < file.length; at += 1) {
      const band = at % BANDS
      let dry = 0
      let holds = 0
      for (let n = 0; n < parts.length; n += 1) {
        const power = parts[n].bands[at]
        dry += power
        held[n][band] = held[n][band] * LINGERS + power * sent[n]
        holds += held[n][band]
      }
      const wet = Math.max(0, file[at] - dry)
      this.all[at] = dry + wet
      if (wet === 0 || holds === 0) continue
      // They give back no more than they hold. What is over that is of no part, however little one has there.
      const back = Math.min(wet, holds)
      for (let n = 0; n < parts.length; n += 1) this.own[n][at] += (back * held[n][band]) / holds
    }
  }

  /**
   * What is heard of a part over some stretches, all of them together, or of
   * several parts as one. With `gains` some of the parts are louder or softer
   * than they are, to find out what that would change.
   */
  heard(
    voice: readonly number[],
    stretches: readonly Rows[],
    gains: ReadonlyMap<number, GainAt> = new Map(),
  ): HeardShare {
    const turned = new Map([...gains].map(([part, gain]) => [part, this.turned(part, gain)]))
    const others = [...turned].filter(([other]) => !voice.includes(other))
    let heard = 0
    let alone = 0
    this.over(stretches, (at, weight) => {
      let was = 0
      let mine = 0
      for (const part of voice) {
        was += this.own[part][at]
        mine += (turned.get(part) ?? this.own[part])[at] * weight
      }
      if (mine <= 0) return
      let rest = this.all[at] - was
      for (const [other, its] of others) rest += its[at] - this.own[other][at]
      const beside = Math.max(0, rest) * weight
      alone += mine ** GROWS
      heard += (mine + beside) ** GROWS - beside ** GROWS
    })
    return { share: alone > 0 ? heard / alone : 0, alone }
  }

  /**
   * A part with what its spaces give back of it, louder or softer than it is.
   * What they still hold from before that is as it was sent.
   */
  private turned(part: number, gain: GainAt): Float32Array {
    const { bands } = this.parts[part]
    const own = new Float32Array(bands.length)
    /** What the spaces were sent of it, and what they would be. */
    const [held, holds] = [new Float64Array(BANDS), new Float64Array(BANDS)]
    for (let row = 0; row * BANDS < bands.length; row += 1) {
      const louder = gain(row) ** 2
      for (let band = 0; band < BANDS; band += 1) {
        const at = row * BANDS + band
        held[band] = held[band] * LINGERS_LONG + bands[at]
        holds[band] = holds[band] * LINGERS_LONG + bands[at] * louder
        const share = held[band] > 0 ? holds[band] / held[band] : 1
        own[at] = bands[at] * louder + (this.own[part][at] - bands[at]) * share
      }
    }
    return own
  }

  /** What a voice loses most of its loudness to over some stretches. Nothing for one that has no other beside it. */
  lossOf(voice: readonly number[], stretches: readonly Rows[]): Loss | undefined {
    const inBand = new Float64Array(BANDS)
    const to = new Float64Array(this.parts.length)
    this.over(stretches, (at, weight) => {
      const own = voice.reduce((sum, part) => sum + this.own[part][at], 0)
      const mine = own * weight
      const beside = Math.max(0, this.all[at] - own) * weight
      if (mine <= 0 || beside <= 0) return
      const lost = mine ** GROWS - (mine + beside) ** GROWS + beside ** GROWS
      inBand[at % BANDS] += lost
      for (let n = 0; n < to.length; n += 1) {
        if (!voice.includes(n)) to[n] += (lost * this.own[n][at] * weight) / beside
      }
    })
    const most = to.reduce((best, each, n) => (each > to[best] ? n : best), 0)
    if (!(to[most] > 0)) return undefined
    return { to: this.parts[most], between: rangeOf(inBand) }
  }

  private over(stretches: readonly Rows[], each: (at: number, weight: number) => void): void {
    for (const { from, to } of stretches) {
      const end = Math.min(this.all.length, to * BANDS)
      for (let at = from * BANDS; at < end; at += 1) each(at, BAND_WEIGHTS[at % BANDS])
    }
  }
}

/** The smallest range of bands that holds most of something. */
function rangeOf(inBand: Float64Array): [low: number, high: number] {
  const wanted = inBand.reduce((sum, each) => sum + each, 0) * MOST_OF_IT
  let best: [number, number] = [0, BANDS]
  for (let low = 0; low < BANDS; low += 1) {
    let sum = 0
    for (let high = low; high < BANDS; high += 1) {
      sum += inBand[high]
      if (sum < wanted) continue
      if (high + 1 - low < best[1] - best[0]) best = [low, high + 1]
      break
    }
  }
  return [BAND_EDGES[best[0]], BAND_EDGES[best[1]]]
}
