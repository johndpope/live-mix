// How many pieces of a line begin in the middle of a phrase of their recording,
// and are heard as if their beginning had been cut off. A line that is chopped
// on purpose has as many of them, and no figure here tells a slip from a chop.
// So it is a number in the table of the parts, and nobody is asked to answer it.

import { type PlanarAudio } from '../../core/render/encode'
import { type Cut, type PlayedCut } from '../piece/play-cut'
import { type Role } from '../piece/roles'
import { HOP_SEC } from '../piece/series'
import { type HeardPiece, meanOf } from './heard'
import { isPiece } from './notes'
import { type PartRows } from './rows'

/** What leads is followed from its first word to its last. A loop of anything else is cut on its beats all the time. */
const LEADING: ReadonlySet<Role> = new Set(['lead', 'voice'])
/** A phrase begins where a recording gets louder by so much, in dB: after a rest, or after something far softer. */
const BEGINS = 10
/** What counts as before a place and as after it, in seconds from there. What is struck right on it is of neither. */
const BEFORE = [-0.3, -0.03] as const
const AFTER = [0.02, 0.4] as const
/** How strong a recording is, is kept in steps this long, in seconds. */
const STEP_SEC = 0.005
/** What begins this near to the start of its recording begins with it, in seconds. */
const START_SEC = 0.1
/** A piece begins softly when so many tenths of a second of it have less than this share of the power that it has as a whole. */
const AT_FIRST = 2
const SOFT = 0.1
/** One that begins this near to where another ended in the recording, and in the piece after no more than such a gap, goes on with it, in seconds. */
const SAME_PLACE_SEC = 0.025
const GAP_SEC = 0.1

/** How many pieces of each part do, in the order of the parts. Nothing for a part that has none to count. */
export async function begunInside({ masking }: HeardPiece): Promise<(number | undefined)[]> {
  const counts: (number | undefined)[] = []
  // One after another: a recording can be long, and is let go before the next is read.
  for (const rows of masking.parts) counts.push(await countIn(rows))
  return counts
}

async function countIn({ part: { notes, part }, power }: PartRows): Promise<number | undefined> {
  const { plays } = part.sound
  const pieces = notes.filter(isPiece)
  if (plays.kind !== 'recording' || !LEADING.has(part.role) || pieces.length === 0) return undefined
  /** Where in its recording it is, in seconds. A loop is cut in its beats, and goes round. */
  const secondsAt = (at: number, { loop }: PlayedCut): number => {
    if (!loop) return at
    const round = loop.of ?? plays.seconds
    return ((at * round) / loop.plan.beats) % round
  }
  const beginOf = ({ cut }: Cut): number => secondsAt(cut.from, cut)
  /** Whether it goes on where another ended: nothing of its beginning is lost, wherever that is. */
  const goesOn = (its: Cut): boolean =>
    pieces.some(({ atSec, durSec, cut }) => {
      const gap = its.atSec - atSec - durSec
      const apart = Math.abs(beginOf(its) - secondsAt(cut.to, cut))
      return apart < SAME_PLACE_SEC && gap > -SAME_PLACE_SEC && gap < GAP_SEC
    })
  const cutOff = pieces.filter(
    (its) =>
      // What is played backwards begins nowhere.
      its.cut.to > its.cut.from &&
      beginOf(its) >= START_SEC &&
      !isSoftAtFirst(its, power) &&
      !goesOn(its),
  )
  if (cutOff.length === 0) return 0
  // The recording is read again. One that is not where it was any more is not counted.
  const takes = await plays.takes().catch(() => [])
  if (takes.length === 0) return undefined
  const rise = risesIn(takes[0])
  return cutOff.filter((its) => rise(beginOf(its)) < BEGINS).length
}

/** Whether a piece is let in, or begins with a rest: then nothing of it is cut off. */
function isSoftAtFirst({ atSec, durSec }: Cut, power: ArrayLike<number>): boolean {
  const [from, to] = [atSec, atSec + durSec].map((sec) => Math.round(sec / HOP_SEC))
  const all = meanOf(power, from, Math.min(power.length, to))
  return meanOf(power, from, Math.min(power.length, from + AT_FIRST)) < SOFT * all
}

/** How much louder a recording is after a second of it than before, in dB. */
export function risesIn({ channels, sampleRate }: PlanarAudio): (sec: number) => number {
  const step = Math.round(STEP_SEC * sampleRate)
  const { length } = channels[0]
  const powers = new Float64Array(Math.ceil(length / step))
  for (const x of channels) {
    for (let i = 0; i < length; i += 1) powers[Math.floor(i / step)] += x[i] * x[i]
  }
  const rowAt = (sec: number): number =>
    Math.min(powers.length, Math.max(0, Math.round((sec * sampleRate) / step)))
  const powerIn = (sec: number, [from, to]: readonly [number, number]): number =>
    meanOf(powers, rowAt(sec + from), rowAt(sec + to)) + 1e-12
  return (sec) => 10 * Math.log10(powerIn(sec, AFTER) / powerIn(sec, BEFORE))
}
