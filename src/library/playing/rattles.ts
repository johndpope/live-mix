// Snares and hats over notes, told apart by their highs.
//
// Loud notes hide the body of a snare, which is then taken for a hat. And a note
// that begins as a hat is struck lends it a body, so that the hat is taken for a
// snare. But notes have next to no highs. So over notes the two are told by
// those alone: what rattles under a snare lies lower than a hat does, and the
// hats of one recording have the same highs each time.

import { type Drum, shareUnder, type Sums } from './kit'
import { type Looks, PARTS, type Strike } from './strikes'

/** A stroke with the drums it was taken for. */
interface Taken {
  readonly strike: Strike
  readonly sums: Sums
  readonly drums: readonly Drum[]
}

/** The parts of the spectrum whose levels are the shape of the highs: half of them are under 8.9 kHz. */
const HIGHS = [16, 17, 18, 19, 20, 21, 22] as const
/** Of the highs of a snare this many dB more are under 8.9 kHz than of those of the hats beside it. */
const RATTLE_DB = 3
/** A stroke has the very shape of the hats where it is as near to it as three in four of them are, held between these, in dB. */
const SAME_DB = [0.3, 1] as const
/** What has no more than this of its highs under 8.9 kHz, beside the hats, may be a hat on a note that begins. */
const NO_RATTLE_DB = 1
/** A tenth of a second later a snare is further down than this, in dB, where a note that has begun goes on. */
const GOES_ON_DB = -5
/** Of what a stroke brings as body and edge, so much is asked for after so many looks, or just before the next one. */
const LATER = [8, 22] as const
const BODY_AND_EDGE = [3, 17] as const

const isHat = ({ drums }: Taken): boolean => drums.length === 1 && drums[0] === 'hat'

/** Which drums each stroke over notes is, by its highs. */
export function byRattle(strokes: readonly Taken[], spectra: Looks): (readonly Drum[])[] {
  const hats = strokes.filter(isHat)
  const lower = ({ strike: { adds } }: Taken): number =>
    (adds[17] + adds[18] + adds[19] - adds[20] - adds[21] - adds[22]) / 3
  const usual = shareUnder(hats.map(lower), 0.5)
  const offOf = shapeOf(hats)
  const near = shareUnder(hats.map(offOf), 0.75)
  const same = Math.max(SAME_DB[0], Math.min(SAME_DB[1], near))
  return strokes.map((stroke, i) => {
    const { drums, strike } = stroke
    if (isHat(stroke)) return lower(stroke) > usual + RATTLE_DB ? ['snare'] : drums
    if (!drums.includes('snare')) return drums
    const isNote =
      lower(stroke) < usual + NO_RATTLE_DB &&
      leftOf(strike, strokes[i + 1]?.strike, spectra) > GOES_ON_DB
    if (!isNote && !(offOf(stroke) < same)) return drums
    return drums.includes('kick') ? ['kick', 'hat'] : ['hat']
  })
}

/** How far the shape of a stroke's highs is from the one that some hats have, in dB. */
function shapeOf(hats: readonly Taken[]): (stroke: Taken) => number {
  const levels = ({ strike: { adds }, sums }: Taken): number[] =>
    HIGHS.map((part) => adds[part] - sums.high)
  const all = hats.map(levels)
  const usual = HIGHS.map((_, i) =>
    shareUnder(
      all.map((each) => each[i]),
      0.5,
    ),
  )
  return (stroke) => {
    const off = levels(stroke).reduce((sum, value, i) => sum + (value - usual[i]) ** 2, 0)
    return Math.sqrt(off / HIGHS.length)
  }
}

/** How much of the body and the edge that a stroke brings is left a little later, in dB. */
function leftOf({ look }: Strike, next: Strike | undefined, { hops, power, round }: Looks): number {
  const at = (which: number): number => {
    const own = round ? (which + hops) % hops : Math.max(0, Math.min(hops - 1, which))
    let sum = 0
    for (let part = BODY_AND_EDGE[0]; part < BODY_AND_EDGE[1]; part += 1) {
      sum += power[own * PARTS + part]
    }
    return sum
  }
  const mean = (from: number, to: number): number => {
    let sum = 0
    for (let which = from; which < to; which += 1) sum += at(which)
    return sum / (to - from)
  }
  let top = 0
  for (let k = 0; k < 7; k += 1) top = Math.max(top, at(look + k))
  const before = mean(look - 5, look - 1)
  const to = look + Math.max(LATER[0], Math.min(LATER[1], (next?.look ?? hops) - look - 1))
  const left = (mean(to - 4, to) - before) / Math.max(1e-12, top - before)
  return 10 * Math.log10(Math.max(1e-4, left))
}
