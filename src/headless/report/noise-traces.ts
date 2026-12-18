// What each part of a piece has of the noise that stands still in it, so that
// the part it comes from is named and not guessed. A part is looked at as
// closely as the piece was: in tenths of a second fast hats are as full up
// there as rain is, and they are not what stands still.

import { type PlanarAudio } from '../../core/render/encode'
import { BANDS } from '../piece/bands'
import { HOP_SEC } from '../piece/series'
import { type HeardPiece } from './heard'
import { Looks } from './looks'
import { ownSound, powerGainAt, roomFor } from './own-sound'
import { type PartRows } from './rows'
import { quantiles, STILL_ROWS, type StillNoise } from './still-noise'

/** A part and how much of each noise stands still in it, as power. */
export interface Floor {
  readonly rows: PartRows
  readonly powers: readonly number[]
}

/** A part is looked at when its rows have more than this of what they all have together, as a share of its power. With less it is not noticed by itself. */
const CAN_HAVE = 0.05
/** A noise goes up and down by itself when what is there less than half of the time is so much more than what is always there, in dB. Rain has one more. */
const STIRRED = 2
const UNDER_HALF = 0.4
/** One look at a part is made in the time of so many. The half dozen in two seconds find a gap between hats, and rain has none. */
const EVERY = 8

/** What the parts of a piece have of some noises, the strongest first. Those that can have none of them are left out. */
export function floorsOf(noises: readonly StillNoise[], heard: HeardPiece): Floor[] {
  const { parts } = heard.masking
  const most = parts.map((rows) => sumOf(noises.map((noise) => inRows(rows, noise))))
  return parts
    .filter((_, n) => most[n] > CAN_HAVE * sumOf(most))
    .map((rows) => ({ rows, powers: powersIn(rows, noises, heard) }))
    .sort((a, b) => sumOf(b.powers) - sumOf(a.powers))
}

export const sumOf = (row: readonly number[]): number => row.reduce((sum, each) => sum + each, 0)

/** How much of a noise a part has at the most: what is there nine tenths of its two seconds, as its rows have it. */
export function inRows({ bands: rows }: PartRows, { atSec, bands }: StillNoise): number {
  const row = Math.round(atSec / HOP_SEC)
  return sumOf(
    bands.map((band) => quantiles(STILL_ROWS, (n) => rows[(row + n) * BANDS + band], 0.5)[0]),
  )
}

/** Whether a part goes up and down where some noises are, most of the time. Brushes that go round do, and a hiss stands still between the strokes of a drum. */
export function isStirred({ bands: rows }: PartRows, noises: readonly StillNoise[]): boolean {
  const moving = noises.filter(({ atSec, bands }) => {
    const row = Math.round(atSec / HOP_SEC)
    const all = (n: number): number => sumOf(bands.map((band) => rows[(row + n) * BANDS + band]))
    const [tenth, more] = quantiles(STILL_ROWS, all, UNDER_HALF)
    return more > tenth * 10 ** (STIRRED / 10)
  })
  return moving.length > noises.length / 2
}

/** How much of each noise stands still in what a part plays. */
function powersIn(
  rows: PartRows,
  noises: readonly StillNoise[],
  { rendered }: HeardPiece,
): number[] {
  const { sampleRate } = rendered.audio
  let room: PlanarAudio | undefined
  const looks = new Looks(sampleRate, STILL_ROWS, EVERY, (seen, from) => {
    room ??= roomFor(sampleRate, seen.size)
    return seen.look(ownSound(rows, rendered, from, room), 0)
  })
  return noises.map(({ atSec, bands }) => {
    const seen = looks.from(Math.round(atSec / HOP_SEC))
    const own = bands.map((band) => Math.min(...seen.map((look) => looks.powerOf(look, band))))
    return sumOf(own) * powerGainAt(rows, atSec + (STILL_ROWS * HOP_SEC) / 2)
  })
}
